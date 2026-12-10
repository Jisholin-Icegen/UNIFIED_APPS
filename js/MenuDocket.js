var API_URL = '';
var CryptoKey = '';
var CryptoPwd = '';
var currentUser = {};
var autoRefreshTimer = null;
var refreshInterval = 10000;
var currentPrintOrderId = '';
var printContentCache = null;
var isPrinting = false;
var printTimeout = null;
var allLoadedDockets = [];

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

    var toast = $('#dockToastNotification');

    if (toast.length === 0) {
        $('body').append(
            '<div class="dock-toast-notification" id="dockToastNotification">' +
            '<i class="fas fa-check-circle"></i>' +
            '<span id="dockToastMessage"></span>' +
            '<button type="button" class="toast-close" onclick="HideToast();">&times;</button>' +
            '</div>'
        );
        toast = $('#dockToastNotification');
    }

    toast.removeClass('success error warning info');

    var icon = type === 'success'
        ? 'fa-check-circle'
        : type === 'error'
            ? 'fa-exclamation-circle'
            : type === 'warning'
                ? 'fa-exclamation-triangle'
                : 'fa-info-circle';

    toast.addClass(type);
    toast.find('i').attr('class', 'fas ' + icon);
    $('#dockToastMessage').text(message);
    toast.addClass('show');

    clearTimeout(toast.data('timer'));
    toast.data('timer', setTimeout(function () {
        HideToast();
    }, 3500));
}

function HideToast() {
    var toast = $('#dockToastNotification');
    if (toast.length) {
        toast.removeClass('show');
    }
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

function SetCurrentDate() {
    var now = new Date();
    $('#filterDate').val(formatDate(now));
}

function UpdateSessionHeader() {
    var selectedSession = ($('#ddlMealType').val() || '').trim();
    var headingText = selectedSession ? (selectedSession + ' Docket') : 'Meal Docket';
    $('#lblDocketSessionHeading').text(headingText);
}

function LoadDocketsSummary() {
    var OrderDate = $("#filterDate").val() || formatDate(new Date());
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETDOCKETSSUMMARY")) +
        "&ORDERDATE=" + encodeURIComponent(Encrypt(OrderDate));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var rows = extractRows(res);
            if (rows.length > 0) {
                var data = rows[0];
                $('#lblTotalDockets').text(data.TOTALDOCKETS || 0);
                $('#lblPrinted').text(data.PRINTED || 0);
                $('#lblYetToPrint').text(data.YETTOPRINT || 0);
            } else {
                $('#lblTotalDockets').text(0);
                $('#lblPrinted').text(0);
                $('#lblYetToPrint').text(0);
            }
            updateLastSyncedTime();
        },
        error: function (xhr, status, error) {
            console.log("Error loading dockets summary:", error);
            $('#lblTotalDockets').text(0);
            $('#lblPrinted').text(0);
            $('#lblYetToPrint').text(0);
        }
    });
}

function LoadMealTypes() {
    var url = API_URL + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETMEALTYPES"));
    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var rows = extractRows(res);
            var currentVal = $('#ddlMealType').val() || '';
            var html = '<option value="">All sessions</option>';
            $.each(rows, function (i, item) {
                var mealName = (item.CategoryName || item.MEALTYPE || item.SERVINGNAME || item.NAME || '').trim();
                if (mealName) {
                    html += '<option value="' + escapeHtml(mealName) + '">' + escapeHtml(mealName) + '</option>';
                }
            });
            $('#ddlMealType').html(html);
            if (currentVal) $('#ddlMealType').val(currentVal);
            UpdateSessionHeader();
        },
        error: function (xhr, status, error) {
            console.log("Error loading meal types:", error);
        }
    });
}

function LoadWards() {
    var url = API_URL + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETWARDDROPDOWNLIST"));
    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var rows = extractRows(res);
            var currentVal = $('#ddlWard').val() || '';
            var html = '<option value="">All wards</option>';
            $.each(rows, function (i, item) {
                var wardName = (item.NAME || item.WARDNAME || item.WARD || '').trim();
                if (wardName) {
                    html += '<option value="' + escapeHtml(wardName) + '">' + escapeHtml(wardName) + '</option>';
                }
            });
            $('#ddlWard').html(html);
            if (currentVal) $('#ddlWard').val(currentVal);
        },
        error: function (xhr, status, error) {
            console.log("Error loading wards:", error);
        }
    });
}

function normalizeMealKey(val) {
    return String(val || '').toLowerCase().replace(/\s+/g, '');
}

function applyClientFiltersAndRender(rows) {
    var SearchText = ($("#txtSearchDocket").val() || "").trim().toLowerCase();
    var Ward = ($("#ddlWard").val() || "").trim().toLowerCase();
    var MealType = ($("#ddlMealType").val() || "").trim();
    var normSelectedMeal = normalizeMealKey(MealType);

    UpdateSessionHeader();

    var filtered = (rows || []).filter(function (item) {
        if (Ward !== "") {
            var itemWard = String(item.WARD || "").trim().toLowerCase();
            if (itemWard !== Ward) return false;
        }

        if (normSelectedMeal !== "") {
            var itemMeal = normalizeMealKey(item.MEAL || item.MEALTYPE || "");
            if (itemMeal !== normSelectedMeal && itemMeal.indexOf(normSelectedMeal) === -1) {
                return false;
            }
        }

        if (SearchText !== "") {
            var haystack = [
                item.PATIENT,
                item.PATIENTNAME,
                item.MRNNO,
                item.MRN,
                item.PASSPORTNO,
                item.ROOM,
                item.BED,
                item.WARD,
                item.ORDERID,
                item.ITEMS,
                item.ITEMNAME
            ].map(function (v) { return String(v || "").toLowerCase(); }).join(" ");
            if (haystack.indexOf(SearchText) === -1) return false;
        }

        return true;
    });

    $('#lblTotalDockets').text(filtered.length);

    if (filtered.length === 0) {
        $("#tblDocketsBody").html(
            '<tr><td colspan="10" style="text-align:center;padding:30px 20px;background:#f9fafb;">' +
            '<div style="display:flex;flex-direction:column;align-items:center;">' +
            '<img src="../images/MenuDockets.png" style="width:60px;height:60px;margin-bottom:10px;opacity:0.45;" />' +
            '<h3 style="margin:0 0 4px 0;font-size:15px;font-weight:600;color:#6b7280;">No dockets found</h3>' +
            '<p style="margin:0;font-size:12px;color:#9ca3af;">Try widening the date range or filter.</p>' +
            '</div></td></tr>'
        );
        $('#lblPrinted').text(0);
        $('#lblYetToPrint').text(0);
        updateLastSyncedTime();
        return;
    }

    var html = "";
    var printedCount = 0;
    var pendingCount = 0;

    $.each(filtered, function (i, item) {
        var isPrinted = item.ISPRINTED == 1 || item.ISPRINTED === true;
        if (isPrinted) {
            printedCount++;
        } else {
            pendingCount++;
        }

        var wardRoomBedParts = [item.WARD, item.ROOM, item.BED]
            .map(function (v) { return v == null ? "" : String(v).trim(); })
            .filter(Boolean);
        var wardRoomBedText = wardRoomBedParts.length > 0 ? wardRoomBedParts.join(" - ") : "-";

        var rawIso = item.IS_ISOLATION !== undefined ? item.IS_ISOLATION : item.ISOLATION;
        var isoVal = "No";
        if (rawIso === 1 || rawIso === "1" || rawIso === true || String(rawIso).toLowerCase() === "yes" || String(rawIso).toLowerCase() === "true") {
            isoVal = "Yes";
        } else if (rawIso && String(rawIso).toLowerCase() !== "no" && String(rawIso) !== "0" && String(rawIso).toLowerCase() !== "false") {
            isoVal = String(rawIso);
        }

        var orderTypeVal = (item.ORDERTYPE || "patient").toString().trim() || "patient";
        var mrnText = (item.MRNNO || item.MRN || "-").toString().trim() || "-";
        var passportText = (item.PASSPORTNO || "-").toString().trim() || "-";
        var patientNameText = (item.PATIENT || item.PATIENTNAME || "-").toString().trim() || "-";
        var rawOrderId = String(item.ORDERID || "").trim();
        var safeOrderId = escapeHtml(rawOrderId);

        var dietHtml = "";
        if (item.DIET) {
            var diets = String(item.DIET).split(",");
            $.each(diets, function (idx, v) {
                if (v.trim() !== "") {
                    dietHtml += '<span class="diet-tag">' + escapeHtml(v.trim()) + '</span>';
                }
            });
        }
        if (!dietHtml) {
            dietHtml = '<span style="color:#64748b;">-</span>';
        }

        var therapeuticText = (item.THERAPEUTICDIET || item.ITEMDESCRIPTION || "-").toString().trim() || "-";
        var notesLines = [];
        if (item.DIETARYNOTES && String(item.DIETARYNOTES).trim() !== "" && String(item.DIETARYNOTES).trim().toLowerCase() !== "none") {
            notesLines.push("Diet Note: " + String(item.DIETARYNOTES).trim());
        }
        if (item.MEDICALNOTES && String(item.MEDICALNOTES).trim() !== "" && String(item.MEDICALNOTES).trim().toLowerCase() !== "none") {
            notesLines.push("Med Note: " + String(item.MEDICALNOTES).trim());
        }
        if (item.INSTRUCTIONS && String(item.INSTRUCTIONS).trim() !== "" && String(item.INSTRUCTIONS).trim().toLowerCase() !== "none") {
            notesLines.push("Remarks: " + String(item.INSTRUCTIONS).trim());
        }

        var allergyHtml = "";
        if (item.ALLERGIES && String(item.ALLERGIES).trim() !== "" && String(item.ALLERGIES).trim().toLowerCase() !== "none") {
            var allergies = String(item.ALLERGIES).split(",");
            $.each(allergies, function (idx, v) {
                if (v.trim() !== "") {
                    allergyHtml += '<span class="allergy-tag">' + escapeHtml(v.trim()) + '</span>';
                }
            });
        } else {
            allergyHtml = '<span style="color:#64748b;font-size:12.5px;">No</span>';
        }

        var mealOrderDateText = (item.MEALORDERDATE || "").toString().trim() || "-";
        var mealSessionText = (item.MEAL || item.MEALTYPE || "").toString().trim() || "-";

        var qty = item.QUANTITY || 1;
        var rawItemName = (item.ITEMS || item.ITEMNAME || "").toString().trim();
        var safeItemNameAttr = escapeHtml(rawItemName).replace(/'/g, "&#39;");
        var itemsHtml = rawItemName
            ? '<div style="max-width:250px;white-space:normal;font-weight:600;color:#0f172a;">' +
            (qty > 1 ? qty + 'x ' : '') + escapeHtml(rawItemName) +
            '</div>'
            : '<span style="color:#94a3b8;">-</span>';

        var orderedDtText = (item.ORDEREDDATETIME || "").toString().trim() || "-";
        var orderedByText = (item.ORDEREDBY || "System").toString().trim() || "System";
        var statusText = (item.STATUS || "Placed").toString().trim() || "Placed";
        var rowId = "printRow_" + i;

        var printHtml =
            '<div class="print-container" id="' + rowId + '" data-orderid="' + safeOrderId + '" data-itemname="' + escapeHtml(rawItemName) + '">' +
            '<div class="print-status">' +
            (isPrinted
                ? '<span class="status-printed"><img src="../images/tick-green.png" class="status-icon" alt="" />Printed</span>'
                : '<span class="status-pending"><img src="../images/clock.png" class="status-icon" alt="" />Pending</span>') +
            '</div>' +
            '<button type="button" class="print-btn" onclick="PrintSingleDocket(\'' + safeOrderId + '\', \'' + safeItemNameAttr + '\', \'' + rowId + '\')" title="Print Docket">' +
            '<img src="../images/printer.png" alt="Print" />' +
            '</button>' +
            '</div>';

        html +=
            '<tr class="docket-row">' +
            '<td>' +
            '<div style="font-weight:600;color:#0f172a;">' + escapeHtml(wardRoomBedText) + '</div>' +
            '<div style="font-size:11px;color:#64748b;margin-top:2px;">Isolation: <b style="color:#334155;">' + escapeHtml(isoVal) + '</b></div>' +
            '<div style="font-size:11px;color:#64748b;">Type: <b style="color:#334155;">' + escapeHtml(orderTypeVal) + '</b></div>' +
            '</td>' +
            '<td>' +
            '<div style="font-weight:600;color:#0f172a;">' + escapeHtml(mrnText) + '</div>' +
            '<div class="patient-order-id">Passport: <b style="color:#334155;">' + escapeHtml(passportText) + '</b></div>' +
            '</td>' +
            '<td>' +
            '<div class="patient">' + escapeHtml(patientNameText) + '</div>' +
            '<div style="font-size:11.5px;font-weight:700;color:#1d6fd8;margin-top:2px;">Order ID: #' + safeOrderId + '</div>' +
            '</td>' +
            '<td>' + dietHtml + '</td>' +
            '<td>' +
            '<div style="max-width:240px;white-space:normal;color:#334155;">' + escapeHtml(therapeuticText) + '</div>' +
            (notesLines.length
                ? '<div style="font-size:11px;color:#475569;margin-top:4px;max-width:240px;white-space:normal;">' +
                notesLines.map(function (n) { return '<div>' + escapeHtml(n) + '</div>'; }).join('') +
                '</div>'
                : '') +
            '</td>' +
            '<td>' + allergyHtml + '</td>' +
            '<td>' +
            '<div style="font-weight:600;color:#1f2937;">' + escapeHtml(mealOrderDateText) + '</div>' +
            '<div style="font-size:11px;color:#6b7280;margin-top:2px;">Serve Session</div>' +
            '<div style="font-weight:600;color:#374151;font-size:12px;">' + escapeHtml(mealSessionText) + '</div>' +
            '</td>' +
            '<td>' + itemsHtml + '</td>' +
            '<td>' +
            '<div style="font-weight:600;color:#1f2937;">' + escapeHtml(orderedDtText) + '</div>' +
            '<div style="font-size:11px;color:#6b7280;margin-top:2px;">By: ' + escapeHtml(orderedByText) + '</div>' +
            '<div style="font-size:11px;color:#475569;margin-top:2px;">Status: <b>' + escapeHtml(statusText) + '</b></div>' +
            '</td>' +
            '<td>' + printHtml + '</td>' +
            '</tr>';
    });

    $("#tblDocketsBody").html(html);
    $('#lblPrinted').text(printedCount);
    $('#lblYetToPrint').text(pendingCount);
    updateLastSyncedTime();
}

function LoadDocketsList() {
    var OrderDate = $("#filterDate").val() || formatDate(new Date());
    var SearchText = ($("#txtSearchDocket").val() || "").trim();
    var Ward = $("#ddlWard").val() || "";
    var MealType = $("#ddlMealType").val() || "";

    UpdateSessionHeader();

    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETDOCKETSLIST")) +
        "&ORDERDATE=" + encodeURIComponent(Encrypt(OrderDate)) +
        "&SEARCHTEXT=" + encodeURIComponent(Encrypt(SearchText)) +
        "&WARD=" + encodeURIComponent(Encrypt(Ward)) +
        "&MEALTYPE=" + encodeURIComponent(Encrypt(MealType));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            allLoadedDockets = extractRows(res);
            applyClientFiltersAndRender(allLoadedDockets);
        },
        error: function (xhr, status, error) {
            console.log("Error loading dockets list:", error);
            $("#tblDocketsBody").html(
                '<tr><td colspan="10" style="text-align:center;padding:30px;color:#888;">Error loading dockets</td></tr>'
            );
        }
    });
}

function UpdateSingleRowPrintedUI(rowId, orderId, itemName) {
    var $container = rowId ? $('#' + rowId) : $();
    if (!$container.length && orderId) {
        $container = $('.print-container[data-orderid="' + orderId + '"]').first();
    }
    if (!$container.length) return;

    var safeOrderId = escapeHtml(String(orderId || "").trim());
    var safeItemName = escapeHtml(String(itemName || "").trim()).replace(/'/g, "&#39;");
    var targetRowId = escapeHtml(rowId || $container.attr('id') || '');

    $container.html(
        '<div class="print-status">' +
        '<span class="status-printed"><img src="../images/tick-green.png" class="status-icon" alt="" />Printed</span>' +
        '</div>' +
        '<button type="button" class="print-btn" onclick="PrintSingleDocket(\'' + safeOrderId + '\', \'' + safeItemName + '\', \'' + targetRowId + '\')" title="Print Docket">' +
        '<img src="../images/printer.png" alt="Print" />' +
        '</button>'
    );

    // Update cached item row so filters keep its printed state
    for (var i = 0; i < allLoadedDockets.length; i++) {
        var row = allLoadedDockets[i];
        if (String(row.ORDERID || '').trim() === String(orderId || '').trim() &&
            (!itemName || String(row.ITEMS || row.ITEMNAME || '').trim().toLowerCase() === String(itemName).trim().toLowerCase())) {
            row.ISPRINTED = 1;
            break;
        }
    }
}

function PrintNextUnprinted(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    var btn = $('#btnPrintNext');
    if (btn.prop('disabled')) return;

    btn.prop('disabled', true);
    btn.html('<span class="spinner-border" role="status" aria-hidden="true" style="width:14px;height:14px;margin-right:4px;"></span> Loading...');

    var updatedBy = $('#hfUserName').val() || sessionStorage.getItem('NAME') || 'System';

    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("PRINTNEXTUNPRINTED")) +
        "&ORDERDATE=" + encodeURIComponent(Encrypt($("#filterDate").val() || formatDate(new Date()))) +
        "&UPDATEDBY=" + encodeURIComponent(Encrypt(updatedBy));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            btn.prop('disabled', false);
            btn.html('<img src="../images/printers.png" alt="Print" style="width:16px;height:16px;object-fit:contain;filter:brightness(0) invert(1);" /> Print Next Unprinted');

            var rows = extractRows(res);
            if (rows.length > 0 && rows[0].RESULT === 'Success') {
                var orderId = String(rows[0].ORDERID || '').trim();
                LoadDocketsSummary();
                LoadDocketsList();
                FetchAndShowNextDocket(orderId);
            } else if (rows.length > 0 && rows[0].MESSAGE) {
                ShowToast(rows[0].MESSAGE, 'warning');
            } else {
                ShowToast('No unprinted dockets available', 'warning');
            }
        },
        error: function (xhr, status, error) {
            btn.prop('disabled', false);
            btn.html('<img src="../images/printers.png" alt="Print" style="width:16px;height:16px;object-fit:contain;filter:brightness(0) invert(1);" /> Print Next Unprinted');
            console.log("Error printing next unprinted:", error);
            ShowToast('Error printing docket', 'error');
        }
    });
}

function FetchAndShowNextDocket(orderId) {
    var cleanOrderId = String(orderId || '').trim();
    if (!cleanOrderId) {
        ShowToast('No order ID', 'error');
        return;
    }

    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETDOCKETDETAIL")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(cleanOrderId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            var items = extractRows(res);
            if (items.length > 0 && items[0].RESULT !== 'Error') {
                RenderAndPrintKitchenDocket(items);
            } else {
                ShowToast('No docket details found', 'error');
            }
        },
        error: function (xhr, status, error) {
            console.log("Error loading next docket:", error);
            ShowToast('Error loading docket details', 'error');
        }
    });
}

function RenderAndPrintKitchenDocket(items) {
    if (!items || items.length === 0) return;

    function h(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatDateShort(rawDate) {
        if (!rawDate) return "-";
        var d;
        if (typeof rawDate === "string" && rawDate.indexOf("Date") !== -1) {
            var ms = parseInt(rawDate.replace(/\/Date\((.*?)\)\//gi, "$1"), 10);
            d = new Date(ms);
        } else {
            d = new Date(rawDate);
        }
        if (isNaN(d.getTime())) return String(rawDate);
        var dd = String(d.getDate()).padStart(2, "0");
        var mm = String(d.getMonth() + 1).padStart(2, "0");
        var yyyy = d.getFullYear();
        return dd + "/" + mm + "/" + yyyy;
    }

    function formatOrderedByDateTime(rawDate) {
        if (!rawDate) return "";
        var d;
        if (typeof rawDate === "string" && rawDate.indexOf("Date") !== -1) {
            var ms = parseInt(rawDate.replace(/\/Date\((.*?)\)\//gi, "$1"), 10);
            d = new Date(ms);
        } else {
            d = new Date(rawDate);
        }
        if (isNaN(d.getTime())) return String(rawDate);
        var dd = String(d.getDate()).padStart(2, "0");
        var mm = String(d.getMonth() + 1).padStart(2, "0");
        var yyyy = d.getFullYear();
        var timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        return dd + "/" + mm + "/" + yyyy + ", " + timeStr;
    }

    function collectUniqueNotes(rows, fieldName) {
        var list = rows
            .map(function (x) { return x[fieldName] == null ? "" : String(x[fieldName]).trim(); })
            .filter(function (v) { return v !== "" && v.toLowerCase() !== "none" && v !== "-"; });
        return Array.from(new Set(list));
    }

    var o = items[0];

    var servingDate = formatDateShort(o.SERVINGDATE || o.ORDERDATE || o.CREATEDON);
    var patientName = o.PATIENT || o.PATIENTNAME || o.ORDERBY || "-";
    var dob = (o.DOB != null && String(o.DOB).trim() !== "") ? formatDateShort(o.DOB) : "-";
    var age = (o.AGE != null && String(o.AGE).trim() !== "") ? String(o.AGE) : "-";
    var mrn = (o.MRN != null && String(o.MRN).trim() !== "") ? String(o.MRN).trim() : "-";
    var passportNo = (o.PASSPORTNO != null && String(o.PASSPORTNO).trim() !== "") ? String(o.PASSPORTNO).trim() : "-";
    var orderType = (o.ORDERTYPE && String(o.ORDERTYPE).trim() !== "") ? String(o.ORDERTYPE).trim() : "patient";

    var rawIsolation = o.IS_ISOLATION !== undefined ? o.IS_ISOLATION : o.ISOLATION;
    var isolation = "No";
    var normIsolation = rawIsolation == null ? "" : String(rawIsolation).trim().toLowerCase();

    if (rawIsolation === 1 || rawIsolation === "1" || rawIsolation === true || normIsolation === "yes" || normIsolation === "true") {
        isolation = "Yes";
    } else if (rawIsolation === 0 || rawIsolation === "0" || rawIsolation === false || normIsolation === "" || normIsolation === "no" || normIsolation === "false") {
        isolation = "No";
    } else {
        isolation = String(rawIsolation).trim();
    }

    var orderNo = o.ORDERNO || o.ORDERID || "-";

    var wardRoomBed = [o.WARD, o.ROOMNO, o.BEDNO]
        .map(function (v) { return v == null ? "" : String(v).trim(); })
        .filter(Boolean)
        .join(" - ") || "-";

    var dietType = (o.DIETTYPE && String(o.DIETTYPE).trim() !== "") ? String(o.DIETTYPE) : "-";
    var uniqueDietaryNotes = collectUniqueNotes(items, "DIETARYNOTES");
    var dietaryNotesText = uniqueDietaryNotes.length > 0 ? uniqueDietaryNotes.join(" | ") : "-";

    var uniqueMedicalNotes = collectUniqueNotes(items, "MEDICALNOTES");
    var medicalNotesText = uniqueMedicalNotes.length > 0 ? uniqueMedicalNotes.join(" | ") : "-";

    var uniqueAllergies = collectUniqueNotes(items, "ALLERGENS");
    var allergyNotesCombined = Array.from(new Set(uniqueMedicalNotes.concat(uniqueAllergies)));
    var allergyText = allergyNotesCombined.length > 0 ? allergyNotesCombined.join(", ") : "-";

    var specialInstructionsList = collectUniqueNotes(items, "SPECIALINSTRUCTION");
    var remarksText = specialInstructionsList.length > 0 ? specialInstructionsList.join(" | ") : "-";

    var itemsHtml = items.map(function (item) {
        var isDenied = (item.ISDENIED == 1 || item.ISDENIED === true || item.STATUS === "Denied");
        var qty = item.QUANTITY || 1;
        var itemName = item.ITEMNAME || item.ITEMS || "";

        var strikeStyle = isDenied ? "text-decoration: line-through; color: #dc2626;" : "color: #111827;";
        var deniedNote = isDenied
            ? '<div style="font-size:11px;font-weight:700;color:#dc2626;margin-top:2px;">DENIED: ' + h(item.DENIEDREASON || "No reason") + '</div>'
            : "";

        return '<div style="margin-bottom:10px;text-align:center;">' +
            '<div style="font-size:15px;font-weight:800;' + strikeStyle + '">' + h(qty) + 'x ' + h(itemName) + '</div>' +
            deniedNote +
            '</div>';
    }).join("");

    var orderedByUser = o.ORDEREDBY || o.ORDERBY || sessionStorage.getItem("NAME") || "System";
    var orderedByTime = formatOrderedByDateTime(o.CREATEDON || o.ORDERDATE);
    var orderedByFull = orderedByTime ? (orderedByUser + ", " + orderedByTime) : orderedByUser;

    var html =
        '<div style="border:2.5px solid #1e293b;border-radius:15px;padding:25px;width:480px;margin:auto;font-family:\'Segoe UI\',Tahoma,sans-serif;background:#fff;color:#111827;">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px solid #f1f5f9;padding-bottom:10px;margin-bottom:15px;">' +
        '<div style="font-size:11px;font-weight:800;color:#64748b;letter-spacing:0.5px;">DIAL50 · KITCHEN ORDER DOCKET</div>' +
        '<div style="text-align:right;">' +
        '<div style="font-size:10px;font-weight:700;color:#64748b;">ORDER NO</div>' +
        '<div style="font-size:18px;font-weight:900;color:#000;">#' + h(orderNo) + '</div>' +
        '</div>' +
        '</div>' +
        '<div style="font-size:13px;line-height:1.4;">' +
        '<table style="width:100%;border-collapse:collapse;margin-bottom:10px;">' +
        '<tr><td style="padding:2px 4px;font-weight:700;width:120px;">Serving Date</td><td style="padding:2px 4px;width:10px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(servingDate) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Patient Name</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;font-weight:700;" colspan="3">' + h(patientName) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">DOB</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;">' + h(dob) + '</td><td style="padding:2px 4px;font-weight:700;text-align:right;">Age</td><td style="padding:2px 4px;">: ' + h(age) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">MRN</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;">' + h(mrn) + '</td><td style="padding:2px 4px;font-weight:700;text-align:right;">Isolation</td><td style="padding:2px 4px;">: ' + h(isolation) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Passport No</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(passportNo) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Order Type</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(orderType) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Ward - Room - Bed</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(wardRoomBed) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Diet Type</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(dietType) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Dietary Notes</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(dietaryNotesText) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Medical Notes</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(medicalNotesText) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;padding-top:8px;">Allergy</td><td style="padding:2px 4px;padding-top:8px;">:</td><td style="padding:2px 4px;padding-top:8px;" colspan="3">' + h(allergyText) + '</td></tr>' +
        '<tr><td style="padding:2px 4px;font-weight:700;">Remarks</td><td style="padding:2px 4px;">:</td><td style="padding:2px 4px;" colspan="3">' + h(remarksText) + '</td></tr>' +
        '</table>' +
        '<div style="border:2px solid #111827;text-align:center;padding:6px 10px;font-size:20px;font-weight:800;margin:12px 0;">' + h(o.MEALTYPE || "") + '</div>' +
        '<div style="margin:12px 0;">' + itemsHtml + '</div>' +
        '<div style="text-align:center;font-size:11px;font-weight:800;letter-spacing:0.5px;margin:14px 0;">************** END OF ORDER **************</div>' +
        '<table style="width:100%;border-collapse:collapse;">' +
        '<tr><td style="padding:2px 4px;font-weight:700;width:95px;vertical-align:top;">Ordered By</td><td style="padding:2px 4px;width:10px;vertical-align:top;">:</td><td style="padding:2px 4px;vertical-align:top;">' + h(orderedByFull) + '</td></tr>' +
        '</table>' +
        '</div>' +
        '</div>';

    openPrintWindow(html);
}

function openPrintWindow(content) {
    var w = 720;
    var h = 760;
    var left = Math.max(0, (window.screen.width / 2) - (w / 2));
    var top = Math.max(0, (window.screen.height / 2) - (h / 2));
    var printWindow = window.open('', '_blank',
        'width=' + w + ',height=' + h + ',top=' + top + ',left=' + left + ',scrollbars=yes,resizable=yes');

    if (!printWindow) {
        PrintWithHiddenIframe(content);
        return;
    }

    printWindow.document.open();
    printWindow.document.write(
        '<!DOCTYPE html><html><head><title>Print Docket</title>' +
        '<style>@media print { @page { margin: 10mm; } body { margin: 0; } } body { font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif; padding: 16px; }</style>' +
        '</head><body>' +
        content +
        '<script>' +
        'window.addEventListener("load", function() {' +
        '  setTimeout(function() { try { window.focus(); window.print(); } catch (e) {} }, 200);' +
        '});' +
        '<\/script>' +
        '</body></html>'
    );
    printWindow.document.close();
}

function PrintWithHiddenIframe(content) {
    $('#printFrame').remove();
    var $iframe = $('<iframe>', {
        id: 'printFrame',
        style: 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;'
    }).appendTo('body');

    var doc = $iframe[0].contentWindow.document;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><title>Print Docket</title></head><body>' + content + '</body></html>');
    doc.close();

    setTimeout(function () {
        try {
            $iframe[0].contentWindow.focus();
            $iframe[0].contentWindow.print();
        } catch (e) {
            ShowToast('Unable to open print dialog. Please check browser print settings.', 'error');
        }
    }, 250);
}

function PrintSingleDocket(OrderID, ItemName, RowId) {
    var cleanId = String(OrderID || '').trim();
    var cleanItem = String(ItemName || '').trim();
    if (!cleanId) {
        ShowToast('Invalid order ID', 'error');
        return;
    }

    var $btn = RowId
        ? $('#' + RowId + ' .print-btn')
        : $('.print-btn[onclick*="PrintSingleDocket(\'' + cleanId + '\')"]').first();

    if ($btn.prop('disabled')) return;
    $btn.prop('disabled', true);

    var updatedBy = $('#hfUserName').val() || sessionStorage.getItem('NAME') || 'System';

    var detailUrl = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETDOCKETDETAIL")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(cleanId));

    $.ajax({
        url: detailUrl,
        type: "GET",
        dataType: "json",
        success: function (res) {
            $btn.prop('disabled', false);
            var items = extractRows(res);
            if (items.length === 0 || items[0].RESULT === 'Error') {
                ShowToast((items[0] && items[0].MESSAGE) || 'No docket details found', 'error');
                return;
            }

            var filteredItems = cleanItem
                ? items.filter(function (x) {
                    return String(x.ITEMNAME || x.ITEMS || '').trim().toLowerCase() === cleanItem.toLowerCase();
                })
                : items;
            var docketItemsToPrint = filteredItems.length > 0 ? filteredItems : items;

            var printUrl = API_URL + "Service/Service.aspx?Process=" +
                encodeURIComponent(Encrypt("PRINTDOCKET")) +
                "&ORDERID=" + encodeURIComponent(Encrypt(cleanId)) +
                "&ITEMNAME=" + encodeURIComponent(Encrypt(cleanItem)) +
                "&UPDATEDBY=" + encodeURIComponent(Encrypt(updatedBy));

            $.ajax({
                url: printUrl,
                type: "GET",
                dataType: "json",
                success: function () {
                    UpdateSingleRowPrintedUI(RowId, cleanId, cleanItem);
                    LoadDocketsSummary();
                }
            });

            RenderAndPrintKitchenDocket(docketItemsToPrint);
        },
        error: function (xhr, status, error) {
            $btn.prop('disabled', false);
            console.log("Error loading docket:", error);
            ShowToast('Error loading docket details', 'error');
        }
    });
}

function ClosePrintPreview(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    $('#printPreviewOverlay').css('display', 'none');
}

function ResetPrintState() {
    isPrinting = false;
    currentPrintOrderId = '';
    printContentCache = null;

    if (printTimeout) {
        clearTimeout(printTimeout);
        printTimeout = null;
    }

    $('#btnPrintDocket').prop('disabled', false);
}

function getDockRoleId() {
    return (sessionStorage.getItem('ROLE') || sessionStorage.getItem('ROLEID') || '').toString();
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

function getIconFilter(type) {
    type = (type || '').toLowerCase();
    switch (type) {
        case "error": return "brightness(0) saturate(100%) invert(27%) sepia(98%) saturate(1234%) hue-rotate(200deg) brightness(95%) contrast(95%)";
        case "info": return "brightness(0) saturate(100%) invert(31%) sepia(98%) saturate(1234%) hue-rotate(200deg) brightness(95%) contrast(95%)";
        case "success": return "brightness(0) saturate(100%) invert(52%) sepia(58%) saturate(1529%) hue-rotate(102deg) brightness(96%) contrast(96%)";
        case "warning": return "brightness(0) saturate(100%) invert(77%) sepia(52%) saturate(1529%) hue-rotate(350deg) brightness(96%) contrast(96%)";
        default: return "brightness(0) saturate(100%) invert(42%) sepia(0%) saturate(0%) hue-rotate(0deg) brightness(95%) contrast(90%)";
    }
}

function RenderDockNotifications(notifications) {
    var html = '';
    var unreadCount = 0;

    if (notifications && notifications.length > 0) {
        $.each(notifications, function (i, item) {
            var isRead = item.IS_READ === true || item.IS_READ === 1;
            if (!isRead) unreadCount++;

            var iconClass = (item.NOTIFICATION_TYPE || 'info').toLowerCase();
            var icon = getNotificationIcon(iconClass);
            var iconFilter = getIconFilter(iconClass);
            var notificationId = item.NOTIFICATION_ID || item.ID || i;

            html += '<div class="dock-notification-item' + (isRead ? ' read' : ' unread') + '" data-id="' + notificationId + '">' +
                '<div class="dock-notification-icon" style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
                '<img src="' + icon + '" alt="' + iconClass + '" style="width:24px;height:24px;object-fit:contain;filter:' + iconFilter + ';">' +
                '</div>' +
                '<div class="dock-notification-content">' +
                '<div class="dock-notification-text">' +
                '<h4>' + escapeHtml(item.NOTIFICATION_HEADER || '') + '</h4>' +
                '<p>' + escapeHtml(item.NOTIFICATION_MESSAGE || '') + '</p>' +
                '</div>' +
                '<div class="dock-notification-time">' + escapeHtml(item.TIME_AGO || '') + '</div>' +
                '</div>' +
                (!isRead ? '<span class="dock-unread-dot"></span>' : '') +
                '</div>';
        });
    } else {
        html = '<div class="dock-notification-item" style="text-align:center;color:#888;padding:20px;">No new notifications</div>';
    }

    $('#dockNotificationList').html(html);
    updateDockNotificationBadge(unreadCount);
}

function updateDockNotificationBadge(count) {
    var badge = $('#dockNotificationCount');
    if (!badge.length) return;
    badge.removeClass('show');
    badge.text(count);
    if (count > 0) {
        badge.addClass('show');
        badge.css('display', 'block');
    } else {
        badge.removeClass('show');
        badge.css('display', 'none');
    }
}

function LoadDockNotifications() {
    var roleId = getDockRoleId();
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETNOTIFICATIONSLIST")) +
        "&MAXCOUNT=" + encodeURIComponent(Encrypt("20"));

    if (roleId) {
        url += "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            RenderDockNotifications(extractRows(res));
        },
        error: function (xhr, status, error) {
            console.log("Error loading notifications:", error);
            RenderDockNotifications([]);
        }
    });
}

function MarkDockNotificationAsRead(NotificationID) {
    var roleId = getDockRoleId();
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKNOTIFICATIONASREAD")) +
        "&NOTIFICATIONID=" + encodeURIComponent(Encrypt(NotificationID));

    if (roleId) {
        url += "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function () {
            LoadDockNotifications();
            ShowToast('Notification marked as read', 'success');
        },
        error: function (xhr, status, error) {
            console.log("Error marking notification as read:", error);
            LoadDockNotifications();
        }
    });
}

function MarkAllDockNotificationsAsRead() {
    var roleId = getDockRoleId();
    var url = API_URL + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKALLNOTIFICATIONSASREAD"));

    if (roleId) {
        url += "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    }

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function () {
            LoadDockNotifications();
            ShowToast('All notifications marked as read', 'success');
        },
        error: function (xhr, status, error) {
            console.log("Error marking all notifications as read:", error);
            ShowToast('Failed to mark all as read', 'error');
        }
    });
}

function RefreshData() {
    var icon = $('#refreshIcon');
    icon.addClass('spinning');
    $('#btnRefresh').prop('disabled', true);
    LoadDocketsSummary();
    LoadDocketsList();
    LoadDockNotifications();
    updateLastSyncedTime();
    ShowToast('Data refreshed successfully');
    setTimeout(function () {
        icon.removeClass('spinning');
        $('#btnRefresh').prop('disabled', false);
    }, 800);
}

function StartAutoRefresh() {
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
    }
    autoRefreshTimer = setInterval(function () {
        LoadDocketsSummary();
        LoadDockNotifications();
    }, refreshInterval);
}

$(document).ready(function () {
    var userName = sessionStorage.getItem('NAME') || 'System Administrator';
    var userRole = sessionStorage.getItem('ROLENAME') || 'Super Admin';
    var userDept = sessionStorage.getItem('DEPARTMENT') || '';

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

    var interval = parseInt($('#hfRefreshInterval').val(), 10);
    if (interval && interval > 0) {
        refreshInterval = interval;
    }

    SetCurrentDate();
    LoadDocketsSummary();
    LoadDocketsList();
    LoadWards();
    LoadMealTypes();
    LoadDockNotifications();
    StartAutoRefresh();

    $(document).on('change', '#ddlMealType', function () {
        applyClientFiltersAndRender(allLoadedDockets);
        LoadDocketsList();
    });

    $(document).on('keyup input', '#txtSearchDocket', function () {
        applyClientFiltersAndRender(allLoadedDockets);
    });

    $(document).on('change', '#filterDate', function () {
        LoadDocketsSummary();
        LoadDocketsList();
    });

    $(document).on('change', '#ddlWard', function () {
        applyClientFiltersAndRender(allLoadedDockets);
        LoadDocketsList();
    });

    $(document).on('click', '#btnRefresh', function (e) {
        e.preventDefault();
        RefreshData();
    });

    $(document).on('click', '#dockNotificationBell', function (e) {
        e.stopPropagation();
        e.preventDefault();

        var dropdown = $('#dockNotificationDropdown');
        if (dropdown.hasClass('show')) {
            dropdown.removeClass('show').css('display', 'none');
        } else {
            dropdown.addClass('show').css('display', 'block');
            LoadDockNotifications();
        }
    });

    $(document).on('click', function (e) {
        if (!$(e.target).closest('.dock-notification-bell').length && !$(e.target).closest('.dock-notification-dropdown').length) {
            $('#dockNotificationDropdown').removeClass('show').css('display', 'none');
        }
    });

    $(document).on('click', '#dockMarkAllRead', function (e) {
        e.preventDefault();
        e.stopPropagation();
        MarkAllDockNotificationsAsRead();
    });

    $(document).on('click', '.dock-notification-item.unread[data-id]', function () {
        var id = $(this).data('id');
        var $this = $(this);
        $this.removeClass('unread').find('.dock-unread-dot').remove();
        $this.css({
            'transition': 'opacity 0.6s ease, transform 0.4s ease',
            'opacity': '0',
            'transform': 'translateX(30px)'
        });
        MarkDockNotificationAsRead(id);
    });

    $(document).on('keydown', function (e) {
        if (e.key === 'Escape' && $('#printPreviewOverlay').is(':visible')) {
            ClosePrintPreview(e);
        }
    });
});