var APP_CONFIG = {
    servings: [], servingAlias: {}, servingInfo: {}, wards: [],
    foodMaster: [], basePatients: [], patients: [],
    defaultFoodImg: "../images/salad.png"
};
var PAGE_STATE = { orders: { currentPage: 1, pageSize: 10 } };
var MAX_ROWS_PER_PAGE = 50;
var MAX_QTY = 20;
var ORDER_MODES = {
    patient: {
        key: "patient",
        label: "Patient Order",
        shortLabel: "Patient",
        spOrderType: "patient",
        isComp: false,
        compFor: "",
        saveProcess: "SAVEORDER_MOL",
        filterHint: "Filtered by Patient Diet & Allergies",
        badgeClass: "badge-patient"
    },
    visitor: {
        key: "visitor",
        label: "Visitor Order",
        shortLabel: "Visitor",
        spOrderType: "visitor",
        isComp: false,
        compFor: "",
        saveProcess: "SAVEORDER_MOL",
        filterHint: "Full Visitor Menu (No diet restrictions)",
        badgeClass: "badge-visitor"
    },
    comp_patient: {
        key: "comp_patient",
        label: "Patient Complimentary",
        shortLabel: "Patient Complimentary",
        spOrderType: "patient",
        isComp: true,
        compFor: "Patient",
        saveProcess: "SAVE_COMPLIMENTARY_ORDER_MOL",
        filterHint: "Complimentary for Patient (Diet & Allergy safe)",
        badgeClass: "badge-comp-patient"
    },
    comp_visitor: {
        key: "comp_visitor",
        label: "Visitor Complimentary",
        shortLabel: "Visitor Complimentary",
        spOrderType: "visitor",
        isComp: true,
        compFor: "Visitor",
        saveProcess: "SAVE_COMPLIMENTARY_ORDER_MOL",
        filterHint: "Complimentary for Visitor (Full menu)",
        badgeClass: "badge-comp-visitor"
    }
};
var COMP_TAG = /^\s*\[For:\s*(Patient|Visitor|Caregiver|Patient & Caregiver)\]\s*/i;
var DEFAULT_REMARKS = ["live meal order", "complimentary / visitor meal", "complimentary / caregiver meal", "dietitian preorder"];

var ORDER_INDEX = { byPid: {}, byRoom: {} };
var PATIENT_BY_ID = {};
var FOOD_BY_NAME = {};
var FOOD_BY_ID = {};
var BAD_IMAGES = {};
var CARD_REFS = {};
var ACTIVE_MENU = { items: [], loading: false };
var menuXhr = null;
var menuToken = 0;
var ordersXhr = null;
var ordersToken = 0;
var uiBound = false;
var dialog = { onConfirm: null, busy: false };

var state = {
    activePatientId: null, activeRoom: "", activeWard: "", activeMealType: "",
    orderMode: "patient",
    items: {}, courseRemarks: {}, beverage: "", dessert: "", custom: [],
    savedSignature: "", savedRowIds: [], savedInfo: "", hasSaved: false,
    locked: false, lockedStatus: "", saving: false, confirmedOrders: []
};

function Encrypt(Value) {
    if (typeof CryptoKey === "undefined" || typeof CryptoPwd === "undefined") return Value;
    try {
        var key = CryptoJS.enc.Utf8.parse(CryptoKey);
        var iv = CryptoJS.enc.Utf8.parse(CryptoPwd);
        return CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(Value), key, {
            keySize: 128 / 8, iv: iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7
        });
    } catch (e) {
        return Value;
    }
}

function escapeHtml(v) {
    if (!v && v !== 0) return "";
    return String(v).replace(/[&<>"']/g, function (c) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c];
    });
}

function lower(v) {
    return String(v === undefined || v === null ? "" : v).trim().toLowerCase();
}

function servingKey(v) {
    return lower(v).replace(/\s+/g, "");
}

function modeConfig(mode) {
    return ORDER_MODES[mode] || ORDER_MODES.patient;
}

function svcUrl(process, params) {
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt(process));
    Object.keys(params || {}).forEach(function (k) {
        var v = params[k];
        if (v === undefined || v === null || v === "") return;
        url += "&" + k + "=" + encodeURIComponent(Encrypt(String(v)));
    });
    return url;
}

function svc(process, params) {
    return $.ajax({ url: svcUrl(process, params), type: "GET", dataType: "json", cache: false });
}

function numericPatientId(id) {
    return /^\d+$/.test(String(id)) ? String(id) : "0";
}

function describeAjaxError(xhr, status) {
    if (status === "parsererror") return "The server replied, but not with valid data (HTTP " + xhr.status + "). Please check that Service.aspx handles this request.";
    if (status === "timeout") return "The server took too long to respond.";
    if (!xhr.status) return "Cannot reach the server. Please check the network connection.";
    return "Server error (HTTP " + xhr.status + ").";
}

function selectedDate() {
    return $("#txtMealOrderDate").val() || getLocalDateIso();
}

function parseDateSafe(raw) {
    if (!raw || raw === "-") return null;
    var str = String(raw).trim();
    var m = str.match(/\/Date\((-?\d+)(?:[+-]\d+)?\)\//i);
    var dt = null;
    if (m) {
        dt = new Date(parseInt(m[1], 10));
    } else if ((m = str.match(/^(\d{4})-(\d{2})-(\d{2})/))) {
        if (+m[1] < 1900 || +m[1] > 2100) return null;
        dt = new Date(+m[1], +m[2] - 1, +m[3]);
    } else if ((m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
        dt = new Date(+m[3], +m[2] - 1, +m[1]);
    }
    return dt && !isNaN(dt.getTime()) ? dt : null;
}

var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n) {
    return String(n).padStart(2, "0");
}

function formatDobSlash(raw) {
    var dt = parseDateSafe(raw);
    return dt ? pad2(dt.getDate()) + "/" + pad2(dt.getMonth() + 1) + "/" + dt.getFullYear() : "-";
}

function formatAdmissionDate(raw) {
    var dt = parseDateSafe(raw);
    return dt ? pad2(dt.getDate()) + " " + MONTHS[dt.getMonth()] + " " + dt.getFullYear() : "-";
}

function resolveAgeDisplay(rawAge, rawDob) {
    var n = parseInt(rawAge, 10);
    if (!isNaN(n) && n > 0 && n < 130) return String(n);
    var dob = parseDateSafe(rawDob);
    if (dob) {
        var now = new Date();
        var age = now.getFullYear() - dob.getFullYear();
        var md = now.getMonth() - dob.getMonth();
        if (md < 0 || (md === 0 && now.getDate() < dob.getDate())) age--;
        if (age >= 0 && age < 130) return String(age);
    }
    return "-";
}

function getLocalDateIso(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function formatBannerDate(iso) {
    var d = parseDateSafe(iso) || new Date();
    var days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return pad2(d.getDate()) + " " + MONTHS[d.getMonth()] + " " + d.getFullYear() + ", " + days[d.getDay()];
}

function parseTimeToMinutes(t) {
    var m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!m) return -1;
    var hh = parseInt(m[1], 10);
    var mer = (m[3] || "").toUpperCase();
    if (mer === "PM" && hh < 12) hh += 12;
    if (mer === "AM" && hh === 12) hh = 0;
    return hh * 60 + parseInt(m[2], 10);
}

function ShowToast(msg, type) {
    type = type || "success";
    var t = $("#dashToastNotification");
    var icons = { success: "fa-check-circle", error: "fa-exclamation-circle", warning: "fa-exclamation-triangle", info: "fa-info-circle" };
    t.find("i").attr("class", "fas " + (icons[type] || icons.success));
    $("#dashToastMessage").text(msg);
    t.removeClass("success error warning info").addClass(type).addClass("show");
    clearTimeout(t.data("timer"));
    t.data("timer", setTimeout(HideDashToast, 3000));
}

function HideDashToast() {
    $("#dashToastNotification").removeClass("show");
}

function showDialog(opt) {
    var tone = opt.tone || "danger";
    dialog.onConfirm = opt.onConfirm || null;
    dialog.busy = false;

    $("#appDialog").removeClass("danger warning").addClass(tone);
    $("#appDialogIcon").attr("class", "fas " + (opt.icon || "fa-trash-alt"));
    $("#appDialogTitle").text(opt.title || "Please confirm");
    $("#appDialogMessage").text(opt.message || "");
    $("#appDialogDetails").html((opt.details || []).map(function (d) {
        return "<dt>" + escapeHtml(d[0]) + "</dt><dd>" + escapeHtml(d[1]) + "</dd>";
    }).join(""));
    $("#appDialogCancel").text(opt.cancelText || "Cancel").prop("disabled", false).toggle(opt.cancelText !== false);
    $("#appDialogConfirm").text(opt.confirmText || "Confirm").prop("disabled", false);
    $("#appDialogOverlay").addClass("show");

    setTimeout(function () {
        $(opt.cancelText === false ? "#appDialogConfirm" : "#appDialogCancel").trigger("focus");
    }, 60);
}

function setDialogBusy(label) {
    dialog.busy = true;
    $("#appDialogCancel").prop("disabled", true);
    $("#appDialogConfirm").prop("disabled", true).html('<i class="fas fa-spinner fa-spin"></i> ' + escapeHtml(label));
}

function closeDialog() {
    dialog.busy = false;
    dialog.onConfirm = null;
    $("#appDialogOverlay").removeClass("show");
}

function showMessage(title, message) {
    showDialog({ title: title, message: message, icon: "fa-exclamation-circle", confirmText: "OK", cancelText: false });
}

function getNotificationIcon(t) {
    var map = { error: "warning", info: "shield", success: "thumbs-up" };
    return "../images/notification/" + (map[t] || "bell-icon") + ".png";
}

function notificationParams(extra) {
    return $.extend({}, extra || {}, {
        USERID: String($("#hfUserId").val() || sessionStorage.getItem("USERID") || ""),
        ROLEID: String(sessionStorage.getItem("ROLE") || sessionStorage.getItem("ROLEID") || ""),
        DEPARTMENTID: String(sessionStorage.getItem("DEPARTMENTID") || sessionStorage.getItem("DEPARTMENT") || "")
    });
}

function setUnreadBadge(n) {
    $("#notificationCount").text(n).toggleClass("show", n > 0);
}

function loadNotifications() {
    svc("GETNOTIFICATIONSLIST", notificationParams({ MAXCOUNT: "20" })).done(function (res) {
        renderNotifications(res || []);
    });
}

function renderNotifications(list) {
    var html = "", unread = 0;
    $.each(list, function (i, item) {
        var isRead = item.IS_READ === true || item.IS_READ === 1;
        if (!isRead) unread++;
        var cls = (item.NOTIFICATION_TYPE || "info").toLowerCase();
        var id = item.NOTIFICATION_ID || item.ID || i;
        html += '<div class="notification-item ' + (isRead ? "read" : "unread") + '" data-id="' + escapeHtml(id) + '">' +
            '<div class="notification-icon"><img src="' + escapeHtml(getNotificationIcon(cls)) + '" alt=""></div>' +
            '<div class="notification-content"><div class="notification-text"><h4>' + escapeHtml(item.NOTIFICATION_HEADER || "") + "</h4><p>" +
            escapeHtml(item.NOTIFICATION_MESSAGE || "") + '</p></div><div class="notification-time">' + escapeHtml(item.TIME_AGO || "") + "</div></div>" +
            (isRead ? "" : '<span class="unread-dot"></span>') + "</div>";
    });
    $("#notificationList").html(html || '<div class="notification-loading">No new notifications</div>');
    setUnreadBadge(unread);
}

function getUnreadCount() {
    svc("GETUNREADNOTIFICATIONCOUNTS", notificationParams()).done(function (res) {
        setUnreadBadge((res && res.length) ? (res[0].UNREAD_COUNT || 0) : 0);
    });
}

function markNotificationAsRead(id) {
    var p = notificationParams();
    svc("MARKNOTIFICATIONASREAD", { NOTIFICATIONID: id, ROLEID: p.ROLEID, DEPARTMENTID: p.DEPARTMENTID })
        .done(getUnreadCount).fail(loadNotifications);
}

function markAllNotificationsAsRead() {
    svc("MARKALLNOTIFICATIONSASREAD", notificationParams()).done(function () {
        loadNotifications();
        ShowToast("All notifications marked as read");
    }).fail(function () {
        ShowToast("Failed to mark all as read", "error");
    });
}

function defaultMealByTime() {
    var list = APP_CONFIG.servings;
    var now = new Date();
    var cur = now.getHours() * 60 + now.getMinutes();
    for (var i = 0; i < list.length; i++) {
        var info = APP_CONFIG.servingInfo[list[i]] || {};
        var s = parseTimeToMinutes(info.startTime);
        var e = parseTimeToMinutes(info.endTime);
        if (s < 0 || e < 0) continue;
        if (s <= e ? (cur >= s && cur <= e) : (cur >= s || cur <= e)) return list[i];
    }
    return list[0] || "";
}

function canonMeal(raw) {
    var k = servingKey(raw);
    if (!k) return "";
    if (APP_CONFIG.servingAlias[k]) return APP_CONFIG.servingAlias[k];
    var list = APP_CONFIG.servings;
    for (var i = 0; i < list.length; i++) {
        var sk = servingKey(list[i]);
        if (sk && (k.indexOf(sk) !== -1 || sk.indexOf(k) !== -1)) return list[i];
    }
    return String(raw).trim();
}

function renderDashboardChrome() {
    var servings = APP_CONFIG.servings;
    var strip = '<div class="summary-stat">Total Patient : <strong id="lblTotalPatient">0</strong></div>';
    var head = "<th>Room - Bed</th><th>Patient Name</th><th>Age</th><th>DOB</th><th>MRN</th><th>Doctor / Admission</th>";
    servings.forEach(function (s, i) {
        strip += '<div class="summary-stat">No ' + escapeHtml(s) + ' (Patient) : <strong id="lblNoServing_' + i + '">0</strong></div>';
        head += "<th>" + escapeHtml(s) + " (Patient)</th>";
    });
    strip += '<div class="summary-stat">Visitor Orders : <strong id="lblVisitorOrders">0</strong></div>';
    strip += '<div class="summary-stat">Complimentary : <strong id="lblCompOrders">0</strong></div>';
    head += "<th>Visitor Orders</th><th>Diet Type</th><th>Therapeutic Diet</th><th>Allergy</th><th>Complimentary (Patient / Visitor)</th>";
    $("#mealSummaryStrip").html(strip);
    $(".meal-list-table thead").html("<tr>" + head + "</tr>");
    renderMealSeg();
}

function renderMealSeg() {
    $("#mealSeg").html(APP_CONFIG.servings.map(function (s) {
        return '<button type="button" class="mode-btn" data-meal="' + escapeHtml(s) + '">' + escapeHtml(s) + "</button>";
    }).join(""));
}

function loadRooms() {
    return svc("GETWARDROOMS_MOL", {}).then(function (res) {
        var wardSet = {};
        APP_CONFIG.basePatients = (res || []).map(function (r, idx) {
            var roomNo = r.ROOMNUMBER || "";
            var bed = r.BED || "";
            var ward = r.WARD || "";
            if (ward) wardSet[ward] = true;
            return {
                id: r.PATIENT_ID || r.ID || (idx + 1),
                roomNo: roomNo, bed: bed,
                roomBed: r.ROOM_NO || (bed ? roomNo + "-" + bed : roomNo) || "-",
                isolation: (r.IS_ISOLATION == 1 || r.IS_ISOLATION === true) ? "Yes" : "No",
                patientName: r.PATIENT || r.PATIENTNAME || "-",
                dob: formatDobSlash(r.DOB),
                age: resolveAgeDisplay(r.AGE, r.DOB),
                episodeNo: r.EPISODENO || "-",
                mrn: r.MRN || "-",
                admittingDoctor: r.DOCTORNAME || "-",
                admissionDate: formatAdmissionDate(r.ADMISSIONDATE),
                dietType: r.DIET_TYPE || "-",
                therapeuticDiet: r.THERAPEUTICDIET || "-",
                allergy: r.ALLERGY || "No",
                ward: ward
            };
        });
        APP_CONFIG.wards = Object.keys(wardSet).sort();
        var ddl = $("#ddlWardSelect");
        var prev = ddl.val() || "";
        ddl.html('<option value="">All Wards</option>' + APP_CONFIG.wards.map(function (w) {
            return '<option value="' + escapeHtml(w) + '">' + escapeHtml(w) + "</option>";
        }).join(""));
        if (wardSet[prev]) ddl.val(prev);
    }, function () {
        ShowToast("Failed to load patients.", "error");
        return null;
    });
}

function loadServings() {
    return svc("GETSERVINGS_MOL", {}).then(function (res) {
        APP_CONFIG.servings = [];
        APP_CONFIG.servingAlias = {};
        APP_CONFIG.servingInfo = {};
        (res || []).forEach(function (row) {
            var name = String(row.SERVINGNAME || row.ServingName || "").trim();
            var label = String(row.SERVINGLABEL || "").trim();
            var code = String(row.SERVINGCODE || row.ServingCode || "").trim();
            if (!name) return;
            if (APP_CONFIG.servings.indexOf(name) === -1) APP_CONFIG.servings.push(name);
            APP_CONFIG.servingAlias[servingKey(name)] = name;
            if (label) APP_CONFIG.servingAlias[servingKey(label)] = name;
            if (code) APP_CONFIG.servingAlias[servingKey(code)] = name;
            APP_CONFIG.servingInfo[name] = { code: code, startTime: row.STARTTIME || "", endTime: row.ENDTIME || "" };
        });
        if (APP_CONFIG.servings.indexOf(state.activeMealType) === -1) state.activeMealType = defaultMealByTime();
        renderDashboardChrome();
    }, function () {
        renderDashboardChrome();
        return null;
    });
}

function resolveFoodKind(r) {
    var haystack = lower([r.TAGS, r.FOOD_TAGS, r.CATEGORY, r.MEALTIMING].join(" "));
    if (/(beverage|drink|juice|smoothie|tea|coffee)/.test(haystack)) return "beverage";
    if (/(dessert|sweet|pastry|mousse|pudding|cake|ice\s*cream)/.test(haystack)) return "dessert";
    return "main";
}

function normalizeFoodRow(r, idx) {
    var name = String(r.ITEMNAME || r.FOODNAME || "").trim();
    if (!name) return null;
    var id = String(r.MENUITEMID || r.ID || ("MM_" + idx));
    var mt = lower(r.MEALTIMING);
    return {
        id: id,
        name: name,
        desc: r.ITEMDESC || r.DESCRIPTION || "",
        mealtimingKey: servingKey(mt),
        kind: resolveFoodKind(r),
        tags: String(r.TAGS || "").trim(),
        codes: r.SERVINGCODE ? String(r.SERVINGCODE).split(",").map(function (c) { return c.trim(); }).filter(Boolean) : [],
        allergens: lower(r.ALLERGENS),
        allowedDiets: r.ALLOWEDDIETTYPE ? String(r.ALLOWEDDIETTYPE).split(",").map(function (d) { return lower(d); }).filter(Boolean) : [],
        isDefaultOrder: r.ISDEFAULTORDER == 1 || r.ISDEFAULTORDER === true,
        avgRating: parseFloat(r.AVGRATING) || 0,
        totalRatings: parseInt(r.TOTALRATINGS, 10) || 0,
        calories: r.CALORIES || "",
        dietaryType: r.DIETARY_TYPE || "",
        imagePath: String(r.IMAGEPATH || r.IMAGEURL || "").trim() || APP_CONFIG.defaultFoodImg
    };
}

function loadFoodMaster() {
    return svc("GETMENUMASTERITEMS_MOL", {}).then(function (res) {
        var list = [];
        FOOD_BY_NAME = {};
        FOOD_BY_ID = {};
        (res || []).forEach(function (r, idx) {
            var parsed = normalizeFoodRow(r, idx);
            if (!parsed) return;
            var f = FOOD_BY_ID[parsed.id];
            if (!f) {
                f = FOOD_BY_ID[parsed.id] = parsed;
                list.push(f);
                if (!FOOD_BY_NAME[lower(parsed.name)]) FOOD_BY_NAME[lower(parsed.name)] = f;
            }
            parsed.codes.forEach(function (code) {
                if (f.codes.indexOf(code) === -1) f.codes.push(code);
            });
        });
        APP_CONFIG.foodMaster = list;
    }, function () {
        ShowToast("Failed to load menu items.", "error");
        return null;
    });
}

function resolveOrderModeFromRow(r) {
    var rawType = lower(r.ORDERTYPE);
    var remark = String(r.SPECIALINSTRUCTION || "");
    var m = remark.match(COMP_TAG);
    var who = m ? lower(m[1]) : "";
    if (rawType === "complimentary") {
        return who === "visitor" ? "comp_visitor" : "comp_patient";
    }
    if (rawType === "visitor" || who === "visitor") {
        return "visitor";
    }
    return "patient";
}

function processOrders(res) {
    var grouped = {};
    var list = [];
    res.forEach(function (r, idx) {
        var mode = resolveOrderModeFromRow(r);
        var key = String(r.ORDERID || ("ROW_" + idx)) + "_" + mode;
        var g = grouped[key];
        if (!g) {
            g = grouped[key] = {
                orderId: String(r.ORDERID || ("ROW_" + idx)),
                patientId: r.PATIENTID || null,
                room: r.ROOM_NO || "",
                ward: r.WARD || "",
                patientName: r.PATIENTNAME || r.ORDERBY || "",
                dob: formatDobSlash(r.DOB),
                age: resolveAgeDisplay(r.AGE, r.DOB),
                episodeNo: r.EPISODENO || "-",
                mrn: r.MRN || "-",
                admissionDate: formatAdmissionDate(r.ADMISSIONDATE),
                isolation: (r.IS_ISOLATION == 1 || r.IS_ISOLATION === true) ? "Yes" : "No",
                serving: canonMeal(r.SERVING),
                orderMode: mode,
                dietType: r.DIETTYPE || "-",
                therapeuticDiet: r.DIETARYNOTES || "-",
                allergens: r.ALLERGENS || "No",
                items: []
            };
            list.push(g);
        }
        g.items.push({
            rowId: r.ID,
            orderedBy: r.ORDERBY || "",
            orderedAt: r.ORDER_TIME || "",
            itemName: r.ITEMNAME || "",
            itemDesc: r.ITEMDESC || "",
            quantity: parseInt(r.QUANTITY, 10) || 1,
            status: r.STATUS || "Placed",
            isLocked: r.ISLOCKED == 1 || r.ISLOCKED === true,
            isDenied: r.ISDENIED == 1 || r.STATUS === "Denied",
            remark: r.SPECIALINSTRUCTION || ""
        });
    });
    state.confirmedOrders = list;
}

function mergePatientsFromOrders() {
    var all = APP_CONFIG.basePatients.slice();
    var seenId = {};
    var seenRoom = {};
    all.forEach(function (p) {
        seenId[String(p.id)] = true;
        seenRoom[lower(p.roomBed)] = true;
    });
    state.confirmedOrders.forEach(function (o, idx) {
        var pid = o.patientId ? String(o.patientId) : "";
        if (pid ? seenId[pid] : seenRoom[lower(o.room)]) return;
        if (pid) seenId[pid] = true;
        seenRoom[lower(o.room)] = true;
        all.push({
            id: o.patientId || ("ORD_" + idx),
            roomNo: o.room, bed: "", roomBed: o.room || "-",
            isolation: o.isolation, patientName: o.patientName || "-",
            dob: o.dob, age: o.age, episodeNo: o.episodeNo, mrn: o.mrn,
            admittingDoctor: "-", admissionDate: o.admissionDate,
            dietType: o.dietType, therapeuticDiet: o.therapeuticDiet,
            allergy: o.allergens, ward: o.ward
        });
    });
    APP_CONFIG.patients = all;
    PATIENT_BY_ID = {};
    all.forEach(function (p) { PATIENT_BY_ID[String(p.id)] = p; });
}

function buildOrderIndex() {
    ORDER_INDEX = { byPid: {}, byRoom: {} };
    state.confirmedOrders.forEach(function (o) {
        var bucket = o.patientId ? ORDER_INDEX.byPid : ORDER_INDEX.byRoom;
        var k = o.patientId ? String(o.patientId) : lower(o.room);
        var slot = o.orderMode + "|" + servingKey(o.serving);
        if (!bucket[k]) bucket[k] = {};
        if (!bucket[k][slot]) bucket[k][slot] = [];
        bucket[k][slot].push(o);
    });
}

function getOrders(patient, meal, mode) {
    if (!patient) return [];
    var slot = mode + "|" + servingKey(meal);
    var a = ORDER_INDEX.byPid[String(patient.id)];
    var b = ORDER_INDEX.byRoom[lower(patient.roomBed)];
    return [].concat((a && a[slot]) || [], (b && b[slot]) || []);
}

function loadOrders(cb, onFail) {
    if (ordersXhr) ordersXhr.abort();
    var token = ++ordersToken;
    $(".meal-list-table-card").addClass("is-loading");
    ordersXhr = svc("GETORDERS_MOL", { ORDERDATE: selectedDate() });
    ordersXhr.done(function (res) {
        if (token !== ordersToken) return;
        processOrders(res || []);
        mergePatientsFromOrders();
        buildOrderIndex();
        renderMealOrderTable();
        if (typeof cb === "function") cb();
    }).fail(function (x, status) {
        if (status === "abort") return;
        ShowToast("Failed to load orders.", "error");
        if (typeof onFail === "function") onFail();
    }).always(function () {
        if (token === ordersToken) $(".meal-list-table-card").removeClass("is-loading");
    });
}

function collectMealLabels(orders) {
    var labels = [];
    (orders || []).forEach(function (o) {
        o.items.forEach(function (it) {
            if (!it.isDenied && it.itemName) labels.push(it.itemName + (it.quantity > 1 ? " x" + it.quantity : ""));
        });
    });
    return labels;
}

function openAttrs(p, meal, mode) {
    return ' data-open="1" data-pid="' + escapeHtml(p.id) + '" data-room="' + escapeHtml(p.roomBed) +
        '" data-meal="' + escapeHtml(meal) + '" data-mode="' + escapeHtml(mode) + '"';
}

function mealCell(p, meal) {
    var labels = collectMealLabels(getOrders(p, meal, "patient"));
    if (!labels.length) {
        return '<div class="meal-slot-box"' + openAttrs(p, meal, "patient") + '><span class="meal-placeholder-pill">+ ' + escapeHtml(meal) + "</span></div>";
    }
    return '<div class="meal-slot-box"' + openAttrs(p, meal, "patient") + ' title="' + escapeHtml(labels.join(", ")) + '">' +
        '<span class="meal-ordered-pill">' + escapeHtml(meal) + " &#10003;</span></div>";
}

function visitorCell(p) {
    var html = "";
    APP_CONFIG.servings.forEach(function (meal) {
        var labels = collectMealLabels(getOrders(p, meal, "visitor"));
        if (!labels.length) return;
        html += '<div class="visitor-chip"' + openAttrs(p, meal, "visitor") + ' title="Edit Visitor ' + escapeHtml(meal) + '"><strong>' +
            escapeHtml(meal) + ":</strong> " + escapeHtml(labels.join(", ")) + "</div>";
    });
    return html + '<button type="button" class="btn-visitor-meal"' + openAttrs(p, defaultMealByTime(), "visitor") + ">+ Visitor Meal</button>";
}

function compCell(p) {
    var html = "";
    APP_CONFIG.servings.forEach(function (meal) {
        var pLabels = collectMealLabels(getOrders(p, meal, "comp_patient"));
        if (pLabels.length) {
            html += '<div class="comp-chip comp-chip-patient"' + openAttrs(p, meal, "comp_patient") + ' title="Edit Patient Complimentary ' + escapeHtml(meal) + '">' +
                '<span class="comp-who-badge patient">Patient</span> <strong>' + escapeHtml(meal) + ":</strong> " + escapeHtml(pLabels.join(", ")) + "</div>";
        }
        var vLabels = collectMealLabels(getOrders(p, meal, "comp_visitor"));
        if (vLabels.length) {
            html += '<div class="comp-chip comp-chip-visitor"' + openAttrs(p, meal, "comp_visitor") + ' title="Edit Visitor Complimentary ' + escapeHtml(meal) + '">' +
                '<span class="comp-who-badge visitor">Visitor</span> <strong>' + escapeHtml(meal) + ":</strong> " + escapeHtml(vLabels.join(", ")) + "</div>";
        }
    });
    return html + '<div class="comp-btn-row">' +
        '<button type="button" class="btn-comp-patient"' + openAttrs(p, defaultMealByTime(), "comp_patient") + ">+ Patient Comp</button>" +
        '<button type="button" class="btn-comp-visitor"' + openAttrs(p, defaultMealByTime(), "comp_visitor") + ">+ Visitor Comp</button>" +
        "</div>";
}

function buildPagination(cur, total) {
    var pages = [];
    if (total <= 7) {
        for (var i = 1; i <= total; i++) pages.push(i);
        return pages;
    }
    if (cur <= 4) return [1, 2, 3, 4, 5, "...", total];
    if (cur >= total - 3) return [1, "...", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "...", cur - 1, cur, cur + 1, "...", total];
}

function renderPagination(currentPage, totalRecords, pageSize) {
    var totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
    var start = totalRecords === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    var end = Math.min(currentPage * pageSize, totalRecords);
    $("#ordersPaginationInfo").text("Showing " + start + " to " + end + " of " + totalRecords + " entries");

    function btn(label, page, disabled, active) {
        return '<button type="button" class="pagination-btn' + (active ? " active" : "") + '" data-page="' + page + '"' + (disabled ? " disabled" : "") + ">" + label + "</button>";
    }
    var html = btn("&lsaquo; Previous", currentPage - 1, currentPage === 1);
    buildPagination(currentPage, totalPages).forEach(function (p) {
        html += p === "..." ? '<span class="pagination-ellipsis">...</span>' : btn(p, p, false, p === currentPage);
    });
    $("#ordersPagination").html(html + btn("Next &rsaquo;", currentPage + 1, currentPage === totalPages));
}

function getWardPatients() {
    var ward = lower($("#ddlWardSelect").val());
    return APP_CONFIG.patients.filter(function (p) { return !ward || lower(p.ward) === ward; });
}

function renderMealOrderTable() {
    var servings = APP_CONFIG.servings;
    var wardPatients = getWardPatients();
    var q = lower($("#txtPatientSearch").val());
    var patients = wardPatients.filter(function (p) {
        return !q || lower([p.roomBed, p.patientName, p.mrn, p.episodeNo].join(" ")).indexOf(q) !== -1;
    });
    var total = patients.length;

    $("#lblTotalPatient").text(wardPatients.length);
    servings.forEach(function (s, i) {
        $("#lblNoServing_" + i).text(wardPatients.filter(function (p) {
            return !collectMealLabels(getOrders(p, s, "patient")).length;
        }).length);
    });
    $("#lblVisitorOrders").text(wardPatients.filter(function (p) {
        return servings.some(function (s) { return collectMealLabels(getOrders(p, s, "visitor")).length > 0; });
    }).length);
    $("#lblCompOrders").text(wardPatients.filter(function (p) {
        return servings.some(function (s) {
            return collectMealLabels(getOrders(p, s, "comp_patient")).length > 0 ||
                collectMealLabels(getOrders(p, s, "comp_visitor")).length > 0;
        });
    }).length);

    PAGE_STATE.orders.pageSize = total > MAX_ROWS_PER_PAGE ? MAX_ROWS_PER_PAGE : 10;
    var size = PAGE_STATE.orders.pageSize;
    PAGE_STATE.orders.currentPage = Math.min(PAGE_STATE.orders.currentPage, Math.max(1, Math.ceil(total / size)));
    var start = (PAGE_STATE.orders.currentPage - 1) * size;

    $("#emptyOrdersMessage").toggleClass("hidden", total > 0);
    $("#tblMealOrderListBody").html(patients.slice(start, start + size).map(function (p) {
        var allergic = ["", "no", "none", "-"].indexOf(lower(p.allergy)) === -1;
        return "<tr><td>" +
            '<div class="room-bed-title">' + escapeHtml(p.roomBed) + "</div>" +
            '<div class="isolation-meta">Isolation<strong>' + escapeHtml(p.isolation) + "</strong></div></td><td>" +
            '<div class="patient-name-bold">' + escapeHtml(p.patientName) + "</div></td><td>" +
            escapeHtml(p.age || "-") + '</td><td class="nowrap">' +
            escapeHtml(p.dob || "-") + "</td><td>" +
            '<div class="episode-bold">' + escapeHtml(p.mrn) + "</div></td><td>" +
            '<div class="episode-bold">' + escapeHtml(p.admittingDoctor) + "</div>" +
            '<div class="patient-sub-meta">Admission Date<br>' + escapeHtml(p.admissionDate) + "</div></td>" +
            servings.map(function (s) { return "<td>" + mealCell(p, s) + "</td>"; }).join("") +
            '<td class="visitor-td">' + visitorCell(p) + "</td>" +
            "<td>" + escapeHtml(p.dietType) + "</td><td>" + escapeHtml(p.therapeuticDiet) + "</td><td>" +
            (allergic ? '<span class="allergy-flag">' + escapeHtml(p.allergy) + "</span>" : escapeHtml(p.allergy)) +
            '</td><td class="comp-td">' + compCell(p) + "</td></tr>";
    }).join(""));

    renderPagination(PAGE_STATE.orders.currentPage, total, size);
}

function activePatient() {
    var p = PATIENT_BY_ID[String(state.activePatientId)];
    if (p) return p;
    var room = lower(state.activeRoom);
    return APP_CONFIG.patients.filter(function (x) { return lower(x.roomBed) === room || lower(x.roomNo) === room; })[0] || null;
}

function cleanRemark(r) {
    var t = String(r || "").replace(COMP_TAG, "").trim();
    var l = t.toLowerCase();
    return (DEFAULT_REMARKS.indexOf(l) !== -1 || l.indexOf("auto-generated") === 0) ? "" : t;
}

function cleanField(v) {
    return String(v || "").replace(/[\^|]/g, " ").trim();
}

function resetDraft() {
    state.items = {};
    state.courseRemarks = {};
    state.beverage = "";
    state.dessert = "";
    state.custom = [];
}

function buildDraftEntries() {
    var out = [];
    Object.keys(state.items).forEach(function (k) {
        var e = state.items[k];
        if (e && e.qty > 0) out.push({ name: e.name, qty: e.qty, remark: String(state.courseRemarks[k] || "").trim(), desc: "" });
    });
    if (state.beverage) out.push({ name: state.beverage, qty: 1, remark: "", desc: "" });
    if (state.dessert) out.push({ name: state.dessert, qty: 1, remark: "", desc: "" });
    state.custom.forEach(function (c) {
        out.push({ name: c.name, qty: c.qty || 1, remark: c.remark || "", desc: c.desc || "" });
    });
    return out;
}

function draftSignature() {
    var rows = buildDraftEntries().map(function (e) {
        return [lower(e.name), e.qty, lower(e.remark), lower(e.desc)];
    }).sort();
    return JSON.stringify([state.orderMode, rows]);
}

function findMenuItemByName(name) {
    var k = lower(name);
    for (var i = 0; i < ACTIVE_MENU.items.length; i++) {
        if (lower(ACTIVE_MENU.items[i].name) === k) return ACTIVE_MENU.items[i];
    }
    return FOOD_BY_NAME[k] || null;
}

function loadDraftFromSaved() {
    resetDraft();
    state.locked = false;
    state.lockedStatus = "";
    state.hasSaved = false;
    state.savedRowIds = [];
    state.savedInfo = "";

    var orders = getOrders(activePatient(), state.activeMealType, state.orderMode);

    orders.forEach(function (o) {
        o.items.forEach(function (it) {
            if (it.isDenied || !it.itemName) return;
            state.hasSaved = true;
            if (it.rowId) state.savedRowIds.push(it.rowId);
            if (!state.savedInfo && it.orderedBy) {
                state.savedInfo = "Ordered by " + it.orderedBy + (it.orderedAt ? " at " + it.orderedAt : "");
            }
            var st = lower(it.status);
            if ((st && st !== "placed") || it.isLocked) {
                state.locked = true;
                state.lockedStatus = it.status || "Locked";
            }
            var f = findMenuItemByName(it.itemName);
            var remark = cleanRemark(it.remark);
            if (f && f.kind === "beverage") {
                state.beverage = f.name;
            } else if (f && f.kind === "dessert") {
                state.dessert = f.name;
            } else if (f) {
                var cur = state.items[f.id];
                state.items[f.id] = { id: f.id, name: f.name, qty: Math.min(MAX_QTY, (cur ? cur.qty : 0) + it.quantity) };
                if (remark) state.courseRemarks[f.id] = remark;
            } else {
                state.custom.push({ name: it.itemName, qty: Math.min(MAX_QTY, it.quantity), remark: remark, desc: it.itemDesc || "" });
            }
        });
    });
    state.savedSignature = draftSignature();
}

function fallbackFilteredMenu(meal, spOrderType) {
    var key = servingKey(meal);
    var code = String((APP_CONFIG.servingInfo[meal] || {}).code || "");
    var patient = activePatient();
    var pa = lower(patient ? patient.allergy : "");
    var pd = lower(patient ? patient.dietType : "");

    return APP_CONFIG.foodMaster.filter(function (f) {
        var servingMatch = (!key && !code)
            ? true
            : ((code && f.codes.indexOf(code) !== -1) || (key && f.mealtimingKey === key) || f.codes.length === 0 || f.codes.indexOf("0") !== -1);
        if (!servingMatch) return false;
        if (spOrderType === "visitor") return true;

        if (pa && pa !== "no" && pa !== "none" && pa !== "-" && f.allergens) {
            var tokens = f.allergens.split(/[,;\/]+/);
            for (var i = 0; i < tokens.length; i++) {
                var t = tokens[i].trim();
                if (t && t !== "none" && t !== "no" && pa.indexOf(t) !== -1) return false;
            }
        }
        if (pd && pd !== "-" && f.allowedDiets && f.allowedDiets.length > 0) {
            if (f.allowedDiets.indexOf(pd) === -1) return false;
        }
        return true;
    });
}

function fetchMenuForModal(cb) {
    if (menuXhr) menuXhr.abort();
    var token = ++menuToken;
    var cfg = modeConfig(state.orderMode);
    var info = APP_CONFIG.servingInfo[state.activeMealType] || {};
    var servingTime = (info.startTime && info.endTime) ? (info.startTime + " - " + info.endTime) : "";

    ACTIVE_MENU.loading = true;
    $("#mainCourseGrid").html('<div class="menu-loading-box"><i class="fas fa-spinner fa-spin"></i> Loading ' + escapeHtml(cfg.shortLabel) + " menu...</div>");

    menuXhr = svc("GETMENUDETAILSFORFOODORDER", {
        ORDERTYPE: cfg.spOrderType,
        CATEGORY: state.activeMealType,
        ROOMBED: state.activeRoom,
        SERVINGTIME: servingTime
    });

    menuXhr.done(function (res) {
        if (token !== menuToken) return;
        ACTIVE_MENU.loading = false;
        var rows = Array.isArray(res) ? res : (res && res.Table ? res.Table : []);
        if (rows && rows.length) {
            ACTIVE_MENU.items = rows.map(function (r, idx) {
                return normalizeFoodRow(r, idx);
            }).filter(Boolean);
        } else {
            ACTIVE_MENU.items = fallbackFilteredMenu(state.activeMealType, cfg.spOrderType);
        }
        if (typeof cb === "function") cb();
    }).fail(function (x, status) {
        if (status === "abort" || token !== menuToken) return;
        ACTIVE_MENU.loading = false;
        ACTIVE_MENU.items = fallbackFilteredMenu(state.activeMealType, cfg.spOrderType);
        if (typeof cb === "function") cb();
    });
}

function renderModeBar() {
    var cfg = modeConfig(state.orderMode);
    $("#orderModeSeg .mode-btn").each(function () {
        $(this).toggleClass("active", $(this).attr("data-mode") === state.orderMode);
    });
    $("#mealSeg .mode-btn").each(function () {
        $(this).toggleClass("active", servingKey($(this).attr("data-meal")) === servingKey(state.activeMealType));
    });
    $("#mealModalBannerTitle").text(cfg.label + " - " + state.activeMealType + " (" + formatBannerDate(selectedDate()) + ")");
    $("#mealModalModeBadge")
        .text(cfg.label)
        .attr("class", "meal-modal-mode-badge " + cfg.badgeClass);
    $("#modeFilterHint").text(cfg.filterHint);
    $("#patientOrderedBox")
        .removeClass("mode-patient mode-visitor mode-comp_patient mode-comp_visitor")
        .addClass("mode-" + state.orderMode);
}

function renderModalAddOns() {
    function build(kind, groupName, selected) {
        var items = ACTIVE_MENU.items.filter(function (f) { return f.kind === kind; });
        if (!items.length) return '<span class="addon-empty-hint">No ' + kind + "s available</span>";
        return [{ name: "" }].concat(items).map(function (f) {
            return '<label class="addon-radio-item"><input type="radio" name="' + groupName + '" value="' + escapeHtml(f.name) + '"' +
                (selected === f.name ? " checked" : "") + "><span>" + escapeHtml(f.name || "None") + "</span></label>";
        }).join("");
    }
    $("#beverageOptionsList").html(build("beverage", "rdoBeverage", state.beverage));
    $("#dessertOptionsList").html(build("dessert", "rdoDessert", state.dessert));
}

function getMainCourses() {
    var q = lower($("#txtModalMenuSearch").val());
    var mains = ACTIVE_MENU.items.filter(function (f) { return f.kind === "main"; });
    if (!mains.length && ACTIVE_MENU.items.length) mains = ACTIVE_MENU.items;
    if (!q) return mains;
    return mains.filter(function (f) {
        return lower(f.name + " " + f.desc + " " + f.dietaryType).indexOf(q) !== -1;
    });
}

function courseActionHtml(qty) {
    if (qty <= 0) return '<button type="button" class="btn-course-order"><i class="fas fa-plus"></i> Add Item</button>';
    return '<div class="course-qty-stepper">' +
        '<button type="button" class="btn-qty-step btn-qty-minus" aria-label="Decrease quantity"><i class="fas fa-minus"></i></button>' +
        '<span class="course-qty-val">' + qty + "</span>" +
        '<button type="button" class="btn-qty-step btn-qty-plus" aria-label="Increase quantity"><i class="fas fa-plus"></i></button></div>';
}

function renderModalMainCourses() {
    var grid = $("#mainCourseGrid");
    var courses = getMainCourses();
    $("#mainCourseCount").text(courses.length + " item" + (courses.length === 1 ? "" : "s"));

    if (!courses.length) {
        grid.html('<div class="menu-empty-box">No menu items match this filter.</div>');
        CARD_REFS = {};
        return;
    }

    grid.html(courses.map(function (item) {
        var qty = state.items[item.id] ? state.items[item.id].qty : 0;
        var img = BAD_IMAGES[item.imagePath] ? APP_CONFIG.defaultFoodImg : item.imagePath;
        return '<div class="course-meal-card' + (qty > 0 ? " selected-course" : "") + '" data-id="' + escapeHtml(item.id) + '">' +
            '<div class="course-card-top"><img src="' + escapeHtml(img) + '" alt="" class="course-card-thumb" loading="lazy">' +
            '<div class="course-card-info">' +
            '<div class="course-card-title-row"><div class="course-card-title">' + escapeHtml(item.name) + "</div>" +
            (item.isDefaultOrder ? '<span class="course-default-badge">Default</span>' : "") + "</div>" +
            '<div class="course-card-desc">' + escapeHtml(item.desc) + "</div>" +
            '<div class="course-meta-tags">' +
            (item.dietaryType ? '<span class="course-meta-pill">' + escapeHtml(item.dietaryType) + "</span>" : "") +
            (item.calories ? '<span class="course-meta-pill">' + escapeHtml(item.calories) + " kcal</span>" : "") +
            (item.avgRating > 0 ? '<span class="course-meta-pill rating"><i class="fas fa-star"></i> ' + escapeHtml(item.avgRating) + "</span>" : "") +
            "</div></div></div>" +
            '<div class="course-order-btn-row">' + courseActionHtml(qty) + "</div>" +
            '<input type="text" class="course-remark-input" maxlength="200" placeholder="Special instruction / remark" value="' + escapeHtml(state.courseRemarks[item.id] || "") + '"></div>';
    }).join(""));

    CARD_REFS = {};
    grid.children(".course-meal-card").each(function () {
        CARD_REFS[this.getAttribute("data-id")] = {
            card: this,
            action: this.querySelector(".course-order-btn-row"),
            remark: this.querySelector(".course-remark-input")
        };
    });
}

function findActiveFoodById(id) {
    for (var i = 0; i < ACTIVE_MENU.items.length; i++) {
        if (ACTIVE_MENU.items[i].id === id) return ACTIVE_MENU.items[i];
    }
    return FOOD_BY_ID[id] || null;
}

function updateCard(id) {
    var ref = CARD_REFS[id];
    if (!ref) return;
    var qty = state.items[id] ? state.items[id].qty : 0;
    ref.card.classList.toggle("selected-course", qty > 0);
    ref.action.innerHTML = courseActionHtml(qty);
}

function syncAllCards() {
    Object.keys(CARD_REFS).forEach(function (id) {
        CARD_REFS[id].remark.value = state.courseRemarks[id] || "";
        updateCard(id);
    });
}

function refreshModalDraft() {
    renderModalAddOns();
    syncAllCards();
    refreshOrderedSummaryText();
}

function blockIfLocked() {
    if (!state.locked) return false;
    ShowToast("This order is already " + state.lockedStatus + " and can no longer be edited.", "warning");
    return true;
}

function updateCourseItemQty(id, delta) {
    if (blockIfLocked()) return;
    var food = findActiveFoodById(id);
    if (!food) return;
    var next = Math.min(MAX_QTY, (state.items[id] ? state.items[id].qty : 0) + delta);
    if (next <= 0) delete state.items[id];
    else state.items[id] = { id: id, name: food.name, qty: next };
    updateCard(id);
    refreshOrderedSummaryText();
}

function draftText() {
    return buildDraftEntries().map(function (e) {
        return e.name + (e.desc ? " - " + e.desc : "") + " x" + e.qty;
    }).join(", ");
}

function refreshOrderedSummaryText() {
    var cfg = modeConfig(state.orderMode);
    var entries = buildDraftEntries();
    var heading = cfg.label + " (" + state.activeMealType + ")";
    if (state.locked) heading += " - Locked: " + state.lockedStatus;
    else if (state.hasSaved) heading += " - Saved";
    $("#patientOrderedHeading").text(heading);
    $("#patientOrderedSummary").text(draftText() || "No items selected yet for this " + cfg.shortLabel.toLowerCase() + " serving.");
    $("#patientOrderedInfo").text(state.hasSaved ? state.savedInfo : "");

    $("#btnSaveSelectedOrder")
        .text(state.saving ? "Please wait..." : (state.hasSaved ? "Update " + cfg.shortLabel : "Confirm " + cfg.shortLabel))
        .prop("disabled", state.locked || state.saving || !entries.length || draftSignature() === state.savedSignature);
    $("#btnDeleteOrder").prop("disabled", state.locked || state.saving || (!state.hasSaved && !entries.length));
    $("#mealOrderModal").toggleClass("is-locked", state.locked);
}

function afterServerChange() {
    loadDraftFromSaved();
    refreshModalDraft();
}

function buildOrderTag(cfg) {
    if (cfg.isComp) return "[For: " + cfg.compFor + "] ";
    if (cfg.key === "visitor") return "[For: Visitor] ";
    return "";
}

function saveMealOrderToServer(replaceConfirmed) {
    if (state.saving || blockIfLocked()) return;
    var cfg = modeConfig(state.orderMode);
    var entries = buildDraftEntries();
    if (!entries.length || !state.activeRoom) {
        ShowToast("Select at least one meal item to save.", "error");
        return;
    }

    if (state.hasSaved && replaceConfirmed !== true) {
        showDialog({
            tone: "warning",
            icon: "fa-exchange-alt",
            title: "Update existing " + cfg.label + "?",
            message: "An existing " + cfg.label.toLowerCase() + " already exists for " + state.activeMealType + ". Only this order will be updated.",
            details: [["New items", draftText()]].concat(state.savedInfo ? [["Existing", state.savedInfo]] : []),
            confirmText: "Update Order",
            onConfirm: function () { closeDialog(); saveMealOrderToServer(true); }
        });
        return;
    }

    var tag = buildOrderTag(cfg);
    var payload = entries.map(function (e) {
        return cleanField(e.name) + "^" + e.qty + "^" + cleanField(tag + e.remark) + "^" + cleanField(e.desc);
    }).join("|");

    var params = {
        ORDERID: "0",
        PATIENTID: numericPatientId(state.activePatientId),
        ROOMNO: state.activeRoom,
        WARD: state.activeWard,
        SERVING: state.activeMealType,
        ITEMS: payload,
        ORDERDATE: selectedDate(),
        USERID: $("#hfUserId").val() || "0"
    };
    if (!cfg.isComp) {
        params.ORDERTYPE = cfg.spOrderType;
    }

    var url = svcUrl(cfg.saveProcess, params) + "&ISPREORDER=0";

    state.saving = true;
    refreshOrderedSummaryText();

    $.ajax({ url: url, type: "GET", dataType: "json", cache: false })
        .done(function (res) {
            var row = (res && res.length) ? res[0] : {};
            state.saving = false;
            if (row.RESULT === "INSERTED" || row.RESULT === "UPDATED") {
                ShowToast(cfg.label + " (" + state.activeMealType + ") " + (row.RESULT === "UPDATED" ? "updated." : "saved."));
                loadOrders(afterServerChange);
            } else if (row.RESULT === "LOCKED") {
                showMessage("Order is locked", row.Message || "This order can no longer be edited.");
                loadOrders(afterServerChange);
            } else {
                refreshOrderedSummaryText();
                showMessage("Order not saved", row.Message || row.ERROR_DETAIL || "The server did not confirm the save.");
            }
        })
        .fail(function (xhr, status) {
            state.saving = false;
            refreshOrderedSummaryText();
            showMessage("Order not saved", describeAjaxError(xhr, status));
        });
}

function submitSpecialCustomizeMeal() {
    if (state.saving || blockIfLocked()) return;
    var cfg = modeConfig(state.orderMode);
    var name = ($("#txtSpecialMenuName").val() || "").trim();
    var desc = ($("#txtSpecialMenuDesc").val() || "").trim();
    var remark = ($("#txtSpecialOrderRemark").val() || "").trim();
    if (!name) {
        ShowToast("Menu Name is required.", "error");
        return;
    }

    function apply() {
        resetDraft();
        state.custom = [{ name: name, qty: 1, remark: remark, desc: desc }];
        refreshModalDraft();
        saveMealOrderToServer(true);
        $("#txtSpecialMenuDesc, #txtSpecialOrderRemark").val("");
    }

    if (!state.hasSaved) {
        apply();
        return;
    }
    showDialog({
        tone: "warning",
        icon: "fa-exchange-alt",
        title: "Replace current " + cfg.label + "?",
        message: "The special meal will replace only the saved " + cfg.label.toLowerCase() + " for " + state.activeMealType + ".",
        confirmText: "Replace Order",
        onConfirm: function () { closeDialog(); apply(); }
    });
}

function deleteCurrentPatientOrder() {
    if (state.saving || blockIfLocked()) return;
    var cfg = modeConfig(state.orderMode);

    if (!state.hasSaved) {
        showDialog({
            title: "Clear selection?",
            message: "These items are not saved yet and will be removed from the list.",
            confirmText: "Clear",
            onConfirm: function () {
                closeDialog();
                resetDraft();
                refreshModalDraft();
            }
        });
        return;
    }

    var patient = activePatient();
    var details = [
        ["Order Type", cfg.label],
        ["Patient", patient ? patient.patientName : "-"],
        ["Room - Bed", state.activeRoom],
        ["Serving", state.activeMealType],
        ["Date", formatBannerDate(selectedDate())],
        ["Items", draftText() || "-"]
    ];

    showDialog({
        title: "Delete " + cfg.label + "?",
        message: "Only this " + cfg.label.toLowerCase() + " for " + state.activeMealType + " will be deleted.",
        details: details,
        confirmText: "Yes, Delete",
        cancelText: "Keep Order",
        onConfirm: performDelete
    });
}

function performDelete() {
    var cfg = modeConfig(state.orderMode);
    if (!state.savedRowIds.length) {
        showMessage("Delete failed", "This order has no row id. Please press Refresh and try again.");
        return;
    }
    var params = {
        ORDERID: "0",
        PATIENTID: numericPatientId(state.activePatientId),
        ROOMNO: state.activeRoom,
        WARD: state.activeWard,
        SERVING: state.activeMealType,
        ITEMS: "^CANCEL^" + state.savedRowIds.join(","),
        ORDERDATE: selectedDate(),
        USERID: $("#hfUserId").val() || "0"
    };
    if (!cfg.isComp) {
        params.ORDERTYPE = cfg.spOrderType;
    }
    var url = svcUrl(cfg.saveProcess, params) + "&ISPREORDER=0";

    state.saving = true;
    setDialogBusy("Deleting...");
    refreshOrderedSummaryText();

    function verify(reply) {
        loadOrders(function () {
            state.saving = false;
            afterServerChange();
            if (!state.hasSaved) {
                closeDialog();
                ShowToast(cfg.label + " (" + state.activeMealType + ") deleted.");
            } else if (state.locked) {
                showMessage("Order is locked", "The kitchen has already started this order (" + state.lockedStatus + ").");
            } else if (/no items specified/i.test(reply)) {
                showMessage("Database update needed", "The stored procedure is still the old one. Please run the new MenuOrderList.sql, then try again.");
            } else {
                showMessage("Delete failed", "The order is still in the database. Server reply: " + (reply.slice(0, 300) || "(empty)"));
            }
        }, function () {
            state.saving = false;
            refreshOrderedSummaryText();
            showMessage("Please check the order", "The delete was sent, but the list could not be reloaded. Press Refresh.");
        });
    }

    $.ajax({ url: url, type: "GET", dataType: "text", cache: false })
        .done(function (text) { verify(String(text || "")); })
        .fail(function (xhr, status) { verify(describeAjaxError(xhr, status)); });
}

function switchModal(mode, meal) {
    state.orderMode = ORDER_MODES[mode] ? mode : "patient";
    state.activeMealType = canonMeal(meal) || defaultMealByTime();
    $("#txtModalMenuSearch").val("");
    renderModeBar();
    fetchMenuForModal(function () {
        loadDraftFromSaved();
        renderModalAddOns();
        renderModalMainCourses();
        refreshOrderedSummaryText();
    });
    $(".meal-modal-scroll-body").scrollTop(0);
}

function openMealOrderModal(patientId, room, mealType, mode) {
    var patient = PATIENT_BY_ID[String(patientId)] ||
        APP_CONFIG.patients.filter(function (p) { return lower(p.roomBed) === lower(room); })[0] || null;
    state.activePatientId = patient ? patient.id : patientId;
    state.activeRoom = patient ? patient.roomBed : (room || "");
    state.activeWard = patient ? (patient.ward || "") : ($("#ddlWardSelect").val() || "");
    state.saving = false;

    var p = patient || {};
    $("#modalRoomBed").text(p.roomBed || room || "-");
    $("#modalPatientName").text(p.patientName || "-");
    $("#modalEpisodeNo").text(p.episodeNo || "-");
    $("#modalDietType").text(p.dietType || "-");
    $("#modalTherapeutic").text(p.therapeuticDiet || "-");
    $("#modalAge").text(p.age || "-");
    $("#modalDob").text(p.dob || "-");
    $("#modalMrn").text(p.mrn || "-");
    $("#modalAllergy").text((p.allergy && p.allergy !== "No" && p.allergy !== "None") ? "Yes : " + p.allergy : "No");

    $("#txtSpecialMenuName").val("Special Order");
    $("#txtSpecialMenuDesc, #txtSpecialOrderRemark").val("");

    renderMealSeg();
    switchModal(mode || "patient", mealType);
    $("#mealOrderModalOverlay").addClass("show");

    loadOrders(function () {
        if (!state.saving && draftSignature() === state.savedSignature) afterServerChange();
    });
}

function closeMealOrderModal() {
    $("#mealOrderModalOverlay").removeClass("show");
}

function closeTutorial() {
    var video = document.getElementById("tutorialVideo");
    $("#tutorialPopup").removeClass("show");
    if (video) video.pause();
}

function bindUi() {
    if (uiBound) return;
    uiBound = true;

    $("#tblMealOrderListBody").on("click", "[data-open]", function () {
        var $t = $(this);
        openMealOrderModal($t.attr("data-pid"), $t.attr("data-room"), $t.attr("data-meal"), $t.attr("data-mode"));
    });

    $("#orderModeSeg").on("click", ".mode-btn", function () {
        if (!state.saving) switchModal($(this).attr("data-mode"), state.activeMealType);
    });
    $("#mealSeg").on("click", ".mode-btn", function () {
        if (!state.saving) switchModal(state.orderMode, $(this).attr("data-meal"));
    });

    $("#txtModalMenuSearch").on("input", function () {
        renderModalMainCourses();
    });

    $("#mainCourseGrid")
        .on("click", ".btn-course-order, .btn-qty-plus", function () {
            updateCourseItemQty($(this).closest(".course-meal-card").attr("data-id"), 1);
        })
        .on("click", ".btn-qty-minus", function () {
            updateCourseItemQty($(this).closest(".course-meal-card").attr("data-id"), -1);
        })
        .on("input", ".course-remark-input", function () {
            var id = $(this).closest(".course-meal-card").attr("data-id");
            state.courseRemarks[id] = this.value;
            if (state.items[id]) refreshOrderedSummaryText();
        });

    $("#beverageOptionsList, #dessertOptionsList").on("change", "input", function () {
        if (blockIfLocked()) { renderModalAddOns(); return; }
        state[this.name === "rdoBeverage" ? "beverage" : "dessert"] = this.value;
        refreshOrderedSummaryText();
    });

    document.addEventListener("error", function (e) {
        var t = e.target;
        if (t && t.tagName === "IMG" && t.classList.contains("course-card-thumb")) {
            var cur = t.getAttribute("src");
            if (cur !== APP_CONFIG.defaultFoodImg) {
                BAD_IMAGES[cur] = true;
                t.src = APP_CONFIG.defaultFoodImg;
            }
        }
    }, true);

    $("#txtPatientSearch, #mealOrderModal").on("keydown", function (e) {
        if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault();
    });

    $("#appDialogConfirm").on("click", function () {
        if (dialog.busy) return;
        if (dialog.onConfirm) dialog.onConfirm();
        else closeDialog();
    });
    $("#appDialogCancel").on("click", function () {
        if (!dialog.busy) closeDialog();
    });
    $("#appDialogOverlay").on("click", function (e) {
        if (e.target === this && !dialog.busy) closeDialog();
    });
    $("#mealOrderModalOverlay").on("click", function (e) {
        if (e.target === this) closeMealOrderModal();
    });

    $("#watchTutorial").on("click", function () {
        var video = document.getElementById("tutorialVideo");
        $("#tutorialPopup").addClass("show");
        if (video) {
            video.currentTime = 0;
            var playing = video.play();
            if (playing) playing.catch(function () { });
        }
    });
    $("#closeTutorial").on("click", closeTutorial);
    $("#tutorialPopup").on("click", function (e) {
        if (e.target === this) closeTutorial();
    });

    $(document).on("keydown", function (e) {
        if (e.key !== "Escape") return;
        if ($("#tutorialPopup").hasClass("show")) closeTutorial();
        else if ($("#appDialogOverlay").hasClass("show")) { if (!dialog.busy) closeDialog(); }
        else closeMealOrderModal();
    });

    $("#txtPatientSearch").on("input", function () {
        PAGE_STATE.orders.currentPage = 1;
        renderMealOrderTable();
    });
    $("#ordersPagination").on("click", ".pagination-btn", function () {
        PAGE_STATE.orders.currentPage = parseInt($(this).attr("data-page"), 10);
        renderMealOrderTable();
    });
    $("#txtMealOrderDate").on("change", function () {
        PAGE_STATE.orders.currentPage = 1;
        loadOrders();
    });
    $("#ddlWardSelect").on("change", function () {
        PAGE_STATE.orders.currentPage = 1;
        renderMealOrderTable();
    });
    $("#btnRefresh").on("click", function () {
        var btn = $(this).prop("disabled", true);
        $.when(loadRooms(), loadServings(), loadFoodMaster()).always(function () {
            loadOrders(function () { ShowToast("Refreshed successfully!"); });
            loadNotifications();
            setTimeout(function () { btn.prop("disabled", false); }, 600);
        });
    });

    $(document).on("click", "#notificationBell", function (e) {
        e.stopPropagation();
        $("#notificationDropdown").toggleClass("show");
        if ($("#notificationDropdown").hasClass("show")) loadNotifications();
    });
    $(document).on("click", function (e) {
        if (!$(e.target).closest(".notification-wrapper").length) $("#notificationDropdown").removeClass("show");
    });
    $("#markAllRead").on("click", markAllNotificationsAsRead);
    $("#notificationList").on("click", ".notification-item.unread", function () {
        var $item = $(this);
        markNotificationAsRead($item.attr("data-id"));
        $item.removeClass("unread").addClass("read").find(".unread-dot").remove();
        setUnreadBadge(Math.max(0, (parseInt($("#notificationCount").text(), 10) || 0) - 1));
    });
}

$(function () {
    var user = typeof currentUser !== "undefined" ? currentUser : {};
    var userName = sessionStorage.getItem("NAME") || user.userName || "";
    var userRole = sessionStorage.getItem("ROLENAME") || user.userRole || "";
    var userId = parseInt(sessionStorage.getItem("USERID"), 10) || user.userId || 0;

    $("#spndepNursname, #spanUserName").text(userName);
    $("#spnUserTypeLabel").text(userRole);
    $("#hfUserName").val(userName);
    $("#hfUserRole").val(userRole);
    if (!$("#hfUserId").val()) $("#hfUserId").val(userId);
    if (!$("#txtMealOrderDate").val()) $("#txtMealOrderDate").val(getLocalDateIso());
    if (typeof InitChangePassword === "function") InitChangePassword();

    new Image().src = APP_CONFIG.defaultFoodImg;
    bindUi();

    $.when(loadRooms(), loadServings(), loadFoodMaster()).always(function () {
        loadOrders();
        loadNotifications();
    });
});