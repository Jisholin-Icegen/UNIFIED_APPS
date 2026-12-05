var globalTrayData = [];
var tvVerifiedMap = {};

function getTvUserName() {
    var name = sessionStorage.getItem("NAME");
    return (name && name.trim() !== "") ? name.trim() : "System";
}

function LoadTrayVerificationList() {
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETTRAYVERIFICATIONLIST"));
    var $btn = $("#btnRefreshTrays");
    var spinStart = Date.now();

    $btn.addClass("is-spinning");

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var rows = (typeof res === "string") ? JSON.parse(res) : (res || []);
            globalTrayData = Array.isArray(rows) ? rows : [];
            RenderTrayVerificationCards();
        },
        error: function () {
            console.error("Ajax Error while loading tray verification list.");
            $("#trayVerificationGrid").html(
                '<div class="tv-empty-state">Unable to load trays right now. Please try again.</div>'
            );
        },
        complete: function () {
            var elapsed = Date.now() - spinStart;
            var remaining = Math.max(0, 500 - elapsed);
            setTimeout(function () {
                $btn.removeClass("is-spinning");
            }, remaining);
        }
    });
}

function groupTrayRows(rows) {
    var map = {};
    var order = [];

    $.each(rows, function (i, r) {
        var key = (r.ORDER_ID || r.ORDERID || r.ID || ("ROW_" + i)).toString();
        if (!map[key]) {
            var isVisitor = (r.IS_VISITOR === true || r.IS_VISITOR === 1 ||
                String(r.PATIENT_TYPE || r.ORDERTYPE || "").toUpperCase() === "VISITOR");
            var isQualityDone = (r.QUALITY_VERIFIED === true || r.QUALITY_VERIFIED === 1 ||
                r.ISAPPROVEQUALITY === true || r.ISAPPROVEQUALITY === 1 ||
                String(r.QUALITY_STATUS || "").toUpperCase() === "VERIFIED");
            var isApproved = (r.IS_APPROVED === true || r.IS_APPROVED === 1 ||
                r.ISAPPROVEDFORDELIVERY === true || r.IS_APPROVEDFORDELIVERY === 1 ||
                String(r.TRAY_STATUS || r.STATUS || "").toUpperCase() === "APPROVED");

            map[key] = {
                orderId: r.ORDER_ID || r.ORDERID || key,
                orderCode: r.ORDER_CODE || r.ORDERNO || key,
                patientName: r.PATIENT_NAME || r.PATIENTNAME || "",
                roomNo: r.ROOM_NO || r.ROOMNO || "",
                mealType: r.MEAL_TYPE || r.MEALTYPE || "",
                isVisitor: isVisitor,
                elapsedText: r.ELAPSED_TEXT || r.TIME_ELAPSED || "",
                trayStatus: r.TRAY_STATUS || "Assembling",
                allergenText: r.ALLERGEN_CHECK || r.ALLERGENS || r.ALLERGIES || "",
                dietType: r.DIET_TYPE || r.DIETTYPE || r.DIETARYTYPE || "",
                qualityVerified: isQualityDone || isApproved || Boolean(tvVerifiedMap[key] && tvVerifiedMap[key].quality),
                approved: isApproved || Boolean(tvVerifiedMap[key] && tvVerifiedMap[key].approved),
                items: []
            };
            order.push(key);
        }

        var itemName = r.ITEM_NAME || r.FOODNAME || "";
        var qty = r.QUANTITY || r.QTY || 1;
        if (itemName) {
            map[key].items.push({
                name: itemName,
                qty: qty
            });
        }
    });

    return $.map(order, function (k) { return map[k]; });
}

function RenderTrayVerificationCards() {
    var trays = groupTrayRows(globalTrayData);
    var totalCount = trays.length;
    var verifiedCount = 0;

    $.each(trays, function (i, t) {
        if (t.qualityVerified || t.approved) {
            verifiedCount++;
        }
    });

    $("#tvVerifiedCount").text(verifiedCount);
    $("#tvTotalCount").text(totalCount);

    var $grid = $("#trayVerificationGrid");
    $grid.empty();

    if (totalCount === 0) {
        $grid.html('<div class="tv-empty-state">No trays pending verification.</div>');
        return;
    }

    $.each(trays, function (i, tray) {
        var hasAllergen = tray.allergenText && tray.allergenText.trim().length > 0;
        var hasDiet = tray.dietType && tray.dietType.trim().length > 0;
        var isQualDone = Boolean(tray.qualityVerified || tray.approved);

        var cardClasses = "tv-card" +
            (isQualDone ? " quality-verified" : (hasAllergen ? " has-allergen" : "")) +
            (tray.approved ? " verified-card" : "");

        var avatarHtml = tray.isVisitor
            ? '<div class="tv-avatar visitor-avatar"><i class="far fa-user"></i></div>'
            : '<div class="tv-avatar"><i class="far fa-user"></i></div>';

        var visitorBadge = tray.isVisitor
            ? '<span class="tv-visitor-badge">VISITOR</span>'
            : '';

        var dietBadge = hasDiet
            ? '<span class="tv-diet-badge"><i class="fas fa-utensils"></i> ' + escapeTvHtml(tray.dietType) + '</span>'
            : '';

        var timerHtml = tray.elapsedText
            ? '<span class="tv-timer-pill"><i class="fas fa-exclamation-triangle"></i> ' + escapeTvHtml(tray.elapsedText) + '</span>'
            : '';

        var statusLabel = tray.approved ? "Approved" : (tray.trayStatus || "Assembling");
        var statusClass = tray.approved ? "tv-status-pill approved" : "tv-status-pill";

        var allergenHtml = hasAllergen
            ? '<div class="tv-allergen-banner"><i class="fas fa-exclamation-triangle"></i> <span><strong>ALLERGEN CHECK:</strong> ' + escapeTvHtml(tray.allergenText) + '</span></div>'
            : '';

        var itemCount = tray.items.length;
        var itemsRowsHtml = "";
        $.each(tray.items, function (idx, it) {
            itemsRowsHtml +=
                '<div class="tv-item-row">' +
                '<span class="tv-qty-box">' + escapeTvHtml(it.qty) + '</span>' +
                '<span class="tv-item-name">' + escapeTvHtml(it.name) + '</span>' +
                '</div>';
        });

        var qualityBtnClass = isQualDone ? "tv-btn-quality is-done" : "tv-btn-quality";
        var qualityBtnText = isQualDone ? "Verified" : "Verify Quality";
        var qualityIcon = isQualDone ? "far fa-check-circle" : "fas fa-shield-alt";

        var isApproveLocked = !isQualDone || Boolean(tray.approved);
        var approveDisabledAttr = isApproveLocked ? "disabled" : "";
        var approveClickHandler = isApproveLocked
            ? ""
            : 'onclick="ApproveTrayForDelivery(\'' + escapeTvJs(tray.orderId) + '\')"';
        var approveText = tray.approved ? "Approved for Delivery" : "Approve for Delivery";

        var cardHtml =
            '<div class="' + cardClasses + '" data-order-id="' + escapeTvHtml(tray.orderId) + '">' +
            '<div class="tv-card-top">' +
            '<div class="tv-patient-block">' +
            avatarHtml +
            '<div>' +
            '<div class="tv-patient-name-row">' +
            '<h4 class="tv-patient-name">' + escapeTvHtml(tray.patientName) + '</h4>' +
            visitorBadge +
            dietBadge +
            '</div>' +
            '<div class="tv-meta-row">' +
            '<span class="tv-order-pill">' + escapeTvHtml(tray.orderCode) + '</span>' +
            '<span><i class="fas fa-map-marker-alt"></i> Rm ' + escapeTvHtml(tray.roomNo) + '</span>' +
            '<span>' + escapeTvHtml(tray.mealType) + '</span>' +
            '</div>' +
            '</div>' +
            '</div>' +
            '<div class="tv-status-group">' +
            timerHtml +
            '<span class="' + statusClass + '">' + escapeTvHtml(statusLabel) + '</span>' +
            '</div>' +
            '</div>' +
            allergenHtml +
            '<div class="tv-items-box">' +
            '<div class="tv-items-label">' + itemCount + ' ITEM' + (itemCount === 1 ? '' : 'S') + ' TO VERIFY</div>' +
            itemsRowsHtml +
            '</div>' +
            '<div class="tv-card-actions">' +
            '<button type="button" class="' + qualityBtnClass + '" onclick="VerifyTrayQuality(\'' + escapeTvJs(tray.orderId) + '\', ' + isQualDone + ')">' +
            '<i class="' + qualityIcon + '"></i> ' + qualityBtnText +
            '</button>' +
            '<button type="button" class="tv-btn-approve" ' + approveDisabledAttr + ' ' + approveClickHandler + '>' +
            '<i class="far fa-check-circle"></i> ' + approveText +
            '</button>' +
            '</div>' +
            '</div>';

        $grid.append(cardHtml);
    });
}

function VerifyTrayQuality(orderId, isCurrentlyVerified) {
    if (!orderId) return;

    var userName = getTvUserName();
    var nextVerifiedState = isCurrentlyVerified ? "0" : "1";

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("VERIFYTRAYQUALITY")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(orderId.toString())) +
        "&ISVERIFIED=" + encodeURIComponent(Encrypt(nextVerifiedState)) +
        "&UPDATEDBY=" + encodeURIComponent(Encrypt(userName));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var data = (typeof res === "string") ? JSON.parse(res) : res;
            if (!data || !data.length || data[0].RESULT === "TRUE" || data[0].RESULT === "SUCCESS") {
                tvVerifiedMap[orderId] = tvVerifiedMap[orderId] || {};
                tvVerifiedMap[orderId].quality = (nextVerifiedState === "1");
                if (nextVerifiedState === "0") {
                    tvVerifiedMap[orderId].approved = false;
                }
                LoadTrayVerificationList();
            } else {
                alert(data[0].MSG || "Unable to update tray quality status.");
            }
        },
        error: function () {
            alert("Ajax Error while updating tray quality status.");
        }
    });
}

var tvToastTimer = null;

function ShowTrayToast(message) {
    var $toast = $("#tvApprovalToast");
    if ($toast.length === 0) {
        $toast = $('<div id="tvApprovalToast" class="tv-toast-banner" role="status" aria-live="polite">' +
            '<i class="far fa-check-circle"></i>' +
            '<span id="tvApprovalToastMsg"></span>' +
            '</div>');
        $("body").append($toast);
    }

    $("#tvApprovalToastMsg").text(message || "Tray verified and approved for delivery");
    $toast.addClass("show");

    clearTimeout(tvToastTimer);
    tvToastTimer = setTimeout(function () {
        $toast.removeClass("show");
    }, 3000);
}

function ApproveTrayForDelivery(orderId) {
    if (!orderId) return;

    var userName = getTvUserName();
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("APPROVETRAYFORDELIVERY")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(orderId.toString())) +
        "&UPDATEDBY=" + encodeURIComponent(Encrypt(userName));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var data = (typeof res === "string") ? JSON.parse(res) : res;
            if (!data || !data.length || data[0].RESULT === "TRUE" || data[0].RESULT === "SUCCESS") {
                tvVerifiedMap[orderId] = tvVerifiedMap[orderId] || {};
                tvVerifiedMap[orderId].quality = true;
                tvVerifiedMap[orderId].approved = true;
                ShowTrayToast("Tray verified and approved for delivery");
                LoadTrayVerificationList();
            } else {
                alert(data[0].MSG || "Unable to approve tray for delivery.");
            }
        },
        error: function () {
            alert("Ajax Error while approving tray for delivery.");
        }
    });
}

function escapeTvHtml(val) {
    if (val === null || val === undefined) return "";
    return String(val).replace(/[&<>"']/g, function (ch) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[ch];
    });
}

function escapeTvJs(val) {
    if (val === null || val === undefined) return "";
    return String(val).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}


var TV_NOTIF_IMG = "../images/Assembler/";
var TV_NOTIF_POLL_MS = 30000;
var tvNotifPollTimer = null;

function getTvRoleId() {
    return (sessionStorage.getItem("ROLE") || sessionStorage.getItem("ROLEID") || "0").toString();
}

function getTvNotificationIcon(type) {
    switch (type) {
        case "error": return TV_NOTIF_IMG + "alert.png";
        case "warning": return TV_NOTIF_IMG + "alert.png";
        case "info": return TV_NOTIF_IMG + "notification.png";
        case "success": return TV_NOTIF_IMG + "check-mark.png";
        default: return TV_NOTIF_IMG + "bell-school.png";
    }
}

function setTvBadge(count) {
    var $badge = $("#notificationCount");
    $badge.text(count > 99 ? "99+" : count);
    if (count > 0) {
        $badge.addClass("show");
    } else {
        $badge.removeClass("show");
    }
}

function FillTvUserChip() {
    var $name = $("#spndepNursname");
    var $role = $("#spnUserTypeLabel");

    if ($name.length && $.trim($name.text()) === "") {
        $name.text(sessionStorage.getItem("NAME") || "");
    }
    if ($role.length && $.trim($role.text()) === "") {
        $role.text(
            sessionStorage.getItem("ROLENAME") ||
            sessionStorage.getItem("ROLE_NAME") ||
            sessionStorage.getItem("USERTYPE") ||
            ""
        );
    }
}


function InitTvNotifications() {
    FillTvUserChip();
    LoadTvNotifications();

    $("#notificationBell").off("click").on("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var $dd = $("#notificationDropdown");
        $dd.toggleClass("show");
        if ($dd.hasClass("show")) {
            LoadTvNotifications();
        }
    });

    $(document).off("click.tvNotifOutside").on("click.tvNotifOutside", function (e) {
        if (!$(e.target).closest(".notification-wrapper").length) {
            $("#notificationDropdown").removeClass("show");
        }
    });

    $(document).off("keydown.tvNotifEsc").on("keydown.tvNotifEsc", function (e) {
        if (e.key === "Escape") {
            $("#notificationDropdown").removeClass("show");
        }
    });

    $("#markAllRead").off("click").on("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        MarkAllTvNotificationsAsRead();
    });

    $(document).off("click.tvNotifItem")
        .on("click.tvNotifItem", ".notification-item.unread[data-id]", function () {
            var $item = $(this);
            var notificationId = $item.data("id");

            $item.removeClass("unread").addClass("read");
            $item.find(".unread-dot").remove();

            MarkTvNotificationAsRead(notificationId, $item);
        });

    StartTvNotificationPolling();
    document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
            StopTvNotificationPolling();
        } else {
            GetTvUnreadCount();
            StartTvNotificationPolling();
        }
    });
}

function StartTvNotificationPolling() {
    StopTvNotificationPolling();
    tvNotifPollTimer = setInterval(function () {
        if (document.hidden) return;
        GetTvUnreadCount();
    }, TV_NOTIF_POLL_MS);
}

function StopTvNotificationPolling() {
    if (tvNotifPollTimer) {
        clearInterval(tvNotifPollTimer);
        tvNotifPollTimer = null;
    }
}


function LoadTvNotifications(onDone) {
    var roleId = getTvRoleId();

    if (!roleId || roleId === "0") {
        RenderTvNotifications([]);
        if (onDone) onDone();
        return;
    }

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETNOTIFICATIONSLIST")) +
        "&MAXCOUNT=" + encodeURIComponent(Encrypt("20")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function (res) {
            var rows = (typeof res === "string") ? JSON.parse(res) : res;
            RenderTvNotifications(rows || []);
        },
        error: function (xhr, status) {
            if (status !== "timeout" && status !== "abort") {
                console.log("Notification load error:", status);
                RenderTvNotifications([]);
            }
        },
        complete: function () {
            if (onDone) onDone();
        }
    });
}

function RenderTvNotifications(notifications) {
    var $list = $("#notificationList");
    if (!$list.length) return;

    $list.find(".notification-item").remove();

    if (!notifications || notifications.length === 0) {
        $("#notifPanelEmpty").show();
        setTvBadge(0);
        return;
    }

    $("#notifPanelEmpty").hide();

    var unreadCount = 0;

    $.each(notifications, function (i, item) {
        var isRead = item.IS_READ === true || item.IS_READ === 1 || item.IS_READ === "1";
        if (!isRead) unreadCount++;

        var type = String(item.NOTIFICATION_TYPE || "info").toLowerCase();
        var id = item.NOTIFICATION_ID || item.ID || i;

        var html =
            '<div class="notification-item ' + (isRead ? "read" : "unread") + '" data-id="' + escapeTvHtml(id) + '">' +
            '<div class="notification-icon ' + escapeTvHtml(type) + '">' +
            '<img src="' + getTvNotificationIcon(type) + '" alt="' + escapeTvHtml(type) + '">' +
            '</div>' +
            '<div class="notification-content">' +
            '<div class="notification-text">' +
            '<h4>' + escapeTvHtml(item.NOTIFICATION_HEADER || "") + '</h4>' +
            '<p>' + escapeTvHtml(item.NOTIFICATION_MESSAGE || "") + '</p>' +
            '</div>' +
            '<div class="notification-time">' + escapeTvHtml(item.TIME_AGO || "") + '</div>' +
            '</div>' +
            (!isRead ? '<span class="unread-dot"></span>' : '') +
            '</div>';

        $list.append(html);
    });

    setTvBadge(unreadCount);
}

function GetTvUnreadCount() {
    var roleId = getTvRoleId();
    if (!roleId || roleId === "0") return;

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETUNREADNOTIFICATIONCOUNTS")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function (res) {
            var rows = (typeof res === "string") ? JSON.parse(res) : res;
            var count = (rows && rows.length > 0) ? (parseInt(rows[0].UNREAD_COUNT, 10) || 0) : 0;
            setTvBadge(count);
            if ($("#notificationDropdown").hasClass("show")) {
                LoadTvNotifications();
            }
        },
        error: function (xhr, status) {
            if (status !== "timeout" && status !== "abort") {
                console.log("Unable to get notification count:", status);
            }
        }
    });
}

function MarkTvNotificationAsRead(notificationId, $item) {
    var roleId = getTvRoleId();
    if (!roleId || roleId === "0") return;

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("MARKNOTIFICATIONASREAD")) +
        "&NOTIFICATIONID=" + encodeURIComponent(Encrypt(String(notificationId))) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function () {
            var done = function () {
                GetTvUnreadCount();
                if ($("#notificationList .notification-item").length === 0) {
                    $("#notifPanelEmpty").show();
                }
                if (typeof LoadTrayVerificationList === "function") {
                    LoadTrayVerificationList();
                }
            };

            if ($item && $item.length) {
                $item.fadeOut(300, function () {
                    $(this).remove();
                    done();
                });
            } else {
                done();
            }
        },
        error: function (xhr, status) {
            if (status !== "timeout" && status !== "abort") {
                console.log("Error marking notification as read:", status);
            }
        }
    });
}

function MarkAllTvNotificationsAsRead() {
    var roleId = getTvRoleId();
    if (!roleId || roleId === "0") return;

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("MARKALLNOTIFICATIONSASREAD")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function () {
            $("#notificationList .notification-item").removeClass("unread").addClass("read");
            $("#notificationList .unread-dot").remove();
            setTvBadge(0);
            LoadTvNotifications();
            ShowTrayToast("All notifications marked as read");  
        },
        error: function (xhr, status) {
            if (status === "timeout" || status === "abort") return;
            alert("Failed to mark all as read");
        }
    });
}