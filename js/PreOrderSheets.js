var API_URL = '';
var CryptoKey = '';
var CryptoPwd = '';
var currentUser = {};
var preorderData = [];
var isLoadingPreOrders = false;
var isPrinting = false;
var printContentCache = null;
var printTimeout = null;

function Encrypt(Value) {
    if (typeof CryptoKey === 'undefined' || typeof CryptoPwd === 'undefined' || !CryptoKey) return String(Value);
    try {
        var key = CryptoJS.enc.Utf8.parse(CryptoKey);
        var iv = CryptoJS.enc.Utf8.parse(CryptoPwd);
        var encryptedVal = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(String(Value)), key, {
            keySize: 128 / 8,
            iv: iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });
        return encryptedVal.toString();
    } catch (e) {
        return String(Value);
    }
}

function extractRows(res) {
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if (res.Tables && res.Tables[0] && Array.isArray(res.Tables[0].Rows)) {
        return res.Tables[0].Rows;
    }
    if (typeof res.d === 'string') {
        try {
            var parsed = JSON.parse(res.d);
            if (Array.isArray(parsed)) return parsed;
            if (parsed && parsed.Tables && parsed.Tables[0] && Array.isArray(parsed.Tables[0].Rows)) {
                return parsed.Tables[0].Rows;
            }
        } catch (e) {
            return [];
        }
    }
    return [];
}

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, function (ch) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[ch];
    });
}

function ShowToast(message, type) {
    type = type || 'success';

    var toast = $('#dashToastNotification');

    if (toast.length === 0) {
        $('body').append(
            '<div class="dash-toast-notification" id="dashToastNotification">' +
            '<i class="fas fa-check-circle"></i>' +
            '<span id="dashToastMessage"></span>' +
            '<button type="button" class="toast-close" onclick="HideDashToast();">&times;</button>' +
            '</div>'
        );
        toast = $('#dashToastNotification');
    }

    var icon = type === 'success'
        ? 'fa-check-circle'
        : type === 'error'
            ? 'fa-exclamation-circle'
            : type === 'warning'
                ? 'fa-exclamation-triangle'
                : 'fa-info-circle';

    toast.find('i').attr('class', 'fas ' + icon);
    $('#dashToastMessage').text(message);
    toast.addClass('show');

    clearTimeout(toast.data('timer'));
    toast.data('timer', setTimeout(function () {
        HideDashToast();
    }, 2500));
}

function HideDashToast() {
    $('#dashToastNotification').removeClass('show');
}

function formatDate(date) {
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, '0');
    var day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
}

function updateLastSyncedTime() {
    var now = new Date();
    var hours = now.getHours();
    var minutes = String(now.getMinutes()).padStart(2, '0');
    var seconds = String(now.getSeconds()).padStart(2, '0');
    var ampm = hours >= 12 ? 'PM' : 'AM';
    var hours12 = hours % 12;
    hours12 = hours12 ? hours12 : 12;
    var timeStr = String(hours12).padStart(2, '0') + ':' + minutes + ':' + seconds + ' ' + ampm;
    $('#lblLastSynced').text(timeStr);
}

function updateStats(data) {
    if (!data || data.length === 0) {
        $('#lblTotalSheets').text('0');
        $('#lblOpenSheets').text('0');
        $('#lblLockedSheets').text('0');
        return;
    }

    var total = data.length;
    var open = 0;
    var locked = 0;

    for (var i = 0; i < data.length; i++) {
        var item = data[i];
        if (item.STATUS === 'open') {
            open++;
        } else if (item.STATUS === 'locked' || item.STATUS === 'completed') {
            locked++;
        }
    }

    $('#lblTotalSheets').text(total);
    $('#lblOpenSheets').text(open);
    $('#lblLockedSheets').text(locked);
}

function parseDurationToMinutes(str) {
    if (!str) return null;
    var hMatch = String(str).match(/(\d+)\s*h/);
    var mMatch = String(str).match(/(\d+)\s*m/);
    var hours = hMatch ? parseInt(hMatch[1], 10) : 0;
    var minutes = mMatch ? parseInt(mMatch[1], 10) : 0;
    if (!hMatch && !mMatch) return null;
    return hours * 60 + minutes;
}

function checkSessionAndRedirect() {
    var userName = sessionStorage.getItem('NAME') || '';
    var userRole = sessionStorage.getItem('ROLENAME') || '';
    var userId = sessionStorage.getItem('UserID') || '';

    if (!userName) userName = $('#hfUserName').val() || '';
    if (!userRole) userRole = $('#hfUserRole').val() || '';
    if (!userId) userId = $('#hfUserId').val() || '';

    if (!userName || userName === '' || userName === 'null' || userName === 'undefined') {
        window.location.href = '../login.aspx';
        return false;
    }

    return true;
}

function getNotificationIcon(type) {
    type = (type || '').toLowerCase();
    switch (type) {
        case "error": return "../images/notification/warning.png";
        case "info": return "../images/notification/shield.png";
        case "success": return "../images/notification/thumbs-up.png";
        default: return "../images/notification/bell-icon.png";
    }
}

function getDockRoleId() {
    return (sessionStorage.getItem('ROLE') || sessionStorage.getItem('ROLEID') || '0').toString();
}

function LoadDockNotifications() {
    var roleId = getDockRoleId();
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETNOTIFICATIONSLIST")) +
        "&MAXCOUNT=" + encodeURIComponent(Encrypt("20")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 10000,
        success: function (res) {
            RenderDockNotifications(extractRows(res));
            GetDockUnreadCount();
        },
        error: function (xhr, status, error) {
            console.log("Error loading notifications:", error);
            RenderDockNotifications([]);
        }
    });
}

function RenderDockNotifications(notifications) {
    var html = '';
    var unreadCount = 0;

    if (notifications && notifications.length > 0) {
        for (var i = 0; i < notifications.length; i++) {
            var item = notifications[i];
            var isRead = item.IS_READ === true || item.IS_READ === 1;
            if (!isRead) unreadCount++;

            var iconClass = (item.NOTIFICATION_TYPE || 'info').toLowerCase();
            var icon = getNotificationIcon(iconClass);
            var notificationId = item.NOTIFICATION_ID || item.ID || i;

            html +=
                '<div class="notification-item' + (isRead ? ' read' : ' unread') + '" data-id="' + notificationId + '">' +
                '<div class="notification-icon ' + iconClass + '">' +
                '<img src="' + icon + '" alt="' + iconClass + '">' +
                '</div>' +
                '<div class="notification-content">' +
                '<div class="notification-text">' +
                '<h4>' + escapeHtml(item.NOTIFICATION_HEADER || '') + '</h4>' +
                '<p>' + escapeHtml(item.NOTIFICATION_MESSAGE || '') + '</p>' +
                '</div>' +
                '<div class="notification-time">' + escapeHtml(item.TIME_AGO || '') + '</div>' +
                '</div>' +
                (!isRead ? '<span class="unread-dot"></span>' : '') +
                '</div>';
        }
    } else {
        html = '<div class="notification-item" style="text-align:center;color:#888;padding:20px;">No new notifications</div>';
    }

    $('#preorderNotificationList').html(html);
    $('#preorderNotificationCount').text(unreadCount);

    if (unreadCount > 0) {
        $('#preorderNotificationCount').addClass('show').css('display', 'block');
    } else {
        $('#preorderNotificationCount').removeClass('show').css('display', 'none');
    }
}

function GetDockUnreadCount() {
    var roleId = getDockRoleId();
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETUNREADNOTIFICATIONCOUNTS")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var rows = extractRows(res);
            if (rows.length > 0) {
                var count = rows[0].UNREAD_COUNT || 0;
                var $badge = $('#preorderNotificationCount');
                if ($badge.length > 0) {
                    $badge.text(count);
                    if (count > 0) {
                        $badge.show().addClass('show');
                    } else {
                        $badge.hide().removeClass('show');
                    }
                }
            } else {
                $('#preorderNotificationCount').hide().removeClass('show');
            }
        },
        error: function (xhr, status, error) {
            console.log("Error getting unread count:", error);
        }
    });
}

function MarkDockNotificationAsRead(NotificationID) {
    var roleId = getDockRoleId();
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKNOTIFICATIONASREAD")) +
        "&NOTIFICATIONID=" + encodeURIComponent(Encrypt(NotificationID)) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function () {
            GetDockUnreadCount();
            ShowToast('Notification marked as read', 'success');
        },
        error: function (xhr, status, error) {
            console.log("Error marking notification as read:", error);
            LoadDockNotifications();
            ShowToast('Error marking notification as read', 'error');
        }
    });
}

function MarkAllDockNotificationsAsRead() {
    var roleId = getDockRoleId();
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKALLNOTIFICATIONSASREAD")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function () {
            var $unreadItems = $('.notification-item.unread');
            if ($unreadItems.length > 0) {
                $unreadItems.each(function () {
                    $(this).css({
                        'transition': 'opacity 0.5s ease, transform 0.4s ease',
                        'opacity': '0',
                        'transform': 'translateX(20px)'
                    });
                });
                setTimeout(function () {
                    $unreadItems.remove();
                    $('#preorderNotificationCount').text(0).removeClass('show').css('display', 'none');
                    if ($('.notification-item').length === 0) {
                        $('#preorderNotificationList').html(
                            '<div class="notification-item" style="text-align:center;color:#888;padding:20px;">No new notifications</div>'
                        );
                    }
                }, 600);
            } else {
                LoadDockNotifications();
            }
            ShowToast('All notifications marked as read', 'success');
        },
        error: function (xhr, status, error) {
            console.log("Error marking all notifications as read:", error);
            ShowToast('Failed to mark all as read', 'error');
        }
    });
}

function loadPreOrderSheets(callback) {
    if (!checkSessionAndRedirect()) return;

    if (isLoadingPreOrders) {
        if (callback) callback();
        return;
    }

    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETPREORDERSHEETS"));

    isLoadingPreOrders = true;

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function (res) {
            isLoadingPreOrders = false;
            var rows = extractRows(res);
            if (rows.length > 0) {
                preorderData = rows;
                renderPreOrderCards(rows);
                updateStats(rows);
            } else {
                preorderData = [];
                showEmptyState();
                updateStats([]);
            }
            updateLastSyncedTime();
            if (callback) callback();
        },
        error: function (xhr, status, error) {
            isLoadingPreOrders = false;
            console.log("Error loading pre-order sheets:", error);

            if (xhr.status === 401) {
                window.location.href = '../login.aspx';
                return;
            }

            showEmptyState();
            updateStats([]);
            updateLastSyncedTime();
            if (callback) callback();
        }
    });
}

function formatDateDisplay(dateStr) {
    if (!dateStr) return '';
    if (dateStr.indexOf('/') > -1) {
        var parts = dateStr.split('/');
        if (parts.length === 3) {
            return parts[2] + '-' + parts[0].padStart(2, '0') + '-' + parts[1].padStart(2, '0');
        }
    }
    return dateStr;
}

function renderPreOrderCards(data) {
    var container = $('#preorderCardsContainer');
    var html = '';

    if (!data || data.length === 0) {
        showEmptyState();
        return;
    }

    var grouped = {};
    for (var i = 0; i < data.length; i++) {
        var item = data[i];
        var key = item.DATE + '_' + item.MEALTYPE;

        if (!grouped[key]) {
            grouped[key] = {
                date: item.DATE,
                mealType: item.MEALTYPE,
                totalPatients: 0,
                totalItems: 0,
                status: item.STATUS || 'open',
                lockedTime: item.LOCKEDTIME || null,
                closesIn: item.CLOSES_IN || null,
                categories: [],
                patients: [],
                sheets: [],
                imgPath: item.IMGPATH || null
            };
        }

        grouped[key].totalPatients += item.PATIENTCOUNT || 0;
        grouped[key].totalItems += item.ITEMCOUNT || 0;
        grouped[key].sheets.push(item);

        if (item.CATEGORIES) {
            try {
                var itemCats = (typeof item.CATEGORIES === 'string') ? JSON.parse(item.CATEGORIES) : item.CATEGORIES;
                if (!Array.isArray(itemCats)) itemCats = [itemCats];

                itemCats.forEach(function (cat) {
                    var existing = grouped[key].categories.find(function (c) {
                        return c.name.toUpperCase() === cat.name.toUpperCase();
                    });
                    if (existing) {
                        existing.items += (parseInt(cat.items, 10) || 0);
                        existing.trays += (parseInt(cat.trays, 10) || 0);
                    } else {
                        grouped[key].categories.push({
                            name: cat.name.toUpperCase(),
                            items: parseInt(cat.items, 10) || 0,
                            trays: parseInt(cat.trays, 10) || 0
                        });
                    }
                });
            } catch (e) {
                console.error("Category parse error", e);
            }
        }

        if (item.PATIENTS) {
            try {
                var pList = (typeof item.PATIENTS === 'string') ? JSON.parse(item.PATIENTS) : item.PATIENTS;
                if (Array.isArray(pList)) {
                    grouped[key].patients = grouped[key].patients.concat(pList);
                }
            } catch (e) {
                console.error("Patient parse error", e);
            }
        }
    }

    var mealOrder = {};
    var mealIconClasses = {};
    var uniqueMealTypes = [];
    for (var k in grouped) {
        if (grouped.hasOwnProperty(k)) {
            var mt = grouped[k].mealType;
            if (uniqueMealTypes.indexOf(mt) === -1) uniqueMealTypes.push(mt);
        }
    }

    uniqueMealTypes.sort();
    for (var u = 0; u < uniqueMealTypes.length; u++) {
        mealOrder[uniqueMealTypes[u]] = u + 1;
        mealIconClasses[uniqueMealTypes[u]] = uniqueMealTypes[u].toLowerCase().replace(/\s+/g, '-');
    }

    var sortedKeys = Object.keys(grouped).sort(function (a, b) {
        var dateA = grouped[a].date;
        var dateB = grouped[b].date;
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        return (mealOrder[grouped[a].mealType] || 0) - (mealOrder[grouped[b].mealType] || 0);
    });

    if (sortedKeys.length === 0) {
        showEmptyState();
        return;
    }

    for (var idx = 0; idx < sortedKeys.length; idx++) {
        var key = sortedKeys[idx];
        var group = grouped[key];
        var iconClass = mealIconClasses[group.mealType] || group.mealType.toLowerCase().replace(/\s+/g, '-');
        var statusClass = group.status.toLowerCase();
        var isLocked = group.status === 'locked' || group.status === 'completed';
        var canLock = group.status === 'open';
        var borderClass = isLocked ? ' locked-card' : '';
        var hasPatients = group.patients && group.patients.length > 0;
        var hasPatientsClass = hasPatients ? ' has-patients' : '';
        var hasCategories = group.categories && group.categories.length > 0;

        var showCategories = hasCategories && (isLocked || hasPatients);
        var showPatients = hasPatients;

        var minutesLeft = group.closesIn ? parseDurationToMinutes(group.closesIn) : null;
        var isExpired = group.status === 'open' && minutesLeft != null && minutesLeft <= 0;
        var deadlineAttr = '';
        if (group.status === 'open' && minutesLeft != null && minutesLeft > 0) {
            deadlineAttr = ' data-deadline="' + (Date.now() + minutesLeft * 60000) + '"';
        }

        var categoriesHtml = '';
        if (showCategories) {
            categoriesHtml = '<div class="category-grid">';
            for (var ci = 0; ci < group.categories.length; ci++) {
                var cat = group.categories[ci];
                categoriesHtml +=
                    '<div class="category-card">' +
                    '<div class="category-title">' + escapeHtml(cat.name) + '</div>' +
                    '<div class="category-count">' + cat.items + '</div>' +
                    '<div class="category-subtitle">' + cat.trays + ' trays</div>' +
                    '</div>';
            }
            categoriesHtml += '</div>';
        }

        var patientsHtml = '';
        if (showPatients) {
            for (var pi = 0; pi < group.patients.length; pi++) {
                var patient = group.patients[pi];
                var wardRoomBed = [patient.ward, patient.room, patient.bed].filter(function (v) {
                    return v && String(v).trim() !== '';
                }).join(' · ') || (patient.room ? 'Room ' + patient.room : '');

                var mrnBadge = patient.mrn
                    ? '<span class="patient-meta-pill"><span class="pill-key">MRN</span><span class="pill-val">' + escapeHtml(patient.mrn) + '</span></span>'
                    : '';
                var passportBadge = patient.passportNo
                    ? '<span class="patient-meta-pill"><span class="pill-key">Passport</span><span class="pill-val">' + escapeHtml(patient.passportNo) + '</span></span>'
                    : '';
                var orderTypeBadge = patient.orderType
                    ? '<span class="patient-meta-pill type-pill">' + escapeHtml(String(patient.orderType).toUpperCase()) + '</span>'
                    : '';
                var isolationBadge = (patient.isolation && String(patient.isolation).toLowerCase() === 'yes')
                    ? '<span class="patient-meta-pill isolation-pill"><i class="fas fa-shield-virus"></i> Isolation</span>'
                    : '';
                var dietTag = patient.diet
                    ? '<span class="patient-diet-pill"><i class="fas fa-utensils"></i> ' + escapeHtml(patient.diet) + '</span>'
                    : '';

                var formattedAllergies = (patient.allergies && String(patient.allergies).trim() !== '' && String(patient.allergies).toLowerCase() !== 'none')
                    ? String(patient.allergies).split(',').map(function (a) { return a.trim(); }).filter(Boolean).join(', ')
                    : '';

                var allergyWarning = formattedAllergies
                    ? '<div class="diet-warning"><img class="warning-icon" src="../images/warning-icon.png" alt="Allergy" /><span><b>Allergy:</b> ' + escapeHtml(formattedAllergies) + '</span></div>'
                    : '';

                var notesItems = [];
                if (patient.dietaryNotes && String(patient.dietaryNotes).trim() !== '' && String(patient.dietaryNotes).toLowerCase() !== 'none') {
                    notesItems.push('<div class="patient-note-chip"><b>Dietary Notes:</b> ' + escapeHtml(patient.dietaryNotes) + '</div>');
                }
                if (patient.medicalNotes && String(patient.medicalNotes).trim() !== '' && String(patient.medicalNotes).toLowerCase() !== 'none') {
                    notesItems.push('<div class="patient-note-chip"><b>Medical Notes:</b> ' + escapeHtml(patient.medicalNotes) + '</div>');
                }
                if (patient.specialInstruction && String(patient.specialInstruction).trim() !== '' && String(patient.specialInstruction).toLowerCase() !== 'none') {
                    notesItems.push('<div class="patient-note-chip"><b>Remarks:</b> ' + escapeHtml(patient.specialInstruction) + '</div>');
                }
                var extraNotesHtml = notesItems.length > 0
                    ? '<div class="patient-extra-notes">' + notesItems.join('') + '</div>'
                    : '';

                patientsHtml +=
                    '<div class="patient-card">' +
                    '<div class="patient-header">' +
                    '<div class="patient-identity-group">' +
                    '<div class="patient-name-row">' +
                    '<span class="patient-name">' + escapeHtml(patient.name || '') + '</span>' +
                    (wardRoomBed ? '<span class="patient-room"><i class="fas fa-bed"></i> ' + escapeHtml(wardRoomBed) + '</span>' : '') +
                    '</div>' +
                    '<div class="patient-badges-row">' +
                    mrnBadge +
                    passportBadge +
                    orderTypeBadge +
                    isolationBadge +
                    dietTag +
                    '</div>' +
                    '</div>' +
                    allergyWarning +
                    '</div>' +
                    '<div class="patient-food"><span class="patient-food-label">Ordered Items</span><span class="patient-food-list">' + escapeHtml(patient.items || '-') + '</span></div>' +
                    extraNotesHtml +
                    '</div>';
            }
        }

        var patientCountText = group.totalPatients + ' patient' + (group.totalPatients > 1 ? 's' : '');
        var patientId = 'patients-' + group.date.replace(/-/g, '').replace(/\//g, '') + '-' + group.mealType.replace(/\s+/g, '');

        var lockedMessage = '';
        if (isLocked && group.lockedTime && hasPatients) {
            lockedMessage =
                '<div class="locked-message has-patients">' +
                '<span class="lock-icon"><img src="../images/bell.png" alt="Locked" /></span>' +
                '<span class="lock-text"><strong>New batch ready.</strong> ' + group.totalPatients + ' pre-orders are locked. Production can begin. Locked ' + escapeHtml(group.lockedTime) + '</span>' +
                '</div>';
        }

        var displayDate = formatDateDisplay(group.date);

        var closesInDisplay = '';
        if (group.closesIn && hasPatients) {
            var closesInText = escapeHtml(group.closesIn);
            var displayText = (closesInText.indexOf('Closed') === 0 || closesInText.indexOf('ago') > -1)
                ? closesInText
                : ('Closes in ' + closesInText);

            closesInDisplay =
                '<div class="meta-item closes-in has-patients' + (isLocked ? ' locked' : '') + (isExpired ? ' expired' : '') + '">' +
                '<img class="meta-icon" src="../images/clock.png" alt="Closes in" />' +
                '<span class="stat-number">' + displayText + '</span>' +
                '</div>';
        }

        var lockIconHtml = isLocked ? '<img src="../images/lock-icon.png" alt="Locked" class="lock-icon-badge" />' : '';
        var disableButtons = !hasPatients || isExpired;
        var mealImagePath = group.imgPath || '../images/' + group.mealType.toLowerCase().replace(/\s+/g, '-') + '-icon.png';

        html +=
            '<div class="meal-card' + borderClass + hasPatientsClass + '" data-date="' + escapeHtml(group.date) + '" data-meal="' + escapeHtml(group.mealType) + '"' + deadlineAttr + '>' +
            '<div class="meal-card-top">' +
            '<div class="meal-card-left">' +
            '<div class="avatar-circle ' + iconClass + '">' +
            '<img src="' + escapeHtml(mealImagePath) + '" alt="' + escapeHtml(group.mealType) + '" onerror="this.src=\'../images/servings_default.png\'; this.onerror=null;" />' +
            '</div>' +
            '<div>' +
            '<h2 class="meal-title-row">' + escapeHtml(group.mealType) + ' &middot; <span class="meal-date-text">' + escapeHtml(displayDate) + '</span></h2>' +
            '<div class="meta-indicators">' +
            '<div class="meta-item"><img class="meta-icon" src="../images/users.png" alt="Patients" /><span class="stat-number">' + group.totalPatients + '</span> patients</div>' +
            '<div class="meta-item"><img class="meta-icon" src="../images/items-icon.png" alt="Items" /><span class="stat-number">' + group.totalItems + '</span> items</div>' +
            closesInDisplay +
            '</div>' +
            '</div>' +
            '</div>' +
            '<div class="meal-card-right">' +
            '<span class="status-badge ' + statusClass + '">' + lockIconHtml + group.status.charAt(0).toUpperCase() + group.status.slice(1) + '</span>' +
            '</div>' +
            '</div>' +
            lockedMessage +
            categoriesHtml +
            (showPatients ?
                '<button type="button" class="view-patient-btn" data-patient="' + patientId + '">' +
                '<span class="arrow">▼</span>' +
                '<span class="view-patient-label">View ' + patientCountText + '</span>' +
                '</button>' +
                '<div class="patient-details" id="' + patientId + '">' + patientsHtml + '</div>'
                : '') +
            '<div class="action-links-row">' +
            '<button type="button" class="action-btn btn-print' + (disableButtons ? ' btn-disabled' : '') + '" ' +
            (disableButtons ? 'disabled' : '') + ' ' +
            'onclick="' + (!disableButtons ? "printAllDockets('" + escapeHtml(group.date) + "', '" + escapeHtml(group.mealType) + "'); return false;" : "return false;") + '">' +
            '<img class="action-icon" src="../images/printer.png" alt="Print" />' +
            'Print all dockets' +
            '</button>' +
            (canLock ?
                '<button type="button" class="action-btn btn-lock' + (disableButtons ? ' btn-disabled' : '') + '" ' +
                (disableButtons ? 'disabled' : '') + ' ' +
                'onclick="' + (!disableButtons ? "lockMealSheet('" + escapeHtml(group.date) + "', '" + escapeHtml(group.mealType) + "'); return false;" : "return false;") + '">' +
                '<img class="action-icon" src="../images/lock-icon.png" alt="Lock" />' +
                'Lock now' +
                '</button>'
                : '') +
            '</div>' +
            '</div>';
    }

    container.html(html);
}

function lockMealSheet(date, mealType) {
    if (window.event) {
        window.event.preventDefault();
        window.event.stopPropagation();
    }

    var userName = sessionStorage.getItem('NAME') || 'System';
    var dateToSend = date;
    var dateParts = date.split('/');
    if (dateParts.length === 3) {
        dateToSend = dateParts[2] + '-' + dateParts[0].padStart(2, '0') + '-' + dateParts[1].padStart(2, '0');
    }

    ShowToast('Locking ' + mealType + ' for ' + date + '...', 'info');

    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("LOCKPREORDERSHEET")) +
        "&DATE=" + encodeURIComponent(Encrypt(dateToSend)) +
        "&MEALTYPE=" + encodeURIComponent(Encrypt(mealType)) +
        "&UPDATEDBY=" + encodeURIComponent(Encrypt(userName));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 30000,
        success: function (res) {
            var rows = extractRows(res);
            if (rows.length > 0 && rows[0].RESULT === 'Success') {
                var now = new Date();
                var dateStr = (now.getMonth() + 1) + '/' + now.getDate() + '/' + now.getFullYear();
                var timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                var lockedDateTime = dateStr + ', ' + timeStr;

                for (var i = 0; i < preorderData.length; i++) {
                    var item = preorderData[i];
                    if (item.DATE === date && item.MEALTYPE === mealType) {
                        item.STATUS = 'locked';
                        item.LOCKEDTIME = lockedDateTime;
                        item.ISLOCKED = 1;
                    }
                }

                renderPreOrderCards(preorderData);
                updateStats(preorderData);
                ShowToast('Locked ' + mealType + ' for ' + date + ' successfully', 'success');
            } else {
                var errorMsg = rows.length > 0 ? rows[0].MESSAGE : 'Unknown error';
                ShowToast('Failed to lock ' + mealType + ': ' + errorMsg, 'error');
            }
        },
        error: function () {
            ShowToast('Failed to lock ' + mealType + '. Please try again.', 'error');
        }
    });

    return false;
}

function unlockMealSheet(date, mealType) {
    if (window.event) {
        window.event.preventDefault();
        window.event.stopPropagation();
    }

    var userName = sessionStorage.getItem('NAME') || 'System';
    var dateToSend = date;
    var dateParts = date.split('/');
    if (dateParts.length === 3) {
        dateToSend = dateParts[2] + '-' + dateParts[0].padStart(2, '0') + '-' + dateParts[1].padStart(2, '0');
    }

    ShowToast('Unlocking ' + mealType + ' for ' + date + '...', 'info');

    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("UNLOCKPREORDERSHEET")) +
        "&DATE=" + encodeURIComponent(Encrypt(dateToSend)) +
        "&MEALTYPE=" + encodeURIComponent(Encrypt(mealType)) +
        "&UPDATEDBY=" + encodeURIComponent(Encrypt(userName));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 30000,
        success: function (res) {
            var rows = extractRows(res);
            if (rows.length > 0 && rows[0].RESULT === 'Success') {
                for (var i = 0; i < preorderData.length; i++) {
                    var item = preorderData[i];
                    if (item.DATE === date && item.MEALTYPE === mealType) {
                        item.STATUS = 'open';
                        item.LOCKEDTIME = null;
                        item.ISLOCKED = 0;
                    }
                }

                renderPreOrderCards(preorderData);
                updateStats(preorderData);
                ShowToast('Unlocked ' + mealType + ' for ' + date + ' successfully', 'success');
            } else {
                var errorMsg = rows.length > 0 ? rows[0].MESSAGE : 'Unknown error';
                ShowToast('Failed to unlock ' + mealType + ': ' + errorMsg, 'error');
            }
        },
        error: function () {
            ShowToast('Failed to unlock ' + mealType + '. Please try again.', 'error');
        }
    });

    return false;
}

function printAllDockets(date, mealType) {
    if (window.event) {
        window.event.preventDefault();
        window.event.stopPropagation();
    }

    if (isPrinting) {
        ShowToast('Print already in progress, please wait...', 'warning');
        return false;
    }

    var group = null;
    for (var i = 0; i < preorderData.length; i++) {
        var item = preorderData[i];
        if (item.DATE === date && item.MEALTYPE === mealType) {
            group = item;
            break;
        }
    }

    if (!group) {
        ShowToast('No data found to print for ' + mealType + ' on ' + date, 'error');
        return false;
    }

    var categories = [];
    if (group.CATEGORIES) {
        try {
            categories = (typeof group.CATEGORIES === 'string') ? JSON.parse(group.CATEGORIES) : group.CATEGORIES;
            if (!Array.isArray(categories)) categories = [categories];
        } catch (e) {
            categories = [];
        }
    }

    var patients = [];
    if (group.PATIENTS) {
        try {
            patients = (typeof group.PATIENTS === 'string') ? JSON.parse(group.PATIENTS) : group.PATIENTS;
            if (!Array.isArray(patients)) patients = [patients];
        } catch (e) {
            patients = [];
        }
    }

    if (!patients || patients.length === 0) {
        ShowToast('No patient dockets available to print for this sheet', 'error');
        return false;
    }

    isPrinting = true;
    var content = buildDocketContent(group, date, mealType, categories, patients);
    printContentCache = content;

    ShowToast('Preparing dockets for printing...', 'info');
    PrintDocketContentDirect(content);
    return false;
}

function buildDocketContent(group, date, mealType, categories, patients) {
    var patientList = patients || [];

    var now = new Date();
    var stamp = String(now.getDate()).padStart(2, '0') + '/' +
        String(now.getMonth() + 1).padStart(2, '0') + '/' +
        now.getFullYear() + ', ' +
        now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

    var servingDateDisplay = date || '';
    if (servingDateDisplay.indexOf('-') > -1) {
        var dp = servingDateDisplay.split('-');
        if (dp.length === 3 && dp[0].length === 4) {
            servingDateDisplay = dp[2] + '/' + dp[1] + '/' + dp[0];
        }
    } else if (servingDateDisplay.indexOf('/') > -1) {
        var sp = servingDateDisplay.split('/');
        if (sp.length === 3 && sp[2].length === 4) {
            servingDateDisplay = sp[1] + '/' + sp[0] + '/' + sp[2];
        }
    }

    var pages = '';
    for (var pi = 0; pi < patientList.length; pi++) {
        var patient = patientList[pi];
        var itemList = patient.items || '';
        var itemLinesHtml = '';
        if (itemList) {
            var items = itemList.split(',').map(function (it) { return it.trim(); }).filter(Boolean);
            for (var ii = 0; ii < items.length; ii++) {
                itemLinesHtml += '<div class="docket-item-line">' + escapeHtml(items[ii]) + '</div>';
            }
        }
        if (!itemLinesHtml) {
            itemLinesHtml = '<div class="docket-item-line">No items</div>';
        }

        var wardRoomBed = [patient.ward, patient.room, patient.bed].filter(function (v) {
            return v && String(v).trim() !== '';
        }).join(' - ') || '-';

        var orderNoVal = patient.orderId ? ('#' + String(patient.orderId).replace(/^#+/, '')) : '#-';
        var dobVal = patient.dob || '-';
        var ageVal = patient.age || '-';
        var mrnVal = patient.mrn || '-';
        var isolationVal = patient.isolation || 'No';
        var passportVal = patient.passportNo || '-';
        var orderTypeVal = patient.orderType || 'patient';
        var dietVal = patient.diet || '-';
        var dietaryNotesVal = patient.dietaryNotes || '-';
        var medicalNotesVal = patient.medicalNotes || '-';
        var allergyVal = (patient.allergies && String(patient.allergies).trim() !== '' && String(patient.allergies).toLowerCase() !== 'none')
            ? String(patient.allergies).split(',').map(function (a) { return a.trim(); }).filter(Boolean).join(', ')
            : '-';
        var remarksVal = (patient.specialInstruction && String(patient.specialInstruction).trim() !== '')
            ? patient.specialInstruction
            : ('[For: ' + (orderTypeVal.charAt(0).toUpperCase() + orderTypeVal.slice(1)) + ']');

        var orderedByPrefix = (String(orderTypeVal).toLowerCase() === 'visitor') ? 'VISITOR MEAL' : 'PATIENT MEAL';
        var orderedByLabel = patient.orderedBy && String(patient.orderedBy).toLowerCase() !== 'system'
            ? (orderedByPrefix + ' (' + patient.orderedBy + ')')
            : orderedByPrefix;
        var orderedAtVal = patient.orderedDateTime || stamp;

        pages +=
            '<div class="docket-page' + (pi > 0 ? ' page-break' : '') + '">' +
            '<div class="docket-card">' +
            '<div class="docket-top-row">' +
            '<div class="docket-brand">DIAL50 &middot; KITCHEN ORDER DOCKET</div>' +
            '<div class="docket-order-box">' +
            '<div class="docket-order-label">ORDER NO</div>' +
            '<div class="docket-order-num">' + escapeHtml(orderNoVal) + '</div>' +
            '</div>' +
            '</div>' +
            '<hr class="docket-divider" />' +
            '<table class="docket-info-table">' +
            '<tr>' +
            '<td class="docket-k">Serving Date</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(servingDateDisplay) + '</td>' +
            '<td class="docket-k-right"></td>' +
            '<td class="docket-colon-right"></td>' +
            '<td class="docket-v-right"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Patient Name</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v docket-bold">' + escapeHtml(patient.name || '-') + '</td>' +
            '<td class="docket-k-right"></td>' +
            '<td class="docket-colon-right"></td>' +
            '<td class="docket-v-right"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">DOB</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(dobVal) + '</td>' +
            '<td class="docket-k-right">Age</td>' +
            '<td class="docket-colon-right">:</td>' +
            '<td class="docket-v-right">' + escapeHtml(ageVal) + '</td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">MRN</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(mrnVal) + '</td>' +
            '<td class="docket-k-right">Isolation</td>' +
            '<td class="docket-colon-right">:</td>' +
            '<td class="docket-v-right">' + escapeHtml(isolationVal) + '</td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Passport No</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(passportVal) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Order Type</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(orderTypeVal) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Ward - Room - Bed</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(wardRoomBed) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Diet Type</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(dietVal) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Dietary Notes</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(dietaryNotesVal) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Medical Notes</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(medicalNotesVal) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Allergy</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v docket-allergy">' + escapeHtml(allergyVal) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '<tr>' +
            '<td class="docket-k">Remarks</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(remarksVal) + '</td>' +
            '<td colspan="3"></td>' +
            '</tr>' +
            '</table>' +
            '<div class="docket-meal-box">' + escapeHtml(mealType || '') + '</div>' +
            '<div class="docket-items-wrap">' + itemLinesHtml + '</div>' +
            '<div class="docket-end-order">************* END OF ORDER *************</div>' +
            '<table class="docket-footer-table">' +
            '<tr>' +
            '<td class="docket-k">Ordered By</td>' +
            '<td class="docket-colon">:</td>' +
            '<td class="docket-v">' + escapeHtml(orderedByLabel) + ', ' + escapeHtml(orderedAtVal) + '</td>' +
            '</tr>' +
            '</table>' +
            '</div>' +
            '</div>';
    }

    return pages;
}

function PrintDocketContentDirect(content) {
    if (printTimeout) {
        clearTimeout(printTimeout);
        printTimeout = null;
    }

    if (!content) {
        content = printContentCache;
        if (!content) {
            ShowToast('No content to print', 'error');
            ResetPrintState();
            return;
        }
    }

    var printStyles =
        'body { font-family: "Segoe UI", Arial, sans-serif; padding: 24px; margin: 0; color: #0f172a; background: #ffffff; }' +
        '.print-content { max-width: 720px; margin: 0 auto; }' +
        '.docket-card { border: 2px solid #0f172a; border-radius: 20px; padding: 24px 28px; background: #ffffff; }' +
        '.docket-top-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }' +
        '.docket-brand { font-size: 11px; font-weight: 700; letter-spacing: 0.6px; color: #475569; text-transform: uppercase; padding-top: 2px; }' +
        '.docket-order-box { text-align: right; }' +
        '.docket-order-label { font-size: 10px; font-weight: 700; letter-spacing: 0.5px; color: #475569; text-transform: uppercase; }' +
        '.docket-order-num { font-size: 22px; font-weight: 800; color: #0f172a; line-height: 1.15; margin-top: 2px; }' +
        '.docket-divider { border: none; border-top: 1px solid #cbd5e1; margin: 12px 0 16px 0; }' +
        '.docket-info-table { width: 100%; border-collapse: collapse; }' +
        '.docket-info-table td { padding: 4px 4px; font-size: 13px; color: #1e293b; vertical-align: top; }' +
        '.docket-k { width: 145px; font-weight: 700; color: #0f172a; white-space: nowrap; }' +
        '.docket-colon { width: 14px; font-weight: 700; color: #0f172a; text-align: center; }' +
        '.docket-v { color: #1e293b; }' +
        '.docket-bold { font-weight: 700; color: #0f172a; }' +
        '.docket-k-right { width: 78px; font-weight: 700; color: #0f172a; text-align: right; white-space: nowrap; }' +
        '.docket-colon-right { width: 12px; font-weight: 700; color: #0f172a; text-align: center; }' +
        '.docket-v-right { width: 95px; color: #1e293b; white-space: nowrap; }' +
        '.docket-allergy { color: #0f172a; }' +
        '.docket-meal-box { border: 2px solid #0f172a; padding: 8px 16px; text-align: center; font-size: 17px; font-weight: 800; color: #0f172a; margin: 18px 0 14px 0; background: #ffffff; }' +
        '.docket-items-wrap { text-align: center; margin: 8px 0 14px 0; }' +
        '.docket-item-line { font-size: 14px; font-weight: 700; color: #0f172a; line-height: 1.55; }' +
        '.docket-end-order { text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 0.5px; color: #1e293b; margin: 14px 0 18px 0; }' +
        '.docket-footer-table { width: 100%; border-collapse: collapse; }' +
        '.docket-footer-table td { padding: 4px 4px; font-size: 12.5px; color: #1e293b; vertical-align: top; }' +
        '.docket-page.page-break { page-break-before: always; break-before: page; }' +
        '@page { margin: 12mm; }' +
        '@media print { body { padding: 0; } .page-break { page-break-before: always; break-before: page; } }';

    try {
        var printWindow = window.open('', '_blank', 'width=820,height=740,scrollbars=yes,resizable=yes');

        if (printWindow) {
            printWindow.document.open();
            printWindow.document.write(
                '<!DOCTYPE html><html><head><title>Print Pre-order Sheet</title>' +
                '<style>' + printStyles + '</style>' +
                '</head><body>' +
                '<div class="print-content">' + content + '</div>' +
                '<script>' +
                'window.addEventListener("load", function() {' +
                '  setTimeout(function() { try { window.focus(); window.print(); } catch (e) {} }, 250);' +
                '});' +
                '<\/script>' +
                '</body></html>'
            );
            printWindow.document.close();
            ResetPrintState();
        } else {
            ShowToast('Please allow popups for this site to print', 'warning');
            $('#printIframe').remove();
            var iframe = document.createElement('iframe');
            iframe.id = 'printIframe';
            iframe.style.position = 'fixed';
            iframe.style.width = '0';
            iframe.style.height = '0';
            iframe.style.border = 'none';
            document.body.appendChild(iframe);

            var iframeDoc = iframe.contentWindow.document;
            iframeDoc.open();
            iframeDoc.write('<!DOCTYPE html><html><head><title>Print Pre-order Sheet</title><style>' + printStyles + '</style></head><body><div class="print-content">' + content + '</div></body></html>');
            iframeDoc.close();

            setTimeout(function () {
                try {
                    iframe.contentWindow.focus();
                    iframe.contentWindow.print();
                } catch (e) { }
                ResetPrintState();
            }, 350);
        }
    } catch (e) {
        console.error('Print error:', e);
        ShowToast('Error printing. Please try again.', 'error');
        ResetPrintState();
    }
}

function ResetPrintState() {
    isPrinting = false;
    printContentCache = null;

    if (printTimeout) {
        clearTimeout(printTimeout);
        printTimeout = null;
    }
}

function showEmptyState() {
    $('#preorderCardsContainer').html(
        '<div class="preorder-empty">' +
        '<div class="empty-icon">&#128203;</div>' +
        '<h3>No pre-order sheets available</h3>' +
        '<p>There are no upcoming meals scheduled for the selected date range.</p>' +
        '</div>'
    );
    updateStats([]);
}

function showLoadingState() {
    var html = '';
    for (var i = 0; i < 3; i++) {
        html +=
            '<div class="preorder-skeleton">' +
            '<div class="skeleton-avatar"></div>' +
            '<div class="skeleton-content">' +
            '<div class="skeleton-line short"></div>' +
            '<div class="skeleton-line medium"></div>' +
            '<div class="skeleton-line long"></div>' +
            '</div>' +
            '</div>';
    }
    $('#preorderCardsContainer').html(html);
}

function refreshPreOrderData() {
    if (isLoadingPreOrders) return;
    var btn = $('#btnRefresh');
    var icon = btn.find('.refresh-icon');
    icon.css('transform', 'rotate(360deg)');
    showLoadingState();
    loadPreOrderSheets(function () {
        setTimeout(function () {
            icon.css('transform', 'rotate(0deg)');
        }, 500);
    });
    ShowToast('Pre-order sheets refreshed', 'success');
}

function logoutUser() {
    sessionStorage.clear();
    window.location.href = '../login.aspx';
}

$(document).ready(function () {
    var userName = sessionStorage.getItem('NAME') || '';
    var userRole = sessionStorage.getItem('ROLENAME') || '';
    var userDept = sessionStorage.getItem('DEPARTMENT') || '';

    if (!userName || userName === '' || userName === 'null' || userName === 'undefined') {
        userName = $('#hfUserName').val() || '';
    }
    if (!userRole || userRole === '' || userRole === 'null' || userRole === 'undefined') {
        userRole = $('#hfUserRole').val() || '';
    }

    if (!userName || userName === '' || userName === 'null' || userName === 'undefined') {
        window.location.href = '../login.aspx';
        return;
    }

    $('#spndepNursname').text(userName);
    $('#spnUserTypeLabel').text(userRole);
    $('#spndepNurslocdept').text(userDept);
    $('#hfUserName').val(userName);
    $('#hfUserRole').val(userRole);
    $('#spanUserName').text(userName);
    $('#spanUserRole').text(userRole);

    if (typeof hurl !== 'undefined') {
        API_URL = hurl;
    }

    updateLastSyncedTime();
    showLoadingState();
    loadPreOrderSheets();
    LoadDockNotifications();

    $(document).on('click', '#btnRefresh', function (e) {
        e.preventDefault();
        e.stopPropagation();
        refreshPreOrderData();
        return false;
    });

    $(document).on('click', '.view-patient-btn', function (e) {
        e.preventDefault();
        e.stopPropagation();

        var btn = $(this);
        var details = btn.next('.patient-details');
        var arrow = btn.find('.arrow');

        if (details.length === 0) return;

        if (details.hasClass('open')) {
            details.removeClass('open');
            arrow.removeClass('open');
        } else {
            details.addClass('open');
            arrow.addClass('open');
        }
        return false;
    });

    $(document).on('click', '#preorderNotificationBell', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $('#preorderNotificationDropdown').toggleClass('show');
        if ($('#preorderNotificationDropdown').hasClass('show')) {
            LoadDockNotifications();
        }
    });

    $(document).on('click', function (e) {
        if (!$(e.target).closest('.notification-wrapper').length &&
            !$(e.target).closest('#preorderNotificationBell').length) {
            $('#preorderNotificationDropdown').removeClass('show');
        }
    });

    $(document).on('click', '#preorderMarkAllRead', function (e) {
        e.preventDefault();
        e.stopPropagation();
        MarkAllDockNotificationsAsRead();
    });

    $(document).on('click', '.notification-item.unread[data-id]', function () {
        var id = $(this).data('id');
        var $this = $(this);

        $this.removeClass('unread').find('.unread-dot').remove();
        $this.css({
            'transition': 'opacity 0.6s ease, transform 0.4s ease',
            'opacity': '0',
            'transform': 'translateX(30px)'
        });

        MarkDockNotificationAsRead(id);

        setTimeout(function () {
            $this.remove();
            var currentCount = parseInt($('#preorderNotificationCount').text(), 10) || 0;
            var newCount = Math.max(0, currentCount - 1);
            $('#preorderNotificationCount').text(newCount);
            if (newCount <= 0) {
                $('#preorderNotificationCount').removeClass('show').css('display', 'none');
            }
            if ($('.notification-item').length === 0) {
                $('#preorderNotificationList').html(
                    '<div class="notification-item" style="text-align:center;color:#888;padding:20px;">No new notifications</div>'
                );
            }
        }, 700);
    });

    setInterval(function () {
        var checkName = sessionStorage.getItem('NAME') || '';
        if (!checkName || checkName === '' || checkName === 'null' || checkName === 'undefined') {
            window.location.href = '../login.aspx';
        }
    }, 30000);

    $(document).on('keydown', function (e) {
        if (e.ctrlKey && e.key === 'p') {
            var activeCard = $('.meal-card:visible').first();
            if (activeCard.length) {
                var date = activeCard.data('date');
                var meal = activeCard.data('meal');
                if (date && meal) {
                    e.preventDefault();
                    e.stopPropagation();
                    printAllDockets(date, meal);
                    return false;
                }
            }
        }
    });
});

function ShowModalPopUp(modalId) {
    if (typeof $('#' + modalId).modal === 'function') {
        $('#' + modalId).modal('show');
    } else {
        $('#' + modalId).modal('toggle');
    }
}

function HideModalPopUp(modalId) {
    if (typeof $('#' + modalId).modal === 'function') {
        $('#' + modalId).modal('hide');
    }
}