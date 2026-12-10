var wmCurrentPage = 1;
var wmRowsPerPage = 10;
var wmAllWards = [];
var wmFilteredWards = [];
var wmTotalPages = 1;
var wmFloors = [];
var wmLocations = [];

function bindWardEvents() {
    $(document).off('click', '#btnAddWard').on('click', '#btnAddWard', function (e) {
        e.preventDefault();
        openWardModal(null);
    });

    $(document).off('click', '#btnCloseWardModal, #btnCancelWardModal').on('click', '#btnCloseWardModal, #btnCancelWardModal', function (e) {
        e.preventDefault();
        closeWardModal();
    });

    $(document).off('click', '#btnDeleteWard').on('click', '#btnDeleteWard', function (e) {
        e.preventDefault();
        deleteWard();
    });

    $(document).off('keyup change', '#txtWardName').on('keyup change', '#txtWardName', function () {
        var val = $(this).val();
        if (val && String(val).trim() !== "") {
            $(this).css({ "border-color": "#cbd5e1", "box-shadow": "none" });
            $(this).next(".validation-message").remove();
        }
    });

    $(document).off('click', '#btnFloorDropdown').on('click', '#btnFloorDropdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $('#locationDropdownMenu').removeClass('open');
        $('#wardStatusFilterBox').removeClass('open');
        $('#floorDropdownMenu').toggleClass('open');
    });

    $(document).off('click', '#btnLocationDropdown').on('click', '#btnLocationDropdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $('#floorDropdownMenu').removeClass('open');
        $('#wardStatusFilterBox').removeClass('open');
        $('#locationDropdownMenu').toggleClass('open');
    });

    $(document).off('click', '#btnWardStatusFilter').on('click', '#btnWardStatusFilter', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $('#floorDropdownMenu').removeClass('open');
        $('#locationDropdownMenu').removeClass('open');
        $('#wardStatusFilterBox').toggleClass('open');
    });

    $(document).off('click', '.ward-filter-option').on('click', '.ward-filter-option', function (e) {
        e.stopPropagation();
        var val = String($(this).data('value') ?? '');
        var label = String($(this).data('label') ?? 'Active');

        $('#ddlWardStatusFilter').val(val);
        $('#txtWardStatusLabel').text(label);
        $('.ward-filter-option').removeClass('selected');
        $(this).addClass('selected');
        $('#wardStatusFilterBox').removeClass('open');

        LoadWardMaster(val === '' ? null : val);
    });

    $(document).off('click.wardDropdown').on('click.wardDropdown', function (e) {
        if (!$(e.target).closest('.ward-multiselect-box').length) {
            $('#floorDropdownMenu').removeClass('open');
            $('#locationDropdownMenu').removeClass('open');
        }
        if (!$(e.target).closest('#wardStatusFilterBox').length) {
            $('#wardStatusFilterBox').removeClass('open');
        }
    });

    var searchTimer;
    $('#txtWardSearch').off('keyup').on('keyup', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { filterWards(); }, 250);
    });

    $(document).off('click', '#btnRefresh').on('click', '#btnRefresh', function (e) {
        e.preventDefault();
        var $btn = $(this);
        var activeFilter = $('#ddlWardStatusFilter').val();
        $btn.addClass('is-spinning').prop('disabled', true);
        LoadFloorsForWard();
        LoadLocationsForWard();
        LoadWardMaster(activeFilter === '' ? null : activeFilter, function () {
            LoadNotifications();
            $btn.removeClass('is-spinning').prop('disabled', false);
            ShowToast('Ward Master refreshed!', 'success');
        });
    });

    $('#notificationBell').off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $('#notificationDropdown').toggleClass('show');
        if ($('#notificationDropdown').hasClass('show')) {
            LoadNotifications();
        }
    });

    $(document).off('click.notifOutside').on('click.notifOutside', function (e) {
        if (!$(e.target).closest('.notification-wrapper').length && !$(e.target).closest('#notificationBell').length) {
            $('#notificationDropdown').removeClass('show');
        }
    });

    $('#markAllRead').off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        MarkAllNotificationsAsRead();
    });
}

function extractWardRows(res) {
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.d)) return res.d;
    if (res && Array.isArray(res.Table)) return res.Table;
    if (res && Array.isArray(res.data)) return res.data;
    if (res && res.d && Array.isArray(res.d.Table)) return res.d.Table;
    return [];
}

function formatCompactList(csvText, maxVisible, unitLabel) {
    if (!csvText || String(csvText).trim() === '' || String(csvText).trim() === '-') {
        return { html: '-', text: '-', full: '' };
    }

    var parts = String(csvText)
        .split(',')
        .map(function (item) { return item.trim(); })
        .filter(Boolean);

    if (!parts.length) {
        return { html: '-', text: '-', full: '' };
    }

    var limit = maxVisible || 5;
    var suffix = unitLabel || 'more';
    var fullText = parts.join(', ');

    if (parts.length <= limit) {
        return {
            html: '<span class="ward-list-inline">' + escapeHtml(fullText) + '</span>',
            text: fullText,
            full: fullText
        };
    }

    var visibleText = parts.slice(0, limit).join(', ');
    var remaining = parts.length - limit;

    return {
        html: '<span class="ward-list-inline"><span>' + escapeHtml(visibleText) + '</span><span class="ward-more-pill">+' + remaining + ' ' + escapeHtml(suffix) + '</span></span>',
        text: visibleText + ' +' + remaining + ' ' + suffix,
        full: fullText
    };
}

function showValidationMessage(id, message) {
    var $element = $("#" + id);
    $element.next(".validation-message").remove();
    $element.after('<div class="validation-message">' + escapeHtml(message) + '</div>');
}

function ResetWardFilters() {
    $("#txtWardSearch").val("");
    $("#ddlWardStatusFilter").val("1");
    $("#txtWardStatusLabel").text("Active");
    $(".ward-filter-option").removeClass("selected");
    $('.ward-filter-option[data-value="1"]').addClass("selected");
    $("#wardStatusFilterBox").removeClass("open");
    LoadWardMaster("1");
}

function LoadFloorsForWard() {
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETFLOORSFORWARD"));
    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            wmFloors = extractWardRows(res);
            renderFloorItems();
        },
        error: function () {
            $('#floorDropdownMenu').html('<div class="ward-dropdown-empty">Unable to load floors</div>');
        }
    });
}

function LoadLocationsForWard() {
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETLOCATIONSFORWARD"));
    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            wmLocations = extractWardRows(res);
            renderLocationItems();
        },
        error: function () {
            $('#locationDropdownMenu').html('<div class="ward-dropdown-empty">Unable to load locations</div>');
        }
    });
}

function renderFloorItems() {
    var $menu = $('#floorDropdownMenu');
    if (!wmFloors.length) {
        $menu.html('<div class="ward-dropdown-empty">No floors found</div>');
        updateFloorSummary();
        return;
    }

    var html = wmFloors.map(function (f) {
        var id = String(f.FLOORID ?? f.FloorId ?? f.Id ?? '');
        var name = f.FLOORNAME || f.FloorName || ('Floor #' + id);
        return '<label class="ward-item">' +
            '<input type="checkbox" class="ward-checkbox floor-checkbox" value="' + escapeHtml(id) + '" />' +
            '<span><img src="../images/location.png" class="ward-icon" alt="" /> ' + escapeHtml(name) + '</span>' +
            '</label>';
    }).join('');

    $menu.html(html);
    $menu.find('.floor-checkbox').on('change', updateFloorSummary);
    updateFloorSummary();
}

function renderLocationItems() {
    var $menu = $('#locationDropdownMenu');
    if (!wmLocations.length) {
        $menu.html('<div class="ward-dropdown-empty">No locations found</div>');
        updateLocationSummary();
        return;
    }

    var html = wmLocations.map(function (loc) {
        var id = String(loc.Id ?? loc.id ?? '');
        var label = loc.ZoneName || loc.zoneName || loc.BEDNO || loc.bedNo || ('Location #' + id);
        return '<label class="ward-item">' +
            '<input type="checkbox" class="ward-checkbox location-checkbox" value="' + escapeHtml(id) + '" />' +
            '<span><img src="../images/location.png" class="ward-icon" alt="" /> ' + escapeHtml(label) + '</span>' +
            '</label>';
    }).join('');

    $menu.html(html); $menu.find('.location-checkbox').on('change', updateLocationSummary);
    updateLocationSummary();
}

function getSelectedValues(selector) {
    var vals = [];
    $(selector + ':checked').each(function () {
        vals.push(String($(this).val()));
    });
    return vals;
}

function setSelectedValues(selector, csv) {
    var set = new Set(
        String(csv || '')
            .split(',')
            .map(function (v) { return v.trim(); })
            .filter(Boolean)
    );
    $(selector).each(function () {
        $(this).prop('checked', set.has(String($(this).val())));
    });
}

function updateFloorSummary() {
    var ids = getSelectedValues('#floorDropdownMenu .floor-checkbox');
    if (!ids.length) {
        $('#txtFloorSummary').text('Select Floors');
        return;
    }
    var names = ids.map(function (id) {
        var found = wmFloors.find(function (f) { return String(f.FLOORID ?? f.FloorId ?? f.Id ?? '') === id; });
        return found ? (found.FLOORNAME || found.FloorName || id) : id;
    });
    var summaryInfo = formatCompactList(names.join(','), 5, 'more');
    $('#txtFloorSummary').html(summaryInfo.html);
}

function updateLocationSummary() {
    var ids = getSelectedValues('#locationDropdownMenu .location-checkbox');
    if (!ids.length) {
        $('#txtLocationSummary').text('Select Locations');
        return;
    }
    var names = ids.map(function (id) {
        var found = wmLocations.find(function (l) { return String(l.Id ?? l.id ?? '') === id; });
        return found ? (found.ZoneName || found.zoneName || found.BEDNO || id) : id;
    });
    var summaryInfo = formatCompactList(names.join(','), 5, 'more');
    $('#txtLocationSummary').html(summaryInfo.html);
}

window.openWardModal = function (ward) {
    $(".validation-message").remove();
    $("#txtWardName, #txtWardCode, #txtWardType").css("border-color", "#cbd5e1");
    $('#floorDropdownMenu, #locationDropdownMenu').removeClass('open');
    $('#wardStatusFilterBox').removeClass('open');

    if (ward) {
        $('#wardModalTitle').text('Edit Ward');
        $('#hfWardId').val(ward.ID ?? ward.id ?? '');
        $('#txtWardName').val(ward.WARDNAME ?? ward.wardName ?? '');
        $('#txtWardType').val(ward.WARDTYPE ?? ward.wardType ?? '');
        $('#txtWardCode').val(ward.WardCode ?? ward.wardCode ?? '');
        setSelectedValues('#floorDropdownMenu .floor-checkbox', ward.FloorIds ?? ward.floorIds ?? '');
        setSelectedValues('#locationDropdownMenu .location-checkbox', ward.LocationIds ?? ward.locationIds ?? '');
        var isActive = Number(ward.ISACTIVE ?? ward.isActive ?? 1) === 1;
        $('#chkWardActive').prop('checked', isActive);
        $('#btnDeleteWard').show();
    } else {
        $('#wardModalTitle').text('Add New Ward');
        $('#hfWardId').val('');
        $('#txtWardName').val('');
        $('#txtWardType').val('');
        $('#txtWardCode').val('');
        setSelectedValues('#floorDropdownMenu .floor-checkbox', '');
        setSelectedValues('#locationDropdownMenu .location-checkbox', '');
        $('#chkWardActive').prop('checked', true);
        $('#btnDeleteWard').hide();
    }

    updateFloorSummary();
    updateLocationSummary();

    var $backdrop = $('#wardModal');
    $backdrop.removeClass('show');
    void $backdrop[0].offsetWidth;
    $backdrop.addClass('show');
};

window.closeWardModal = function () {
    $('#floorDropdownMenu, #locationDropdownMenu').removeClass('open');
    $('#wardModal').removeClass('show');
};

function submitWard() {
    let isValid = true;
    $(".validation-message").remove();

    var id = (($("#hfWardId").val() || "") + "").trim();
    var wardName = (($("#txtWardName").val() || "") + "").trim();
    var wardType = (($("#txtWardType").val() || "") + "").trim();
    var wardCode = (($("#txtWardCode").val() || "") + "").trim();
    var floorIds = getSelectedValues('#floorDropdownMenu .floor-checkbox').join(',');
    var locationIds = getSelectedValues('#locationDropdownMenu .location-checkbox').join(',');
    var isActive = $("#chkWardActive").is(":checked") ? "1" : "0";
    var action = id ? "UPDATE" : "INSERT";

    if (wardName === "") {
        $("#txtWardName").css("border-color", "#ef4444");
        showValidationMessage("txtWardName", "Ward Name is required.");
        isValid = false;
    }

    if (!isValid) {
        setTimeout(function () {
            $("#txtWardName").css("border-color", "#cbd5e1");
            $(".validation-message").fadeOut(300, function () { $(this).remove(); });
        }, 3000);
        return false;
    }

    var processName = action === "UPDATE" ? "UPDATEWARDMASTER" : "INSERTWARDMASTER";
    var url;
    try {
        url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt(processName)) +
            "&ID=" + encodeURIComponent(Encrypt(id)) +
            "&WARDNAME=" + encodeURIComponent(Encrypt(wardName)) +
            "&WARDTYPE=" + encodeURIComponent(Encrypt(wardType)) +
            "&WARDCODE=" + encodeURIComponent(Encrypt(wardCode)) +
            "&FLOORIDS=" + encodeURIComponent(Encrypt(floorIds)) +
            "&LOCATIONIDS=" + encodeURIComponent(Encrypt(locationIds)) +
            "&ISACTIVE=" + encodeURIComponent(Encrypt(isActive));
    } catch (e) {
        alert("Encrypt/URL build failed: " + (e && e.message));
        return false;
    }

    $.ajax({
        url: url,
        method: "GET",
        dataType: "json",
        success: function (res) {
            var rows = extractWardRows(res);
            var successFlag = rows && rows[0] ? (rows[0].Success ?? rows[0].RESULT ?? "1") : "1";
            if (String(successFlag) === "1" || String(successFlag).toUpperCase() === "TRUE") {
                closeWardModal();
                $('#LBLRequestResult').html('Ward "' + escapeHtml(wardName) + '" ' + (action === "UPDATE" ? 'updated' : 'added') + ' Successfully.');
                ShowModalPopUp('modalSuccess');
                setTimeout(function () { HideModalPopUp('modalSuccess'); }, 2500);
                var activeFilter = $('#ddlWardStatusFilter').val();
                LoadWardMaster(activeFilter === '' ? null : activeFilter);
            } else {
                ShowToast("Failed to save ward.", "error");
            }
        },
        error: function (xhr, status) {
            ShowToast("Ajax error: " + status + " (" + xhr.status + ")", "error");
        }
    });
}

function deleteWard() {
    var idVal = (($('#hfWardId').val() || '') + '').trim();
    var wardName = (($('#txtWardName').val() || '') + '').trim();
    if (!idVal) return;

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("DELETEWARDMASTER")) +
        "&ID=" + encodeURIComponent(Encrypt(idVal)) +
        "&ISACTIVE=" + encodeURIComponent(Encrypt("2"));

    $.ajax({
        url: url,
        method: "GET",
        dataType: "json",
        success: function () {
            closeWardModal();
            $('#LBLRequestResult').html('Ward "' + escapeHtml(wardName) + '" deleted Successfully.');
            ShowModalPopUp('modalSuccess');
            setTimeout(function () { HideModalPopUp('modalSuccess'); }, 2500);
            var activeFilter = $('#ddlWardStatusFilter').val();
            LoadWardMaster(activeFilter === '' ? null : activeFilter);
        },
        error: function () {
            ShowToast('Failed to delete ward.', 'error');
        }
    });
}

function LoadWardMaster(isActiveFilter, callback) {
    if (typeof isActiveFilter === 'function') {
        callback = isActiveFilter;
        isActiveFilter = "1";
    }
    if (isActiveFilter === undefined) {
        isActiveFilter = "1";
    }

    $('#tblWardBody').html('<tr><td colspan="7" class="empty-ward-cell"><i class="fa fa-spinner fa-spin"></i> Loading wards...</td></tr>');

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETWARDMASTER"));
    if (isActiveFilter !== null && isActiveFilter !== '') {
        url += "&ISACTIVE=" + encodeURIComponent(Encrypt(String(isActiveFilter)));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            wmAllWards = extractWardRows(res);
            filterWards();
            if (callback) callback();
        },
        error: function () {
            $('#tblWardBody').html('<tr><td colspan="7" class="empty-ward-cell">Error loading wards</td></tr>');
            if (callback) callback();
        }
    });
}

function filterWards() {
    var search = ($('#txtWardSearch').val() || '').toLowerCase().trim();
    var statusFilter = $('#ddlWardStatusFilter').val();

    wmFilteredWards = wmAllWards.filter(function (w) {
        var st = String(w.ISACTIVE ?? w.isActive ?? '1');
        if (st === '2') return false;
        if (statusFilter !== '' && st !== statusFilter) return false;
        if (!search) return true;

        var hay = [
            w.WARDNAME ?? w.wardName,
            w.WARDTYPE ?? w.wardType,
            w.WardCode ?? w.wardCode,
            w.FloorNames ?? w.floorNames,
            w.LocationNames ?? w.locationNames
        ].join(' ').toLowerCase();

        return hay.indexOf(search) > -1;
    });

    $("#wardCountText").text(wmFilteredWards.length + " of " + wmAllWards.length + " wards");
    wmCurrentPage = 1;
    renderTable();
}

function renderTable() {
    var tbody = $('#tblWardBody');
    tbody.empty();

    if (!wmFilteredWards.length) {
        tbody.html('<tr><td colspan="7" class="empty-ward-cell">No wards found</td></tr>');
        updatePaginationInfo(0);
        return;
    }

    var start = (wmCurrentPage - 1) * wmRowsPerPage;
    var end = Math.min(start + wmRowsPerPage, wmFilteredWards.length);
    var rows = wmFilteredWards.slice(start, end);

    $.each(rows, function (i, w) {
        var id = Number(w.ID ?? w.id);
        var name = w.WARDNAME ?? w.wardName ?? '-';
        var desc = w.WARDTYPE ?? w.wardType ?? '-';
        var code = w.WardCode ?? w.wardCode ?? '-';
        var rawFloors = w.FloorNames ?? w.floorNames ?? '-';
        var rawLocations = w.LocationNames ?? w.locationNames ?? '-';
        var isActive = Number(w.ISACTIVE ?? w.isActive ?? 1) === 1;

        var floorInfo = formatCompactList(rawFloors, 5, 'more');
        var locationInfo = formatCompactList(rawLocations, 5, 'more');

        var statusHtml = isActive
            ? '<span class="ward-status-badge active">Active</span>'
            : '<span class="ward-status-badge inactive">Inactive</span>';

        var html = '<tr>' +
            '<td><strong>' + escapeHtml(name) + '</strong></td>' +
            '<td>' + escapeHtml(desc) + '</td>' +
            '<td><strong>' + escapeHtml(code) + '</strong></td>' +
            '<td class="ward-list-cell" title="' + escapeHtml(floorInfo.full) + '">' + floorInfo.html + '</td>' +
            '<td class="ward-list-cell" title="' + escapeHtml(locationInfo.full) + '">' + locationInfo.html + '</td>' +
            '<td>' + statusHtml + '</td>' +
            '<td class="ward-action-cell"><button type="button" class="btn-ward-edit" title="Edit Ward" onclick="editWardRecord(' + id + ')"><i class="fa fa-pencil-alt"></i></button></td>' +
            '</tr>';

        tbody.append(html);
    });

    updatePaginationInfo(wmFilteredWards.length);
}

function editWardRecord(id) {
    var found = wmAllWards.find(function (w) { return Number(w.ID ?? w.id) === Number(id); });
    if (found) openWardModal(found);
}

function updatePaginationInfo(total) {
    wmTotalPages = Math.ceil(total / wmRowsPerPage) || 1;
    var start = (wmCurrentPage - 1) * wmRowsPerPage + 1;
    var end = Math.min(wmCurrentPage * wmRowsPerPage, total);

    $('#startRecord').text(total > 0 ? start : 0);
    $('#endRecord').text(end);
    $('#totalRecords').text(total);

    var container = $('#paginationControls');
    container.empty();
    if (wmTotalPages <= 1) return;

    var prevDisabled = wmCurrentPage <= 1 ? 'disabled' : '';
    var html = '<button type="button" class="page-btn pagination-prev" data-page="' + (wmCurrentPage - 1) + '" ' + prevDisabled + '>‹ Previous</button>';

    for (var i = 1; i <= wmTotalPages; i++) {
        var active = i === wmCurrentPage ? 'active' : '';
        html += '<button type="button" class="page-btn ' + active + '" data-page="' + i + '">' + i + '</button>';
    }

    var nextDisabled = wmCurrentPage >= wmTotalPages ? 'disabled' : '';
    html += '<button type="button" class="page-btn pagination-next" data-page="' + (wmCurrentPage + 1) + '" ' + nextDisabled + '>Next ›</button>';
    container.html(html);
}

$(document).on('click', '#paginationControls .page-btn:not(.pagination-prev):not(.pagination-next)', function () {
    var page = parseInt($(this).data('page'), 10);
    if (page > 0 && page <= wmTotalPages) {
        wmCurrentPage = page;
        renderTable();
    }
});

$(document).on('click', '#paginationControls .pagination-prev', function (e) {
    e.preventDefault();
    if (wmCurrentPage > 1) {
        wmCurrentPage--;
        renderTable();
    }
});

$(document).on('click', '#paginationControls .pagination-next', function (e) {
    e.preventDefault();
    if (wmCurrentPage < wmTotalPages) {
        wmCurrentPage++;
        renderTable();
    }
});

function getOrderDashRoleId() {
    return (sessionStorage.getItem('ROLE') || sessionStorage.getItem('ROLEID') || '0').toString();
}

function LoadNotifications() {
    var roleId = getOrderDashRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETNOTIFICATIONSLIST")) +
        "&MAXCOUNT=" + encodeURIComponent(Encrypt("20")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function (res) {
            RenderNotifications(extractWardRows(res));
            GetUnreadCount();
        },
        error: function () { }
    });
}

function RenderNotifications(notifications) {
    var html = '';
    var unreadCount = 0;
    if (notifications && notifications.length > 0) {
        $.each(notifications, function (i, item) {
            var isRead = item.IS_READ === true || item.IS_READ === 1;
            if (!isRead) unreadCount++;
            var iconClass = (item.NOTIFICATION_TYPE || 'info').toLowerCase();
            var icon = getNotificationIcon(iconClass);
            var notificationId = item.NOTIFICATION_ID || item.ID || i;
            html += '<div class="notification-item' + (isRead ? ' read' : ' unread') + '" data-id="' + escapeHtml(String(notificationId)) + '">' +
                '<div class="notification-icon ' + escapeHtml(iconClass) + '"><img src="' + escapeHtml(icon) + '" alt="' + escapeHtml(iconClass) + '"></div>' +
                '<div class="notification-content"><div class="notification-text">' +
                '<h4>' + escapeHtml(item.NOTIFICATION_HEADER || '') + '</h4>' +
                '<p>' + escapeHtml(item.NOTIFICATION_MESSAGE || '') + '</p></div>' +
                '<div class="notification-time">' + escapeHtml(item.TIME_AGO || '') + '</div></div>' +
                (!isRead ? '<span class="unread-dot"></span>' : '') + '</div>';
        });
    } else {
        html = '<div class="notification-item notification-empty">No new notifications</div>';
    }
    $('#notificationList').html(html);
    $('#notificationCount').text(unreadCount);
    if (unreadCount > 0) {
        $('#notificationCount').addClass('show');
    } else {
        $('#notificationCount').removeClass('show');
    }
}

$(document).on('click', '.notification-item.unread[data-id]', function () {
    var id = $(this).data('id');
    var $this = $(this); $this.removeClass('unread');
    $this.find('.unread-dot').remove(); $this.css({
        'transition': 'opacity 0.5s ease, transform 0.3s ease',
        'opacity': '0',
        'transform': 'translateX(20px)'
    });
    MarkNotificationAsRead(id);
    setTimeout(function () {
        $this.remove();
        var currentCount = parseInt($('#notificationCount').text(), 10) || 0;
        var newCount = Math.max(0, currentCount - 1);
        $('#notificationCount').text(newCount);
        if (newCount <= 0) {
            $('#notificationCount').removeClass('show');
        }
        if ($('.notification-item').length === 0) {
            $('#notificationList').html('<div class="notification-item notification-empty">No new notifications</div>');
        }
    }, 600);
});

function MarkNotificationAsRead(NotificationID) {
    var roleId = getOrderDashRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKNOTIFICATIONASREAD")) +
        "&NOTIFICATIONID=" + encodeURIComponent(Encrypt(NotificationID)) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function () {
            var currentCount = parseInt($('#notificationCount').text(), 10) || 0;
            var newCount = Math.max(0, currentCount - 1);
            $('#notificationCount').text(newCount);
            if (newCount <= 0) {
                $('#notificationCount').removeClass('show');
            }
        }
    });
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

function GetUnreadCount() {
    var roleId = getOrderDashRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETUNREADNOTIFICATIONCOUNTS")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function (res) {
            var rows = extractWardRows(res);
            if (rows && rows.length > 0) {
                var count = rows[0].UNREAD_COUNT || 0;
                var $badge = $('#notificationCount');
                if ($badge.length > 0) {
                    $badge.text(count);
                    if (count > 0) {
                        $badge.addClass('show');
                    } else {
                        $badge.removeClass('show');
                    }
                }
            } else {
                $('#notificationCount').removeClass('show');
            }
        }
    });
}

function MarkAllNotificationsAsRead() {
    var roleId = getOrderDashRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKALLNOTIFICATIONSASREAD")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function () {
            $('.notification-item.unread').each(function () {
                var $this = $(this);
                $this.removeClass('unread').addClass('read'); $this.find('.unread-dot').remove();
            });
            $('#notificationCount').text(0).removeClass('show');
            if ($('.notification-item').length === 0) {
                $('#notificationList').html('<div class="notification-item notification-empty">No new notifications</div>');
            }
            ShowToast('All notifications marked as read', 'success');
            LoadNotifications();
        },
        error: function () {
            ShowToast('Failed to mark all as read', 'error');
        }
    });
}

function ShowToast(message, type) {
    type = type || 'success';
    var toast = $('#dashToastNotification');
    if (toast.length === 0) {
        $('body').append('<div class="dash-toast-notification" id="dashToastNotification"><i class="fas fa-check-circle"></i><span id="dashToastMessage"></span><button type="button" class="toast-close" onclick="HideDashToast();">&times;</button></div>');
        toast = $('#dashToastNotification');
    }
    var icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
    toast.find('i').attr('class', 'fas ' + icon);
    toast.find('#dashToastMessage').text(message);
    toast.removeClass('success error warning info').addClass(type).addClass('show');
    clearTimeout(toast.data('timer'));
    toast.data('timer', setTimeout(function () {
        HideDashToast();
    }, 3000));
}

function HideDashToast() {
    var toast = $('#dashToastNotification');
    toast.removeClass('show');
    if (toast.data('timer')) {
        clearTimeout(toast.data('timer'));
        toast.data('timer', null);
    }
}

function ShowModalPopUp(ModalId) {
    $('#' + ModalId).modal('show');
}

function HideModalPopUp(ModalId) {
    $('#' + ModalId).modal('hide');
}

function escapeHtml(value) {
    if (!value && value !== 0) return '';
    return String(value).replace(/[&<>"']/g, function (ch) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[ch];
    });
}

function Encrypt(Value) {
    if (typeof CryptoKey === 'undefined' || typeof CryptoPwd === 'undefined') return String(Value ?? '');
    try {
        var key = CryptoJS.enc.Utf8.parse(CryptoKey);
        var iv = CryptoJS.enc.Utf8.parse(CryptoPwd);
        var encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(String(Value ?? '')), key, {
            keySize: 128 / 8,
            iv: iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });
        return encrypted.toString();
    } catch (e) {
        return String(Value ?? '');
    }
}