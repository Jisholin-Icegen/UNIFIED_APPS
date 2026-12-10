var lastKitchenReportRows = [];

function LoadDietTypeDropdown() {
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETDIETTYPEDROPDOWN"));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            $("#ddlDietType").empty();
            $("#ddlDietType").append('<option value="">All Menu</option>');
            $.each(res, function (i, item) {
                var val = item.NAME || item.CODE || "";
                var text = item.NAME || item.CODE || "";
                $("#ddlDietType").append('<option value="' + escapeHtml(val) + '">' + escapeHtml(text) + '</option>');
            });
        }
    });
}

function LoadServingDropdown() {
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETSERVINGDROPDOWN"));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            $("#ddlServing").empty();
            $("#ddlServing").append('<option value="">[Select Session]</option>');

            $("#ddlCutoffTime").empty();
            $("#ddlCutoffTime").append('<option value="">[All Timeframes]</option>');

            $.each(res, function (i, item) {
                var servVal = item.NAME || item.CODE || "";
                var servText = item.NAME || item.CODE || "";
                $("#ddlServing").append('<option value="' + escapeHtml(servVal) + '">' + escapeHtml(servText) + '</option>');

                var timeWindow = item.ENDTIME || item.EndTime || item.STARTTIME || item.StartTime || "";
                if (timeWindow) {
                    var label = servText + " (" + timeWindow + ")";
                    $("#ddlCutoffTime").append('<option value="' + escapeHtml(timeWindow) + '">' + escapeHtml(label) + '</option>');
                }
            });
        }
    });
}

function FormatSlashDate(dateStr) {
    if (!dateStr) return "";
    var parts = dateStr.split("-");
    if (parts.length === 3) {
        return parts[1] + "/" + parts[2] + "/" + parts[0];
    }
    return dateStr;
}

function FormatPatientMrn(item) {
    var p = (item.PATIENTNAME || "").trim();
    var m = (item.MRN || "").trim();
    if (p && m) return p + " (" + m + ")";
    return p || m || "-";
}

function FormatRoomBedCell(item) {
    return (item.ROOMBED || item.ROOMNO || "").trim() || "-";
}

function FormatAllergyCell(item) {
    var a = (item.ALLERGENS || "").trim();
    if (!a || a.toLowerCase() === "none") return "-";
    return a;
}

function LoadOrderReports() {
    var planDate = $("#txtPlanDate").val();
    var dietType = $("#ddlDietType").val();
    var servingType = $("#ddlServing").val();
    var cutoffTime = $("#ddlCutoffTime").val();
    var menuChoices = $("#ddlMenuChoices").val();
    var menuAddOns = $("#ddlMenuAddOns").val();
    var hideDietBreakdown = $("#ddlHideDietBreakdown").val();
    var kitchenId = $("#ddlKitchen").val();
    var excludeDischarged = $("#chkExcludeDischarged").is(":checked") ? "1" : "0";

    var sessionText = $("#ddlServing option:selected").val() ? $("#ddlServing option:selected").text() : "All Sessions";
    var cutoffText = $("#ddlCutoffTime option:selected").val() ? $("#ddlCutoffTime option:selected").text() : "[All Timeframes]";
    var selectedMenuText = $("#ddlDietType option:selected").val() ? $("#ddlDietType option:selected").text() : "All Menu";

    $("#lblMetaOrderDate").text(FormatSlashDate(planDate));
    $("#lblMetaServeSession").text(sessionText + " " + cutoffText);
    $("#lblMetaSelectedMenu").text(selectedMenuText);
    $("#lblSelectedMenu").text(selectedMenuText);

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETKITCHENORDERREPORT")) +
        "&PLANDATE=" + encodeURIComponent(Encrypt(planDate)) +
        "&DIETTYPE=" + encodeURIComponent(Encrypt(dietType)) +
        "&SERVINGTYPE=" + encodeURIComponent(Encrypt(servingType)) +
        "&CUTOFFTIME=" + encodeURIComponent(Encrypt(cutoffTime)) +
        "&MENUCHOICES=" + encodeURIComponent(Encrypt(menuChoices)) +
        "&MENUADDONS=" + encodeURIComponent(Encrypt(menuAddOns)) +
        "&HIDEDIETBREAKDOWN=" + encodeURIComponent(Encrypt(hideDietBreakdown)) +
        "&KITCHENID=" + encodeURIComponent(Encrypt(kitchenId)) +
        "&EXCLUDEDISCHARGED=" + encodeURIComponent(Encrypt(excludeDischarged));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            lastKitchenReportRows = res || [];
            var $tbody = $("#tblKitchenSummaryBody");
            $tbody.empty();

            if (!res || res.length === 0) {
                $tbody.html(
                    '<tr>' +
                    '<td colspan="8" class="empty-table-state">No kitchen orders found for the selected criteria.</td>' +
                    '</tr>'
                );
                return;
            }

            if (menuChoices === "SEPARATE") {
                $.each(res, function (i, item) {
                    var qty = parseInt(item.TOTALQTY || item.ORDERCOUNT || 0, 10) || 0;
                    var dietText = (item.DIETNAME || "").trim() || "-";
                    var patientMrn = FormatPatientMrn(item);
                    var roomBed = FormatRoomBedCell(item);
                    var timeVal = (item.TIMEFRAME || "").trim() || "-";
                    var allergyVal = FormatAllergyCell(item);
                    var remarksVal = (item.REMARKS || "").trim() || "-";
                    var allergyHtml = allergyVal === "-" ? "-" : '<span class="ksr-allergy-text">' + escapeHtml(allergyVal) + '</span>';

                    $tbody.append(
                        '<tr class="ksr-group-row">' +
                        '<td>' + escapeHtml(item.ITEMNAME || "") + '</td>' +
                        '<td>' + escapeHtml(dietText) + '</td>' +
                        '<td>' + escapeHtml(patientMrn) + '</td>' +
                        '<td>' + escapeHtml(roomBed) + '</td>' +
                        '<td>' + escapeHtml(timeVal) + '</td>' +
                        '<td>' + allergyHtml + '</td>' +
                        '<td>' + escapeHtml(remarksVal) + '</td>' +
                        '<td class="ksr-qty-cell">' + qty + '</td>' +
                        '</tr>'
                    );
                });
                return;
            }

            var grouped = {};
            var groupOrder = [];

            $.each(res, function (i, item) {
                var menuName = (item.ITEMNAME || "").trim() || "Unspecified Menu";
                if (!grouped[menuName]) {
                    grouped[menuName] = {
                        totalOrder: 0,
                        rows: []
                    };
                    groupOrder.push(menuName);
                }

                var qty = parseInt(item.TOTALQTY || item.ORDERCOUNT || 0, 10) || 0;
                grouped[menuName].totalOrder += qty;

                grouped[menuName].rows.push({
                    dietLabel: (item.DIETNAME || "").trim() || "-",
                    patientMrn: FormatPatientMrn(item),
                    roomBed: FormatRoomBedCell(item),
                    timeframe: (item.TIMEFRAME || "").trim() || "-",
                    allergens: FormatAllergyCell(item),
                    remarks: (item.REMARKS || "").trim() || "-",
                    qty: qty
                });
            });

            $.each(groupOrder, function (gIndex, menuName) {
                var grp = grouped[menuName];

                $tbody.append(
                    '<tr class="ksr-group-row">' +
                    '<td>' + escapeHtml(menuName) + '</td>' +
                    '<td></td>' +
                    '<td></td>' +
                    '<td></td>' +
                    '<td></td>' +
                    '<td></td>' +
                    '<td></td>' +
                    '<td class="ksr-qty-cell">' + grp.totalOrder + '</td>' +
                    '</tr>'
                );

                if (hideDietBreakdown !== "YES") {
                    $.each(grp.rows, function (rIndex, sub) {
                        var allergyHtml = sub.allergens === "-" ? "-" : '<span class="ksr-allergy-text">' + escapeHtml(sub.allergens) + '</span>';

                        $tbody.append(
                            '<tr class="ksr-sub-row">' +
                            '<td></td>' +
                            '<td>' + escapeHtml(sub.dietLabel) + '</td>' +
                            '<td>' + escapeHtml(sub.patientMrn) + '</td>' +
                            '<td>' + escapeHtml(sub.roomBed) + '</td>' +
                            '<td>' + escapeHtml(sub.timeframe) + '</td>' +
                            '<td>' + allergyHtml + '</td>' +
                            '<td>' + escapeHtml(sub.remarks) + '</td>' +
                            '<td class="ksr-qty-cell">' + sub.qty + '</td>' +
                            '</tr>'
                        );
                    });
                }
            });
        }
    });
}

$(document).on("click", "#btnPatientMealInfo", function (e) {
    e.preventDefault();
    var planDate = $("#txtPlanDate").val() || "";
    $("#lblPatientInfoModalDate").text(FormatSlashDate(planDate));

    var $tbody = $("#tblPatientMealInfoBody");
    $tbody.empty();

    if (!lastKitchenReportRows || lastKitchenReportRows.length === 0) {
        $tbody.html('<tr><td colspan="9" class="empty-table-state">No patient meal &amp; diet records found for the selected filters.</td></tr>');
    } else {
        $.each(lastKitchenReportRows, function (i, item) {
            var roomBed = FormatRoomBedCell(item);
            var patientName = (item.PATIENTNAME || "").trim() || "-";
            var mrn = (item.MRN || "").trim() || "-";
            var diet = (item.DIETNAME || "").trim() || "-";
            var allergy = FormatAllergyCell(item);
            var allergyHtml = allergy === "-" ? "-" : '<span class="ksr-allergy-text">' + escapeHtml(allergy) + '</span>';
            var session = (item.MEALTYPE || "").trim() || "-";
            var menu = (item.ITEMNAME || "").trim() || "-";
            var qty = parseInt(item.TOTALQTY || item.ORDERCOUNT || 0, 10) || 0;
            var remarks = (item.REMARKS || "").trim() || "-";

            $tbody.append(
                '<tr class="ksr-sub-row">' +
                '<td><strong>' + escapeHtml(roomBed) + '</strong></td>' +
                '<td>' + escapeHtml(patientName) + '</td>' +
                '<td>' + escapeHtml(mrn) + '</td>' +
                '<td>' + escapeHtml(diet) + '</td>' +
                '<td>' + allergyHtml + '</td>' +
                '<td>' + escapeHtml(session) + '</td>' +
                '<td>' + escapeHtml(menu) + '</td>' +
                '<td class="ksr-qty-cell">' + qty + '</td>' +
                '<td>' + escapeHtml(remarks) + '</td>' +
                '</tr>'
            );
        });
    }

    $("#patientMealInfoModal").addClass("show");
});

$(document).on("click", "#closePatientMealInfoModal, #btnClosePatientMealInfoBottom", function () {
    $("#patientMealInfoModal").removeClass("show");
});

$(document).on("click", "#patientMealInfoModal", function (e) {
    if (e.target === this) {
        $("#patientMealInfoModal").removeClass("show");
    }
});

$(document).on("click", "#btnExportCSV", function (e) {
    e.preventDefault();
    ExportKitchenSummary();
});

function ExportKitchenSummary() {
    var selectedDate = $("#txtPlanDate").val() || "report";

    var workbook = new ExcelJS.Workbook();
    var worksheet = workbook.addWorksheet('Kitchen Report');

    worksheet.columns = [
        { header: 'Menu Name', key: 'menu', width: 28 },
        { header: 'Diet Type', key: 'diet', width: 20 },
        { header: 'Patient / MRN', key: 'patient', width: 26 },
        { header: 'Room / Bed', key: 'room', width: 15 },
        { header: 'Time', key: 'time', width: 10 },
        { header: 'Allergy', key: 'allergy', width: 18 },
        { header: 'Remarks', key: 'remarks', width: 28 },
        { header: 'Total Order', key: 'orders', width: 14 }
    ];

    var headerRow = worksheet.getRow(1);
    headerRow.eachCell(function (cell) {
        cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF0D8A72' }
        };
        cell.font = {
            color: { argb: 'FFFFFFFF' },
            bold: true,
            size: 11
        };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
    });

    $("#tblKitchenSummaryBody tr").each(function () {
        if ($(this).find(".empty-table-state").length > 0) return;

        var isGroup = $(this).hasClass("ksr-group-row");
        var cells = $(this).find("td");

        var addedRow = worksheet.addRow({
            menu: $.trim($(cells[0]).text()),
            diet: $.trim($(cells[1]).text()),
            patient: $.trim($(cells[2]).text()),
            room: $.trim($(cells[3]).text()),
            time: $.trim($(cells[4]).text()),
            allergy: $.trim($(cells[5]).text()),
            remarks: $.trim($(cells[6]).text()),
            orders: $.trim($(cells[7]).text())
        });

        if (isGroup) {
            addedRow.font = { bold: true, size: 11 };
        }
    });

    worksheet.eachRow(function (row, rowNumber) {
        if (rowNumber > 1) {
            row.eachCell(function (cell, colNumber) {
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FFCCCCCC' } },
                    left: { style: 'thin', color: { argb: 'FFCCCCCC' } },
                    bottom: { style: 'thin', color: { argb: 'FFCCCCCC' } },
                    right: { style: 'thin', color: { argb: 'FFCCCCCC' } }
                };
                cell.alignment = {
                    vertical: 'middle',
                    horizontal: colNumber === 8 ? 'center' : 'left'
                };
            });
        }
    });

    workbook.xlsx.writeBuffer().then(function (buffer) {
        var blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        var link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "kitchen-report-" + selectedDate + ".xlsx";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });
}

function getKitchenReportRoleId() {
    return (sessionStorage.getItem('ROLE') || sessionStorage.getItem('ROLEID') || '').toString();
}

function LoadNotifications() {
    var roleId = getKitchenReportRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETNOTIFICATIONSLIST")) +
        "&MAXCOUNT=" + encodeURIComponent(Encrypt("20"));

    if (roleId) {
        url += "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function (res) {
            RenderNotifications(res || []);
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
            html += '<div class="notification-item' + (isRead ? ' read' : ' unread') + '" data-id="' + notificationId + '" style="display:flex;align-items:flex-start;gap:12px;padding:12px 18px;cursor:pointer;transition:all 0.2s;border-bottom:1px solid #f8fafc;position:relative;' + (!isRead ? 'background:#f0f7ff;border-left:3px solid #3b82f6;' : '') + '"><div class="notification-icon ' + iconClass + '" style="width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:' + getIconBackground(iconClass) + ';border:none;"><img src="' + icon + '" alt="' + iconClass + '" style="width:20px;height:20px;object-fit:contain;"></div><div class="notification-content" style="flex:1;min-width:0;"><div class="notification-text"><h4 style="font-size:13px;font-weight:600;color:#0f172a;margin:0 0 2px 0;">' + escapeHtml(item.NOTIFICATION_HEADER || '') + '</h4><p style="font-size:13px;color:#6b7280;margin:0;line-height:1.4;">' + escapeHtml(item.NOTIFICATION_MESSAGE || '') + '</p></div><div class="notification-time" style="font-size:11px;color:#9ca3af;margin-top:4px;">' + escapeHtml(item.TIME_AGO || '') + '</div></div>' + (!isRead ? '<span class="unread-dot" style="width:8px;height:8px;background:#3b82f6;border-radius:50%;flex-shrink:0;margin-top:4px;"></span>' : '') + '</div>';
        });
    } else {
        html = '<div class="notification-item" style="text-align:center;color:#888;padding:20px;">No new notifications</div>';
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
    var $this = $(this);
    $this.removeClass('unread');
    $this.find('.unread-dot').remove();
    $this.css({
        'transition': 'opacity 0.5s ease, transform 0.3s ease',
        'opacity': '0',
        'transform': 'translateX(20px)'
    });
    MarkNotificationAsRead(id);
    setTimeout(function () {
        $this.remove();
        var currentCount = parseInt($('#notificationCount').text()) || 0;
        var newCount = Math.max(0, currentCount - 1);
        $('#notificationCount').text(newCount);
        if (newCount <= 0) {
            $('#notificationCount').removeClass('show');
        }
        if ($('.notification-item').length === 0) {
            $('#notificationList').html('<div class="notification-item" style="text-align:center;color:#888;padding:20px;">No new notifications</div>');
        }
    }, 600);
});

function MarkNotificationAsRead(NotificationID) {
    var roleId = getKitchenReportRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKNOTIFICATIONASREAD")) +
        "&NOTIFICATIONID=" + encodeURIComponent(Encrypt(NotificationID));

    if (roleId) {
        url += "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function () {
            var currentCount = parseInt($('#notificationCount').text()) || 0;
            var newCount = Math.max(0, currentCount - 1);
            $('#notificationCount').text(newCount);
            if (newCount <= 0) {
                $('#notificationCount').removeClass('show');
            }
        },
        error: function (xhr, status, error) {
            console.log("Error marking notification as read:", error);
        }
    });
}

function getIconBackground(type) {
    switch (type) {
        case 'info': return 'rgba(37, 99, 235, 0.08)';
        case 'success': return 'rgba(22, 163, 74, 0.08)';
        case 'warning': return 'rgba(245, 158, 11, 0.08)';
        case 'error': return 'rgba(239, 68, 68, 0.08)';
        default: return 'rgba(37, 99, 235, 0.08)';
    }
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
    var roleId = getKitchenReportRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETUNREADNOTIFICATIONCOUNTS"));

    if (roleId) {
        url += "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function (res) {
            if (res && res.length > 0) {
                var count = res[0].UNREAD_COUNT || 0;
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
        },
        error: function () { }
    });
}

function MarkAllNotificationsAsRead() {
    var roleId = getKitchenReportRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKALLNOTIFICATIONSASREAD"));

    if (roleId) {
        url += "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function () {
            $('.notification-item.unread').each(function () {
                var $this = $(this);
                $this.removeClass('unread');
                $this.find('.unread-dot').remove();
                $this.css({
                    'background': '',
                    'border-left': ''
                });
            });
            $('#notificationCount').text(0);
            $('#notificationCount').removeClass('show');
            if ($('.notification-item').length === 0) {
                $('#notificationList').html('<div class="notification-item" style="text-align:center;color:#888;padding:20px;">No new notifications</div>');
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
        $('body').append('<div class="dash-toast-notification" id="dashToastNotification"><i class="fas fa-check-circle"></i><span id="dashToastMessage"></span><button class="toast-close" onclick="HideDashToast();">&times;</button></div>');
        toast = $('#dashToastNotification');
    }
    var icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
    toast.find('i').attr('class', 'fas ' + icon);
    toast.find('#dashToastMessage').text(message);
    toast.removeClass('success error warning info');
    toast.addClass(type);
    toast.addClass('show');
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

function escapeHtml(value) {
    if (!value) return '';
    return String(value).replace(/[&<>"']/g, function (ch) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[ch];
    });
}

function escapeXml(text) {
    if (!text) return '';
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function Encrypt(Value) {
    var key = CryptoJS.enc.Utf8.parse(CryptoKey);
    var iv = CryptoJS.enc.Utf8.parse(CryptoPwd);
    var encryptedVal = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(Value), key, {
        keySize: 128 / 8,
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });
    return encryptedVal;
}

function ShowModalPopUp(ModalId) {
    $('#' + ModalId).modal('show');
}

function HideModalPopUp(ModalId) {
    $('#' + ModalId).modal('hide');
}