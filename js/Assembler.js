var currentAssemblerTab = "incoming";
var IncomingOrdersDocketCache = {};
var AssemblyDocketCache = {};

var ProductionPlanningPrintCache = {
    totalOrders: 0,
    totalItems: 0,
    activeOrders: 0,
    deliveredOrders: 0,
    capacity: 500,
    pctDisplay: "0",
    mealSlots: ["Breakfast", "Lunch", "Dinner"],
    meals: [],
    stations: []
};
var ASM_IMG = "../images/Assembler/";

var assemblerRefreshTimer = null;
var ASSEMBLER_REFRESH_MS = 30000;

var notificationPollTimer = null;
var NOTIFICATION_POLL_MS = 30000;


var PullThawMeal = "";       
var PullThawMealName = "";  
var PullServingLoaded = false;

function LoadPullMealDropdown() {
    if (PullServingLoaded) return;
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETSERVINGLIST"));
    $.ajax({
        url: url, type: "GET", dataType: "json", timeout: 30000,
        success: function (res) {
            console.log("GETSERVINGLIST response:", res);
            var $sel = $("#ptMealFilter");
            $sel.find("option:not(:first)").remove();
            var added = 0;
            $.each(res || [], function (i, r) {
                var code = GetVal(r, ["CODE", "CategoryCode", "CATEGORYCODE"]);
                var name = GetVal(r, ["NAME", "CategoryName", "CATEGORYNAME"]);
                if (code === null || name === null) return;
                $sel.append($("<option>").val(String(code)).text(name));
                added++;
            });
            $sel.val(PullThawMeal);
            PullServingLoaded = added > 0;
        },
        error: function (xhr, status, err) {
            console.log("Pull meal list error:", status, err, xhr.responseText);
        }
    });
}
function StartAssemblerAutoRefresh() {
    StopAssemblerAutoRefresh();
    assemblerRefreshTimer = setInterval(function () {
        if (document.hidden) return;
        RefreshCurrentAssemblerTab();
        LoadNotifications(function () {
            GetUnreadCount();
        });
    }, ASSEMBLER_REFRESH_MS);
}

function StopAssemblerAutoRefresh() {
    if (assemblerRefreshTimer) {
        clearInterval(assemblerRefreshTimer);
        assemblerRefreshTimer = null;
    }
}

function StartNotificationAutoRefresh() {
    StopNotificationAutoRefresh();
    notificationPollTimer = setInterval(function () {
        if (document.hidden) return;
        GetUnreadCount();
    }, NOTIFICATION_POLL_MS);
}

function StopNotificationAutoRefresh() {
    if (notificationPollTimer) {
        clearInterval(notificationPollTimer);
        notificationPollTimer = null;
    }
}

function RefreshCurrentAssemblerTab() {
    if (currentAssemblerTab === "incoming") {
        LoadIncomingOrders();
    }
    else if (currentAssemblerTab === "production") {
        LoadServingDropdown();
    }
    else if (currentAssemblerTab === "Pull") {
        LoadPullThaw();
    }
    else if (currentAssemblerTab === "preorder") {
        loadPreOrderSheets();
    } else if (currentAssemblerTab === "assembly") {
        LoadAssemblyPass();
    }
}

function MapIconToImage(icon) {
    var map = {
        "fa-utensils": "soup.png",
        "fa-check-circle": "check-mark.png",
        "fa-lock": "lock.png",
        "fa-truck": "truck.png",
        "fa-times-circle": "alert.png",
        "fa-bell": "bell-school.png",
        "fa-exclamation-triangle": "alert.png",
        "fa-box": "cube.png",
        "fa-box-open": "cube.png"
    };
    if (!icon) return ASM_IMG + "bell-school.png";
    if (map[icon]) return ASM_IMG + map[icon];
    return ASM_IMG + icon;
}

function GetVal(row, keys) {
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (row.hasOwnProperty(k) && row[k] !== null && row[k] !== undefined && row[k] !== "") {
            return row[k];
        }
    }
    return null;
}

function FormatRoom(value) {
    if (!value) return "-";
    var str = String(value);
    return /room/i.test(str) ? str : "Room " + str;
}

function InitAssemblerTabs() {
    $(document)
        .off("click", ".btn-assembler-refresh")
        .on("click", ".btn-assembler-refresh", function () {
            var $btn = $(this);
            var $icon = $btn.find("img");

            $icon.addClass("spinning-loop");

            var startTime = Date.now();
            var minSpinTime = 3000;

            var stopSpin = function () {
                var elapsed = Date.now() - startTime;
                var remaining = Math.max(0, minSpinTime - elapsed);
                setTimeout(function () {
                    $icon.removeClass("spinning-loop");
                    LoadNotifications(function () {
                        GetUnreadCount();
                    });
                    ShowToast("Refreshed", "success");
                }, remaining);
            };

            if (currentAssemblerTab === "incoming") {
                LoadIncomingOrders(stopSpin);
            } else if (currentAssemblerTab === "preorder") {
                loadPreOrderSheets(stopSpin);
            } else if (currentAssemblerTab === "assembly") {
                LoadAssemblyPass(stopSpin);
            }
        });

    $(".assembler-tab-item")
        .off("click")
        .on("click", function () {
            var tab = $(this).data("tab");
            SwitchAssemblerTab(tab);
        });
}


function SwitchAssemblerTab(tab) {

    currentAssemblerTab = tab;

    $("#HFActiveTab").val(tab);

    $(".assembler-tab-item").removeClass("active");

    $(".assembler-tab-item[data-tab='" + tab + "']").addClass("active");

    $(".assembler-panel").hide();

    if (tab === "incoming") {

        $("#panelIncoming").show();
        LoadIncomingOrders();

    } else if (tab === "production") {

        $("#panelProduction").show();
        LoadServingDropdown();
    } else if (tab === "preorder") {

        $("#panelPreorder").show();
        loadPreOrderSheets();

    } else if (tab === "assembly") {

        $("#panelAssembly").show();
        LoadAssemblyPass();
    }
    else if (tab === "Pull") {
        $("#panelPull").show();
        LoadPullMealDropdown();
        LoadPullThaw();
    }
}


function LoadServingDropdown() {
    $("#loader").show();
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETSERVINGDROPDOWN"));
    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 30000,
        success: function (response) {
            $("#loader").hide();
            try {
                console.log("Serving Dropdown Response:", response);
                RenderProductionPlanning(response || []);
                LoadProductionPlanningSummary();
            } catch (e) {
                console.error("Production Planning Error:", e);
                $("#productionMealGrid").html(
                    "<p>No serving data available</p>"
                );
            }
        },
        error: function (xhr, status, error) {
            $("#loader").hide();
            console.log("Serving Dropdown AJAX Error:", error);
            $("#productionMealGrid").html("<p>Unable to load serving details</p>");
        }
    });
}

function LoadProductionPlanningSummary() {
    $.ajax({
        async: true,
        url: hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETPRODUCTIONPLANNINGSUMMARY")),
        type: "GET",
        dataType: "json",
        success: function (data) {
            console.log("Production Planning Summary:", data);
            UpdateProductionPlanningCounts(data || []);
        },
        error: function (xhr, status, error) {
            console.log("Production Planning Summary Error:", error);
            UpdateProductionPlanningCounts([]);
        }
    });
}

function UpdateProductionPlanningCounts(data) {
    var rows = Array.isArray(data) ? data : [];

    var summaryRow = $.grep(rows, function (r) { return r.ROWTYPE === "SUMMARY"; })[0] || {};
    var mealRows = $.grep(rows, function (r) { return r.ROWTYPE === "MEAL"; });
    var topItemRows = $.grep(rows, function (r) { return r.ROWTYPE === "TOPITEM"; });
    var stationRows = $.grep(rows, function (r) { return r.ROWTYPE === "STATION"; });

    topItemRows.sort(function (a, b) {
        return (parseInt(b.ITEMCOUNT, 10) || 0) - (parseInt(a.ITEMCOUNT, 10) || 0);
    });
    stationRows.sort(function (a, b) {
        return (parseInt(b.ITEMCOUNT, 10) || 0) - (parseInt(a.ITEMCOUNT, 10) || 0);
    });

    var totalOrders = parseInt(summaryRow.ORDERCOUNT, 10) || 0;
    var totalItems = parseInt(summaryRow.ITEMCOUNT, 10) || 0;
    var activeOrders = parseInt(summaryRow.ACTIVEORDERS, 10) || 0;
    var deliveredOrders = parseInt(summaryRow.DELIVEREDORDERS, 10) || 0;
    var capacity = parseInt(summaryRow.DAILYCAPACITY, 10) || 500;

    var utilizedCount = activeOrders + deliveredOrders;
    var pct = capacity > 0 ? ((utilizedCount / capacity) * 100) : 0;
    var pctDisplay = pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1);

    var mealSlots = [];
    var seenSlots = {};

    $(".production-meal-card .meal-card-heading h3").each(function () {
        var title = $(this).text().trim();
        if (!title) return;
        var normKey = title.toLowerCase().replace(/\s+/g, "");
        if (!seenSlots[normKey]) {
            seenSlots[normKey] = true;
            mealSlots.push(title);
        }
    });

    $.each(mealRows, function (idx, r) {
        var rawMeal = (r.MEALTYPE || "").toString().trim();
        if (!rawMeal) return;
        var normKey = rawMeal.toLowerCase().replace(/\s+/g, "");
        if (!seenSlots[normKey]) {
            seenSlots[normKey] = true;
            mealSlots.push(rawMeal);
        }
    });

    if (mealSlots.length === 0) {
        mealSlots = ["Breakfast", "Lunch", "Dinner"];
    }

    ProductionPlanningPrintCache = {
        totalOrders: totalOrders,
        totalItems: totalItems,
        activeOrders: activeOrders,
        deliveredOrders: deliveredOrders,
        capacity: capacity,
        pctDisplay: pctDisplay,
        mealSlots: mealSlots,
        meals: mealRows,
        stations: stationRows
    };

    $("#prodForecastSub").text(
        "Forecast for today · " + totalOrders + " orders · " + totalItems + " items to prepare"
    );

    $("#prodCapacityRatio").text(utilizedCount + "/" + capacity);
    $("#prodCapacityFill").css("width", Math.min(100, pct) + "%");
    $("#prodCapacityPct").text(pctDisplay + "% utilized");
    $("#prodCapacityStatus").text(activeOrders + " active · " + deliveredOrders + " delivered");

    $(".production-meal-card").each(function () {
        var card = $(this);
        var mealName = card.find(".meal-card-heading h3").text().trim().toLowerCase().replace(/\s+/g, "");
        var orderCount = 0;
        var itemCount = 0;
        var preOrderCount = 0;
        var instantCount = 0;
        var isLocked = false;

        $.each(mealRows, function (index, row) {
            var dbMealName = (row.MEALTYPE || "").toString().trim().toLowerCase().replace(/\s+/g, "");
            if (mealName === dbMealName) {
                orderCount = parseInt(row.ORDERCOUNT, 10) || 0;
                itemCount = parseInt(row.ITEMCOUNT, 10) || 0;
                preOrderCount = parseInt(row.PREORDERCOUNT, 10) || 0;
                instantCount = parseInt(row.INSTANTCOUNT, 10) || 0;
                isLocked = (row.ISLOCKED === 1 || row.ISLOCKED === true || String(row.ISLOCKED) === "1");
                return false;
            }
        });

        card.find(".meal-stat-box").eq(0).find("strong").text(orderCount);
        card.find(".meal-stat-box").eq(1).find("strong").text(itemCount);
        card.find(".meal-order-info span").eq(0).text(preOrderCount + " pre-order");
        card.find(".meal-order-info span").eq(1).text(instantCount + " instant");

        card.find(".batch-locked-pill").remove();
        if (isLocked) {
            card.find(".meal-card-heading").append('<span class="batch-locked-pill">Batch Locked</span>');
        }

        var matchingItems = $.grep(topItemRows, function (it) {
            var dbMeal = (it.MEALTYPE || "").toString().trim().toLowerCase().replace(/\s+/g, "");
            return dbMeal === mealName;
        });

        var $topItemsBox = card.find(".meal-top-items");
        $topItemsBox.find("p, .meal-top-item-row").remove();

        if (matchingItems.length > 0) {
            $.each(matchingItems.slice(0, 5), function (k, item) {
                $topItemsBox.append(
                    '<div class="meal-top-item-row">' +
                    '  <span>' + EscapeProductionText(item.ITEMLABEL) + '</span>' +
                    '  <strong>' + (parseInt(item.ITEMCOUNT, 10) || 0) + 'x</strong>' +
                    '</div>'
                );
            });
        } else {
            $topItemsBox.append('<p>No orders yet</p>');
        }
    });

    var $stationCard = $("#stationWorkloadCard");
    var $stationGrid = $("#stationWorkloadGrid").empty();

    if (stationRows.length > 0) {
        var maxPortions = 0;
        $.each(stationRows, function (i, st) {
            var p = parseInt(st.ITEMCOUNT, 10) || 0;
            if (p > maxPortions) maxPortions = p;
        });

        $.each(stationRows, function (i, st) {
            var portions = parseInt(st.ITEMCOUNT, 10) || 0;
            var barPct = maxPortions > 0 ? Math.round((portions / maxPortions) * 100) : 0;
            var boxHtml =
                '<div class="station-workload-box">' +
                '  <div class="station-box-top">' +
                '    <strong>' + EscapeProductionText(st.STATIONNAME) + '</strong>' +
                '    <span class="station-items-pill">' + portions + ' items</span>' +
                '  </div>' +
                '  <div class="station-box-bottom">' +
                '    <span>Total portions</span>' +
                '    <div class="station-bar-wrap">' +
                '      <div class="station-bar-track"><div class="station-bar-fill" style="width:' + barPct + '%;"></div></div>' +
                '      <strong>' + portions + '</strong>' +
                '    </div>' +
                '  </div>' +
                '</div>';
            $stationGrid.append(boxHtml);
        });

        $stationCard.show();
        $("#productionEmptyState").hide();
    } else {
        $stationCard.hide();
        if (totalOrders === 0) {
            $("#productionEmptyState").show();
        } else {
            $("#productionEmptyState").hide();
        }
    }
}
function PrintProductionPlanningSheet() {
    var cache = ProductionPlanningPrintCache || {};
    var meals = cache.meals || [];
    var stations = cache.stations || [];
    var now = new Date();
    var dateStr = (now.getMonth() + 1) + "/" + now.getDate() + "/" + (now.getFullYear() % 100) + ", " +
        now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

    function findMealRow(slotKey) {
        var normTarget = (slotKey || "").toString().trim().toLowerCase().replace(/\s+/g, "");
        var found = null;
        $.each(meals, function (i, r) {
            var dbMeal = (r.MEALTYPE || "").toString().trim().toLowerCase().replace(/\s+/g, "");
            if (dbMeal === normTarget) {
                found = r;
                return false;
            }
        });
        return found;
    }

    var slotsToRender = (cache.mealSlots && cache.mealSlots.length > 0)
        ? cache.mealSlots
        : ["Breakfast", "Lunch", "Dinner"];

    var mealRowsHtml = "";
    $.each(slotsToRender, function (i, slotLabel) {
        var row = findMealRow(slotLabel) || {};
        var orders = parseInt(row.ORDERCOUNT, 10) || 0;
        var items = parseInt(row.ITEMCOUNT, 10) || 0;
        var preOrders = parseInt(row.PREORDERCOUNT, 10) || 0;
        var instantOrders = parseInt(row.INSTANTCOUNT, 10) || 0;
        var isLocked = (row.ISLOCKED === 1 || row.ISLOCKED === true || String(row.ISLOCKED) === "1");

        mealRowsHtml +=
            '<tr>' +
            '  <td class="slot-name">' + EscapeProductionText(slotLabel) + '</td>' +
            '  <td class="num-col">' + orders + '</td>' +
            '  <td class="num-col">' + items + '</td>' +
            '  <td class="num-col">' + preOrders + '</td>' +
            '  <td class="num-col">' + instantOrders + '</td>' +
            '  <td class="num-col">' + (isLocked ? "Yes" : "No") + '</td>' +
            '</tr>';
    });

    var stationBlocksHtml = "";
    $.each(stations, function (i, st) {
        var stationName = st.STATIONNAME || "Station";
        var portions = parseInt(st.ITEMCOUNT, 10) || 0;
        stationBlocksHtml +=
            '<div class="station-block">' +
            '  <div class="station-title">' + EscapeProductionText(stationName) + ' &mdash; ' + portions + ' Items</div>' +
            '  <table class="workload-table">' +
            '    <thead>' +
            '      <tr>' +
            '        <th class="item-col">Item</th>' +
            '        <th class="qty-col">Quantity</th>' +
            '      </tr>' +
            '    </thead>' +
            '    <tbody>' +
            '      <tr>' +
            '        <td class="item-col">Total portions</td>' +
            '        <td class="qty-col qty-bold">' + portions + '</td>' +
            '      </tr>' +
            '    </tbody>' +
            '  </table>' +
            '</div>';
    });

    if (!stationBlocksHtml) {
        stationBlocksHtml = '<p style="font-size:12px;color:#64748b;">No station workload items for today.</p>';
    }

    var subtitleText = "Today &middot; " + (cache.totalOrders || 0) + " orders &middot; " +
        (cache.totalItems || 0) + " items &middot; " + (cache.pctDisplay || "0") + "% capacity utilization";

    var win = window.open("", "_blank");
    win.document.write(
        '<html><head><title>Production Planning Sheet - dial50.com</title><style>' +
        'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;padding:28px 36px;color:#0f172a;margin:0;} ' +
        '.top-meta{display:flex;justify-content:space-between;font-size:11px;color:#475569;margin-bottom:24px;} ' +
        '.top-meta .center-brand{margin:0 auto;transform:translateX(-18px);} ' +
        'h1{font-size:22px;font-weight:700;margin:0 0 6px;color:#0f172a;} ' +
        '.subtitle{font-size:12px;color:#64748b;margin-bottom:24px;} ' +
        'h2{font-size:15px;font-weight:700;margin:22px 0 10px;color:#0f172a;} ' +
        '.slot-table{width:100%;border-collapse:collapse;margin-bottom:24px;} ' +
        '.slot-table th{font-size:12px;font-weight:700;color:#0f172a;padding:8px 6px;border-bottom:1.5px solid #334155;} ' +
        '.slot-table td{font-size:12px;color:#1e293b;padding:8px 6px;border-bottom:1px dashed #cbd5e1;} ' +
        '.slot-table th:first-child,.slot-table td:first-child{text-align:left;} ' +
        '.num-col{text-align:center;} ' +
        '.slot-name{font-weight:700;} ' +
        '.station-block{margin-bottom:18px;} ' +
        '.station-title{font-size:13px;font-weight:700;color:#0f172a;margin-bottom:6px;} ' +
        '.workload-table{width:100%;border-collapse:collapse;} ' +
        '.workload-table th{font-size:12px;font-weight:700;color:#0f172a;padding:6px 4px;border-bottom:1.5px solid #475569;} ' +
        '.workload-table td{font-size:12px;color:#1e293b;padding:7px 4px;border-bottom:1px dashed #cbd5e1;} ' +
        '.item-col{text-align:left;width:55%;} ' +
        '.qty-col{text-align:center;width:45%;} ' +
        '.qty-bold{font-weight:700;} ' +
        '@media print{body{padding:16px 24px;}}' +
        '</style></head><body>' +
        '<div class="top-meta"><span>' + EscapeProductionText(dateStr) + '</span><span class="center-brand">dial50.com</span><span></span></div>' +
        '<h1>Production Planning Sheet</h1>' +
        '<div class="subtitle">' + subtitleText + '</div>' +
        '<h2>Meal Slot Summary</h2>' +
        '<table class="slot-table">' +
        '  <thead>' +
        '    <tr>' +
        '      <th>Slot</th>' +
        '      <th class="num-col">Orders</th>' +
        '      <th class="num-col">Items</th>' +
        '      <th class="num-col">Pre-order</th>' +
        '      <th class="num-col">Instant</th>' +
        '      <th class="num-col">Locked</th>' +
        '    </tr>' +
        '  </thead>' +
        '  <tbody>' + mealRowsHtml + '</tbody>' +
        '</table>' +
        '<h2>Station Workload</h2>' +
        stationBlocksHtml +
        '</body></html>'
    );
    win.document.close();
    win.focus();

    var closedAlready = false;
    var closeOnce = function () {
        if (closedAlready) return;
        closedAlready = true;
        try { win.close(); } catch (e) { }
    };

    win.onafterprint = closeOnce;
    win.print();

    setTimeout(function () {
        window.addEventListener("focus", function onFocusBack() {
            window.removeEventListener("focus", onFocusBack);
            closeOnce();
        });
    }, 300);
}
function RenderProductionPlanning(response) {
    var $container = $("#productionMealGrid");
    $container.empty();
    if (!response || response.length === 0) {
        $container.html("<p>No serving details available</p>");
        return;
    }
    $.each(response, function (index, row) {
        var servingName = GetVal(row, [
            "SERVINGNAME",
            "SERVING_NAME",
            "SERVING",
            "NAME",
            "DESCRIPTION"
        ]);

        if (!servingName) return;

        var displayTitle = servingName.replace(/break\s*fast/i, "Breakfast");
        var mealClass = GetProductionMealClass(servingName);

        var html = "";
        html += '<div class="production-meal-card ' + mealClass + '">';
        html += '   <div class="meal-card-heading">';
        html += '       <img src="' + GetProductionMealIconImg(servingName) + '" style="width:18px;height:18px;object-fit:contain;" alt="" />';
        html += '       <h3>' + EscapeProductionText(displayTitle) + '</h3>';
        html += '   </div>';
        html += '   <div class="meal-stat-grid">';
        html += '       <div class="meal-stat-box">';
        html += '           <strong>0</strong>';
        html += '           <span>Orders</span>';
        html += '       </div>';
        html += '       <div class="meal-stat-box">';
        html += '           <strong>0</strong>';
        html += '           <span>Items</span>';
        html += '       </div>';
        html += '   </div>';
        html += '   <div class="meal-order-info">';
        html += '       <span>0 pre-order</span>';
        html += '       <span>0 instant</span>';
        html += '   </div>';
        html += '   <div class="meal-top-items">';
        html += '       <h4>TOP ITEMS</h4>';
        html += '       <p>No orders yet</p>';
        html += '   </div>';
        html += '</div>';

        $container.append(html);
    });
}

function GetProductionMealClass(servingName) {
    var name = servingName.toLowerCase();
    if (name.indexOf("breakfast") >= 0 || name.indexOf("break fast") >= 0) return "breakfast-card";
    if (name.indexOf("lunch") >= 0) return "lunch-card";
    if (name.indexOf("dinner") >= 0) return "dinner-card";
    return "breakfast-card";
}

function GetProductionMealIconImg(servingName) {
    var name = servingName.toLowerCase();
    if (name.indexOf("breakfast") >= 0 || name.indexOf("break fast") >= 0) return ASM_IMG + "coffee.png";
    if (name.indexOf("lunch") >= 0) return ASM_IMG + "steak.png";
    if (name.indexOf("dinner") >= 0) return ASM_IMG + "soup.png";
    return ASM_IMG + "soup.png";
}

function EscapeProductionText(value) {
    return $("<div>").text(value).html();
}
var PullThawData = [];
var PullThawMeal = "";
var PullThawGroups = {
    FRESH: { title: "Fresh / Same-Day Items", action: "Receive", cls: "pt-fresh", icon: "leaf.png" },
    DRY: { title: "Dry Storage Items", action: "Pull", cls: "pt-dry", icon: "cube.png" },
    FROZEN: { title: "Frozen Items", action: "Thaw", cls: "pt-frozen", icon: "PullAndThaw.png" }
};

function PullToday() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}

function GetPullDone() {
    try { return JSON.parse(localStorage.getItem("pullthaw_done_" + PullToday()) || "{}"); }
    catch (e) { return {}; }
}
function SetPullDone(id, val) {
    try {
        var m = GetPullDone();
        if (val) m[id] = 1; else delete m[id];
        localStorage.setItem("pullthaw_done_" + PullToday(), JSON.stringify(m));
    } catch (e) { }
}

function LoadPullThaw(onDone) {
    $("#loader").show();
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETPULLTHAW")) +
        "&MEALCODE=" + encodeURIComponent(Encrypt(PullThawMeal || ""));
    $.ajax({
        url: url, type: "GET", dataType: "json", timeout: 30000,
        success: function (res) {
            $("#loader").hide();
            PullThawData = res || [];
            RenderPullThaw();
            if (onDone) onDone();
        },
        error: function (xhr, status) {
            $("#loader").hide();
            if (status !== "timeout" && status !== "abort") console.log("Pull & Thaw error:", status);
            PullThawData = [];
            RenderPullThaw();
            if (onDone) onDone();
        }
    });
}

function BuildPullMealFilter() {
    var seen = {}, $sel = $("#ptMealFilter");
    $sel.find("option:not(:first)").remove();
    $.each(PullThawData, function (i, r) {
        var m = String(r.MEALTYPE || "").trim();
        if (m && !seen[m.toLowerCase()]) {
            seen[m.toLowerCase()] = true;
            $sel.append($("<option>").val(m).text(m));
        }
    });
    $sel.val(PullThawMeal);
    if ($sel.val() !== PullThawMeal) { PullThawMeal = ""; $sel.val(""); }
}

function AggregatePullThaw() {
    var rows = PullThawData;
    var groups = { FRESH: {}, DRY: {}, FROZEN: {} };

    $.each(rows, function (i, r) {
        var g = String(r.STORAGETYPE || "DRY").toUpperCase();
        if (!groups[g]) g = "DRY";
        var key = String(GetVal(r, ["ITEMID", "ITEMNAME"]));
        var qty = parseInt(r.QTY, 10) || 0;
        var meal = String(r.MEALTYPE || "").trim();

        if (!groups[g][key]) {
            groups[g][key] = {
                id: g + "_" + key,
                name: r.ITEMNAME || "Item",
                station: r.STATION || "",
                prep: parseInt(r.PREPMINUTES, 10) || 0,
                allergens: r.ALLERGENS || "",
                qty: 0,
                meals: {}
            };
        }
        var it = groups[g][key];
        it.qty += qty;
        if (meal) it.meals[meal] = (it.meals[meal] || 0) + qty;
    });
    return groups;
}

function RenderPullThaw() {
    var groups = AggregatePullThaw();
    var done = GetPullDone();
    var $wrap = $("#ptGroups").empty();
    var totalItems = 0;

    $.each(["FRESH", "DRY", "FROZEN"], function (gi, gk) {
        var items = $.map(groups[gk], function (v) { return v; });
        if (items.length === 0) return;
        var meta = PullThawGroups[gk];
        var portions = 0, rowsHtml = "";
        totalItems += items.length;

        $.each(items, function (i, it) {
            portions += it.qty;
            var mealsHtml = "";
            $.each(it.meals, function (m, q) {
                mealsHtml += '<span class="pt-meal-pill">' + escapeHtml(m) + ': ' + q + '</span>';
            });
            var allergyHtml = it.allergens
                ? '<div class="pt-allergy"><img src="' + ASM_IMG + 'alert.png" class="aicon aicon-sm aicon-red" alt="" /> ' + escapeHtml(it.allergens) + '</div>' : '';
            var isDone = !!done[it.id];

            rowsHtml +=
                '<div class="pt-row ' + (isDone ? "is-done" : "") + '">' +
                '  <div class="pt-col-item"><div class="pt-item-name">' + escapeHtml(it.name) + '</div>' + allergyHtml + '</div>' +
                '  <div class="pt-col-qty">' + it.qty + '</div>' +
                '  <div class="pt-col-station">' + escapeHtml(it.station) + '</div>' +
                '  <div class="pt-col-meals">' + mealsHtml + '</div>' +
                '  <div class="pt-col-prep">' + (it.prep ? it.prep + 'm' : '&mdash;') + '</div>' +
                '  <div class="pt-col-done"><input type="checkbox" class="pt-done" data-id="' + escapeHtml(it.id) + '" ' + (isDone ? "checked" : "") + ' /></div>' +
                '</div>';
        });

        $wrap.append(
            '<div class="pt-group ' + meta.cls + '">' +
            '  <div class="pt-group-head">' +
            '    <img src="' + ASM_IMG + meta.icon + '" class="pt-group-icon" alt="" />' +
            '    <div><div class="pt-group-title">' + meta.title + '</div>' +
            '    <div class="pt-group-sub">' + items.length + ' item' + (items.length === 1 ? '' : 's') + ' &middot; ' + portions + ' portions &middot; ' + meta.action + '</div></div>' +
            '    <span class="pt-chevron">&#8963;</span>' +
            '  </div>' +
            '  <div class="pt-table">' +
            '    <div class="pt-row pt-row-head"><div class="pt-col-item">ITEM</div><div class="pt-col-qty">QTY</div><div class="pt-col-station">STATION</div><div class="pt-col-meals">MEALS</div><div class="pt-col-prep">PREP</div><div class="pt-col-done">DONE</div></div>' +
            rowsHtml +
            '  </div>' +
            '</div>'
        );
    });

    $("#ptSub").text(totalItems + " item" + (totalItems === 1 ? "" : "s") + " to prepare \u00b7 " + PullToday());
    $("#ptEmptyState").toggle(totalItems === 0);
}

$(document).on("change", "#ptMealFilter", function () {
    PullThawMeal = $(this).val() || "";
    RenderPullThaw();
});
$(document).on("click", "#ptRefresh", function () { LoadPullThaw(); });
$(document).on("change", ".pt-done", function () {
    SetPullDone($(this).data("id"), this.checked);
    $(this).closest(".pt-row").toggleClass("is-done", this.checked);
});
$(document).on("click", ".pt-group-head", function () {
    $(this).closest(".pt-group").toggleClass("collapsed");
});

function PrintPullThawSheet() {
    var groups = AggregatePullThaw();
    var totalPortions = 0, html = "";

    $.each(["FRESH", "DRY", "FROZEN"], function (gi, gk) {
        var items = $.map(groups[gk], function (v) { return v; });
        if (!items.length) return;

        var rows = "";
        $.each(items, function (i, it) {
            totalPortions += it.qty;

            var meals = $.map(it.meals, function (q, m) {
                return m.toLowerCase() + ": " + q;
            }).join(", ");

            var allergy = it.allergens
                ? ' <span class="allergy">(' + escapeHtml(it.allergens) + ')</span>' : '';

            rows +=
                '<tr>' +
                '<td>' + escapeHtml(it.name) + allergy + '</td>' +
                '<td class="c b">' + it.qty + '</td>' +
                '<td>' + escapeHtml(it.station) + '</td>' +
                '<td>' + escapeHtml(meals) + '</td>' +
                '<td class="c">' + (it.prep ? it.prep + 'm' : '&mdash;') + '</td>' +
                '<td class="c">&#9744;</td>' +
                '</tr>';
        });

        html +=
            '<h2>' + PullThawGroups[gk].title + ' (' + PullThawGroups[gk].action + ')</h2>' +
            '<table>' +
            '<thead><tr><th>Item</th><th class="c">Qty</th><th>Station</th><th>Meal Breakdown</th><th class="c">Prep Time</th><th class="c">Done</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table>';
    });

    if (!html) { alert("Nothing to print."); return; }

    var mealLabel = PullThawMeal ? escapeHtml(PullThawMeal) : "All Meals";

    var win = window.open("", "_blank");
    win.document.write(
        '<html><head><title>dial50.com</title><style>' +
        'body{font-family:"Segoe UI",Arial,sans-serif;padding:40px 50px;color:#0f172a;}' +
        'h1{font-size:22px;font-weight:800;margin:0 0 6px;}' +
        '.sub{font-size:12px;color:#64748b;margin-bottom:22px;}' +
        'h2{font-size:15px;font-weight:700;margin:22px 0 8px;}' +
        'table{width:100%;border-collapse:collapse;margin-bottom:10px;}' +
        'th,td{border:1px solid #cbd5e1;padding:7px 9px;font-size:11px;text-align:left;}' +
        'th{font-weight:700;}' +
        '.c{text-align:center;}.b{font-weight:700;}' +
        '.allergy{color:#dc2626;font-weight:700;font-size:10px;margin-left:4px;}' +
        '</style></head><body>' +
        '<h1>Pull &amp; Thaw Prep List</h1>' +
        '<div class="sub">' + PullToday() + ' &middot; ' + mealLabel + ' &middot; ' + totalPortions + ' total portions</div>' +
        html +
        '</body></html>'
    );
    win.document.close();
    win.focus();

    var closedAlready = false;
    var closeOnce = function () {
        if (closedAlready) return;
        closedAlready = true;
        try { win.close(); } catch (e) { }
    };

    win.onafterprint = closeOnce;
    win.print();

    setTimeout(function () {
        window.addEventListener("focus", function onFocusBack() {
            window.removeEventListener("focus", onFocusBack);
            closeOnce();
        });
    }, 300);
}


function ToggleNotifPanel(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    var $dropdown = $("#notificationDropdown");
    if ($dropdown.hasClass("show")) {
        $dropdown.removeClass("show");
    } else {
        LoadNotifications(function () {
            GetUnreadCount();
        });
        $dropdown.addClass("show");
    }
}

function getAssemblerRoleId() {
    return (sessionStorage.getItem('ROLE') || sessionStorage.getItem('ROLEID') || '0').toString();
}

function LoadNotifications(onDone) {
    var roleId = getAssemblerRoleId();

    if (!roleId || roleId === '0') {
        RenderNotifications([]);
        if (onDone) onDone();
        return;
    }

    var url =hurl +"Service/Service.aspx?Process=" +encodeURIComponent(Encrypt("GETNOTIFICATIONSLIST")) + "&MAXCOUNT=" + encodeURIComponent(Encrypt("20")) +"&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function (res) {
            RenderNotifications(res || []);
        },
        error: function (xhr, status) {
            if (status !== "timeout" && status !== "abort") {
                console.log("Notification load error:", status);
                RenderNotifications([]);
            }
        },
        complete: function () {
            if (onDone) onDone();
        }
    });
}

function RenderNotifications(notifications) {
    var $list = $("#notificationList");
    if (!$list.length) return;

    $list.find(".notification-item").remove();

    var unreadCount = 0;

    if (!notifications || notifications.length === 0) {
        $("#notifPanelEmpty").show();
        $("#notificationCount").text("0").removeClass("show");
        return;
    }

    $("#notifPanelEmpty").hide();

    $.each(notifications, function (i, item) {
        var isRead =
            item.IS_READ === true ||
            item.IS_READ === 1 ||
            item.IS_READ === "1";

        if (!isRead) unreadCount++;

        var notificationType = (item.NOTIFICATION_TYPE || "info").toLowerCase();
        var notificationId = item.NOTIFICATION_ID || item.ID || i;
        var icon = getNotificationIcon(notificationType);

        var header = escapeHtml(item.NOTIFICATION_HEADER || "");
        var message = escapeHtml(item.NOTIFICATION_MESSAGE || "");
        var timeAgo = escapeHtml(item.TIME_AGO || "");

        var html =
            '<div class="notification-item ' + (isRead ? "read" : "unread") + '" data-id="' + notificationId + '">' +
            '<div class="notification-icon ' + notificationType + '">' +
            '<img src="' + icon + '" alt="' + notificationType + '">' +
            '</div>' +
            '<div class="notification-content">' +
            '<div class="notification-text">' +
            '<h4>' + header + '</h4>' +
            '<p>' + message + '</p>' +
            '</div>' +
            '<div class="notification-time">' + timeAgo + '</div>' +
            '</div>' +
            (!isRead ? '<span class="unread-dot"></span>' : '') +
            '</div>';

        $list.append(html);
    });

    $("#notificationCount").text(unreadCount);
    if (unreadCount > 0) {
        $("#notificationCount").addClass("show");
    } else {
        $("#notificationCount").removeClass("show");
    }
}

function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getNotificationIcon(type) {
    switch (type) {
        case "error": return ASM_IMG + "alert.png";
        case "warning": return ASM_IMG + "alert.png";
        case "info": return ASM_IMG + "notification.png";
        case "success": return ASM_IMG + "check-mark.png";
        default: return ASM_IMG + "bell-school.png";
    }
}

function getIconBackground(type) {
    switch (type) {
        case "info": return "rgba(37, 99, 235, 0.08)";
        case "success": return "rgba(22, 163, 74, 0.08)";
        case "warning": return "rgba(245, 158, 11, 0.08)";
        case "error": return "rgba(239, 68, 68, 0.08)";
        default: return "rgba(37, 99, 235, 0.08)";
    }
}

$(document).off("click.assemblerNotificationItem").on("click.assemblerNotificationItem", ".notification-item.unread[data-id]", function () {
        var $item = $(this);
        var notificationId = $item.data("id");

        $item.removeClass("unread").addClass("read");
        $item.find(".unread-dot").remove();

        MarkNotificationAsRead(notificationId, $item);
    });

function MarkNotificationAsRead(notificationId, $item) {
    var roleId = getAssemblerRoleId();
    if (!roleId || roleId === '0') return;

    var url =hurl +"Service/Service.aspx?Process=" +encodeURIComponent(Encrypt("MARKNOTIFICATIONASREAD")) +"&NOTIFICATIONID=" + encodeURIComponent(Encrypt(notificationId)) + "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function () {
            if ($item && $item.length) {
                $item.fadeOut(300, function () {
                    $(this).remove();
                    UpdateNotificationBadge();
                });
            } else {
                UpdateNotificationBadge();
            }
        },
        error: function (xhr, status) {
            if (status !== "timeout" && status !== "abort") {
                console.log("Error marking notification as read:", status);
            }
        }
    });
}

function GetUnreadCount() {
    var roleId = getAssemblerRoleId();
    if (!roleId || roleId === '0') return;

    var url =hurl +"Service/Service.aspx?Process=" +encodeURIComponent(Encrypt("GETUNREADNOTIFICATIONCOUNTS")) +"&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function (res) {
            var count = 0;
            if (res && res.length > 0) {
                count = parseInt(res[0].UNREAD_COUNT) || 0;
            }
            $("#notificationCount").text(count);
            if (count > 0) {
                $("#notificationCount").addClass("show");
            } else {
                $("#notificationCount").removeClass("show");
            }
        },
        error: function (xhr, status) {
            if (status !== "timeout" && status !== "abort") {
                console.log("Unable to get notification count:", status);
            }
        }
    });
}

function UpdateNotificationBadge() {
    GetUnreadCount();
    if ($("#notificationList .notification-item").length === 0) {
        $("#notifPanelEmpty").show();
    }
}

function MarkAllNotifRead(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    MarkAllNotificationsAsRead();
}

function MarkAllNotificationsAsRead() {
    var roleId = getAssemblerRoleId();
    if (!roleId || roleId === '0') return;

    var url =
        hurl +
        "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKALLNOTIFICATIONSASREAD")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 15000,
        success: function () {
            $("#notificationList .notification-item").removeClass("unread").addClass("read");
            $("#notificationList .unread-dot").remove();
            $("#notificationCount").text("0").removeClass("show");
            LoadNotifications();

            if (typeof ShowToast === "function") {
                ShowToast("All notifications marked as read", "success");
            } else if (typeof ShowAssemblerAlert === "function") {
                ShowAssemblerAlert("All notifications marked as read");
            }
        },
        error: function (xhr, status) {
            if (status === "timeout" || status === "abort") return;
            if (typeof ShowToast === "function") {
                ShowToast("Failed to mark all as read", "error");
            } else if (typeof ShowAssemblerAlert === "function") {
                ShowAssemblerAlert("Failed to mark all as read");
            }
        }
    });
}

$(function () {
    InitAssemblerTabs();

    LoadNotifications(function () {
        GetUnreadCount();
    });

    RefreshCurrentAssemblerTab();

    StartAssemblerAutoRefresh();

    document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
            StopAssemblerAutoRefresh();
            StopNotificationAutoRefresh();
        } else {
            RefreshCurrentAssemblerTab();
            LoadNotifications(function () {
                GetUnreadCount();
            });
            StartAssemblerAutoRefresh();
        }
    });
});

function LoadIncomingOrders(onDone) {
    $("#loader").show();
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETINCOMINGORDERS"));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 30000,
        success: function (response) {
            $("#loader").hide();
            try {
                var grouped = GroupIncomingOrders(response || []);
                RenderIncomingOrders(grouped);
            } catch (e) {
                console.error("JSON Parse Error:", e);
            }
            if (onDone) onDone();
        },
        error: function (xhr, status, error) {
            $("#loader").hide();
            if (status !== "timeout" && status !== "abort") {
                console.log("Incoming orders error:", status, error);
            }
            RenderIncomingOrders({ justPlaced: 0, cooking: 0, allReady: 0, assembling: 0, orders: [] });
            if (onDone) onDone();
        }
    });
}

function FormatMinutesAgo(mins) {
    mins = parseInt(mins, 10) || 0;
    if (mins < 60) return mins + " min ago";
    var hrs = Math.floor(mins / 60);
    var rem = mins % 60;
    return hrs + "h " + rem + "m ago";
}

function FormatDocketTime(value) {
    if (!value) return "&mdash;";

    var d;
    if (value instanceof Date) {
        d = value;
    } else {
        var str = String(value).trim();
        var ms = str.match(/\/Date\((\d+)\)\//);
        if (ms) {
            d = new Date(parseInt(ms[1], 10));
        } else {
            d = new Date(str.replace(" ", "T"));
        }
    }

    if (!d || isNaN(d.getTime())) return "&mdash;";

    return d.toLocaleString([], {
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}
function FormatOrderId(value) {
    if (value === null || value === undefined || value === "") return "-";
    var str = String(value).trim();
    if (/^ORD-/i.test(str)) return str.toUpperCase();
    return "ORD-" + str;
}

function GroupIncomingOrders(rows) {
    var result = { justPlaced: 0, cooking: 0, allReady: 0, assembling: 0, orders: [] };
    var orders = {};

    $.each(rows, function (i, row) {
        var orderId = GetVal(row, ["ORDERID", "ORDER_ID", "OrderId"]);
        if (orderId === null) return;

        if (!orders[orderId]) {
            var status = GetVal(row, ["STATUS"]) || "";
            var statusLower = status.toLowerCase();

            orders[orderId] = {
                orderId: FormatOrderId(orderId),
                patientName: GetVal(row, ["PATIENTNAME", "PATIENT_NAME"]) || "Unknown",
                isVisitor: ((GetVal(row, ["ORDERTYPE", "ORDER_TYPE"]) || "")).toLowerCase() === "visitor",
                room: FormatRoom(GetVal(row, ["ROOMNO", "ROOM_NO", "ROOM"])),
                meal: GetVal(row, ["MEALTYPE", "MEAL_TYPE"]),
                placedAgo: FormatMinutesAgo(GetVal(row, ["MINUTESAGO", "MINUTES_AGO"])),
                allergy: GetVal(row, ["ALLERGIES", "ALLERGY"]) || "",
                status: status,
                placedTime: GetVal(row, ["PLACEDTIME", "PLACED_TIME", "CREATEDON"]),
                receivedTime: GetVal(row, ["RECEIVEDTIME", "RECEIVED_TIME", "ASSEMBLINGTIME"]),
                servingDate: GetVal(row, ["SERVINGDATE", "ORDERDATE", "CREATEDON"]),
                dob: GetVal(row, ["DOB"]),
                age: GetVal(row, ["AGE"]),
                mrn: GetVal(row, ["MRN"]),
                passportNo: GetVal(row, ["PASSPORTNO"]),
                isolation: GetVal(row, ["IS_ISOLATION", "ISOLATION"]),
                ward: GetVal(row, ["WARD"]),
                bed: GetVal(row, ["BEDNO"]),
                dietType: GetVal(row, ["DIETTYPE"]),
                dietaryNotes: GetVal(row, ["DIETARYNOTES"]),
                medicalNotes: GetVal(row, ["MEDICALNOTES"]),
                remarks: GetVal(row, ["SPECIALINSTRUCTION", "REMARKS"]),
                orderedBy: GetVal(row, ["ORDEREDBY", "ORDERBY"]),
                stations: [],
                hideFromList: (statusLower.indexOf("ready") !== -1 || statusLower.indexOf("assembling") !== -1)
            };

            switch (true) {
                case statusLower.indexOf("placed") !== -1: result.justPlaced++; break;
                case statusLower.indexOf("preparing") !== -1: result.cooking++; break;
                case statusLower.indexOf("ready") !== -1: result.allReady++; break;
                case statusLower.indexOf("assembling") !== -1: result.assembling++; break;
            }
        }

        var order = orders[orderId];
        var itemName = row.ITEMNAME || row.FOODNAME || "";
        var categoryName = GetVal(row, ["CATEGORYNAME", "CATEGORY"]) || CategorizeFoodItem(itemName);
        categoryName = String(categoryName).toUpperCase();

        var station = null;
        $.each(order.stations, function (idx, s) {
            if (s.name === categoryName) { station = s; return false; }
        });

        if (!station) {
            station = { name: categoryName, readyCount: 0, total: 0, items: [] };
            order.stations.push(station);
        }

        station.items.push({
            name: itemName,
            qty: row.QUANTITY || 1,
            ready: row.ISREADY == 1
        });
        station.total++;
        if (row.ISREADY == 1) station.readyCount++;
    });

    $.each(orders, function (key, value) {
        if (!value.hideFromList) result.orders.push(value);
    });

    return result;
}

function CategorizeFoodItem(foodName) {
    var name = (foodName || "").toLowerCase();

    if (name.indexOf("salad") !== -1 || name.indexOf("fruit bowl") !== -1) {
        return "Cold & Salad";
    }

    if (name.indexOf("juice") !== -1 ||
        name.indexOf("tea") !== -1 ||
        name.indexOf("coffee") !== -1 ||
        name.indexOf("milk") !== -1 ||
        name.indexOf("shake") !== -1 ||
        name.indexOf("smoothie") !== -1 ||
        name.indexOf("lassi") !== -1 ||
        name.indexOf("water") !== -1 ||
        name.indexOf("ors") !== -1 ||
        name.indexOf("broth") !== -1 ||
        name.indexOf("drink") !== -1) {
        return "Beverages";
    }

    return "Hot Mains";
}

function RenderIncomingOrders(data) {
    $("#statJustPlaced").text(data.justPlaced || 0);
    $("#statCooking").text(data.cooking || 0);
    $("#statAllReady").text(data.allReady || 0);
    $("#statAssembling").text(data.assembling || 0);

    var $list = $("#incomingOrdersList").empty();

    if (!data.orders || data.orders.length === 0) {
        $("#incomingEmptyState").show();
        return;
    }
    $("#incomingEmptyState").hide();

    IncomingOrdersDocketCache = {};

    $.each(data.orders, function (i, o) {
        IncomingOrdersDocketCache[o.orderId] = o;

        var readyTotal = 0, itemTotal = 0;
        var stationsHtml = "";
        $.each(o.stations, function (j, st) {
            itemTotal += st.total;
            readyTotal += st.readyCount;

            var itemsHtml = "";
            $.each(st.items, function (k, it) {
                var label = (typeof it === "string") ? it : (it.name + " x " + (it.qty || 1));
                var isReady = (typeof it === "object" && it !== null) ? !!it.ready : false;
                itemsHtml += '<div class="order-station-item ' + (isReady ? "ready" : "") + '">' +
                    (isReady ? '<img src="' + ASM_IMG + 'check-mark.png" class="aicon aicon-sm aicon-green" alt="" />' : '<span class="dot"></span>') +
                    label + '</div>';
            });

            stationsHtml += '<div class="order-station-box">' +
                '<div class="order-station-box-head"><span><img src="' + ASM_IMG + 'fire.png" class="aicon aicon-sm station-fire-icon" alt="" /> ' + st.name + '</span><span>' + st.readyCount + '/' + st.total + '</span></div>' +
                itemsHtml + '</div>';
        });

        var allergyHtml = o.allergy ?
            '<div class="order-allergy-banner"><img src="' + ASM_IMG + 'alert.png" class="aicon aicon-sm aicon-red" alt="" /> Patient allergies: ' + o.allergy + '</div>' : '';
        var nameHtml = o.isVisitor ?
            'Visitor <span style="font-weight:400;color:var(--assembler-text-muted);">(for ' + o.patientName + ')</span><span class="order-badge-visitor">VISITOR ORDER</span>' :
            o.patientName;

        var $card = $(
            '<div class="order-card" data-id="' + o.orderId + '">' +
            '  <div class="order-card-head">' +
            '    <div class="order-card-left">' +
            '      <div class="order-avatar ' + (o.isVisitor ? "visitor" : "") + '"><img src="' + ASM_IMG + 'person.png" class="aicon aicon-md" alt="" /></div>' +
            '      <div>' +
            '        <div><span class="order-badge-instant"><img src="' + ASM_IMG + 'charge.png" class="aicon aicon-sm aicon-orange" alt="" /> INSTANT</span><span class="order-patient-name">' + nameHtml + '</span></div>' +
            '        <div class="order-sub-meta"><span class="tag-pill">' + o.orderId + '</span><span><img src="' + ASM_IMG + 'pin.png" class="aicon aicon-sm" alt="" /> ' + o.room + '</span><span>&middot; ' + o.meal + '</span><span><img src="' + ASM_IMG + 'clock.png" class="aicon aicon-sm" alt="" /> ' + o.placedAgo + '</span></div>' +
            '      </div>' +
            '    </div>' +
            '    <span class="order-status-pill ' + (o.status && o.status.toLowerCase() === "preparing" ? "cooking" : "") + '">' + (o.status && o.status.toLowerCase() === "preparing" ? "Cooking" : o.status) + '</span>' +
            '  </div>' +
            allergyHtml +
            '  <div class="order-items-progress-label"><span>Items ready</span><span>' + readyTotal + ' / ' + itemTotal + '</span></div>' +
            '  <div class="order-items-progress-bar"><div class="order-items-progress-fill ' + (itemTotal > 0 && readyTotal === itemTotal ? "complete" : (readyTotal > 0 ? "mid" : "")) + '" style="width:' + (itemTotal > 0 ? Math.round((readyTotal / itemTotal) * 100) : 0) + '%;"></div></div>' +
            '  <div class="order-station-grid">' + stationsHtml + '</div>' +
            '  <button type="button" class="btn-print-docket printDocketBtn" data-id="' + o.orderId + '"><img src="' + ASM_IMG + 'printer.png" class="aicon aicon-sm" alt="" /> Print docket / prep tray</button>' +
            '</div>'
        );
        $list.append($card);
    });

    $(".printDocketBtn").off("click").on("click", function () {
        PrintDocket($(this).data("id"));
    });
}

function PrintDocket(orderId) {
    var order = IncomingOrdersDocketCache[orderId] || AssemblyDocketCache[orderId];

    if (!order) {
        alert("Could not find the order details to print. Please refresh and try again.");
        return;
    }

    function h(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function cleanNote(val) {
        if (val == null) return "";
        var s = String(val).trim();
        if (!s || s === "-" || s.toLowerCase() === "none") return "";
        return s;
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

    var servingDate = formatDateShort(order.servingDate || order.placedTime || new Date());
    var patientName = cleanNote(order.patientName) || "-";
    var dob = order.dob ? formatDateShort(order.dob) : "-";
    var age = cleanNote(order.age) || "-";
    var mrn = cleanNote(order.mrn) || "-";
    var passportNo = cleanNote(order.passportNo) || "-";

    var rawIsolation = order.isolation;
    var normIsolation = rawIsolation == null ? "" : String(rawIsolation).trim().toLowerCase();
    var isolation = "No";
    if (rawIsolation === 1 || rawIsolation === "1" || rawIsolation === true || normIsolation === "yes" || normIsolation === "true") {
        isolation = "Yes";
    } else if (rawIsolation === 0 || rawIsolation === "0" || rawIsolation === false || normIsolation === "" || normIsolation === "no" || normIsolation === "false") {
        isolation = "No";
    } else {
        isolation = String(rawIsolation).trim();
    }

    var orderNo = String(order.orderId || "").replace(/^ORD-/i, "").trim() || "-";
    var cleanRoom = String(order.room || "").replace(/^Room\s+/i, "").trim();
    var wardRoomBed = [cleanNote(order.ward), cleanNote(cleanRoom), cleanNote(order.bed)].filter(Boolean).join(" : ") || "-";
    var dietType = cleanNote(order.dietType) || "-";
    var dietaryNotesText = cleanNote(order.dietaryNotes) || "-";

    var medNote = cleanNote(order.medicalNotes);
    var allergyNote = cleanNote(order.allergy);
    var combinedAllergies = [...new Set([medNote, allergyNote].filter(Boolean))];
    var allergyText = combinedAllergies.length > 0 ? combinedAllergies.join(", ") : "-";

    var remarksText = cleanNote(order.remarks) || "-";

    var itemsHtml = "";
    $.each(order.stations || [], function (i, st) {
        $.each(st.items || [], function (j, it) {
            var rawLabel = (typeof it === "string") ? it : (it.name || "");
            var qty = (typeof it === "object" && it !== null && it.qty != null) ? it.qty : "";
            var itemName = String(rawLabel)
                .replace(/^\s*\d+\s*[x×]\s*/i, "")
                .replace(/\s*[x×]\s*\d+\s*$/i, "")
                .trim();

            if (!qty) {
                var trailingMatch = String(rawLabel).match(/\s*[x×]\s*(\d+)\s*$/i);
                var leadingMatch = String(rawLabel).match(/^\s*(\d+)\s*[x×]\s*/i);
                qty = (trailingMatch && trailingMatch[1]) || (leadingMatch && leadingMatch[1]) || 1;
            }

            var categoryLabel = cleanNote(st.name);
            itemsHtml +=
                '<div style="margin-bottom: 12px; text-align: center;">' +
                (categoryLabel ? '<div style="font-size: 12px; color: #4b5563; margin-bottom: 2px;">' + h(categoryLabel) + '</div>' : '') +
                '<div style="font-size: 15px; font-weight: 800; color: #111827;">' +
                h(qty) + 'x ' + h(itemName) +
                '</div>' +
                '</div>';
        });
    });

    if (!itemsHtml) {
        itemsHtml = '<div style="text-align: center; color: #64748b; font-size: 13px;">No items</div>';
    }

    var orderedByUser = cleanNote(order.orderedBy) || sessionStorage.getItem("NAME") || "System";
    var orderedByTime = formatOrderedByDateTime(order.placedTime);
    var orderedByFull = orderedByTime ? (orderedByUser + ", " + orderedByTime) : orderedByUser;

    var html =
        '<div style="border: 2.5px solid #1e293b; border-radius: 15px; padding: 25px; width: 480px; margin: auto; font-family: \'Segoe UI\', Tahoma, sans-serif; background: #fff; position: relative; color: #111827;">' +
        '  <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1.5px solid #f1f5f9; padding-bottom: 10px; margin-bottom: 15px;">' +
        '    <div style="font-size: 11px; font-weight: 800; color: #64748b; letter-spacing: 0.5px;">DIAL50 · KITCHEN ORDER DOCKET</div>' +
        '    <div style="text-align: right;">' +
        '      <div style="font-size: 10px; font-weight: 700; color: #64748b;">ORDER NO</div>' +
        '      <div style="font-size: 18px; font-weight: 900; color: #000;">#' + h(orderNo) + '</div>' +
        '    </div>' +
        '  </div>' +
        '  <div style="font-size: 13px; line-height: 1.4;">' +
        '    <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px;">' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700; width: 120px;">Serving Date</td>' +
        '        <td style="padding: 2px 4px; width: 10px;">:</td>' +
        '        <td style="padding: 2px 4px;" colspan="3">' + h(servingDate) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">Patient Name</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px; font-weight: 700;" colspan="3">' + h(patientName) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">DOB</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px;">' + h(dob) + '</td>' +
        '        <td style="padding: 2px 4px; font-weight: 700; text-align: right;">Age</td>' +
        '        <td style="padding: 2px 4px;">: ' + h(age) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">MRN</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px;">' + h(mrn) + '</td>' +
        '        <td style="padding: 2px 4px; font-weight: 700; text-align: right;">Isolation</td>' +
        '        <td style="padding: 2px 4px;">: ' + h(isolation) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">Passport No</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px;" colspan="3">' + h(passportNo) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">Order No</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px; font-weight: 700;" colspan="3">' + h(orderNo) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">Ward: Room/Bed</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px;" colspan="3">' + h(wardRoomBed) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">Diet Type</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px;" colspan="3">' + h(dietType) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">Dietary Notes</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px;" colspan="3">' + h(dietaryNotesText) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700; padding-top: 8px;">Allergy</td>' +
        '        <td style="padding: 2px 4px; padding-top: 8px;">:</td>' +
        '        <td style="padding: 2px 4px; padding-top: 8px;" colspan="3">' + h(allergyNote) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700;">Remarks</td>' +
        '        <td style="padding: 2px 4px;">:</td>' +
        '        <td style="padding: 2px 4px;" colspan="3">' + h(remarksText) + '</td>' +
        '      </tr>' +
        '    </table>' +
        '    <div style="border: 2px solid #111827; text-align: center; padding: 6px 10px; font-size: 20px; font-weight: 800; margin: 12px 0;">' +
        h(order.meal || "") +
        '    </div>' +
        '    <div style="margin: 12px 0;">' +
        itemsHtml +
        '    </div>' +
        '    <div style="text-align: center; font-size: 11px; font-weight: 800; letter-spacing: 0.5px; margin: 14px 0;">' +
        '      ************** END OF ORDER **************' +
        '    </div>' +
        '    <table style="width: 100%; border-collapse: collapse;">' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700; width: 95px; vertical-align: top;">Remarks</td>' +
        '        <td style="padding: 2px 4px; width: 10px; vertical-align: top;">:</td>' +
        '        <td style="padding: 2px 4px; vertical-align: top;">' + h(remarksText) + '</td>' +
        '      </tr>' +
        '      <tr>' +
        '        <td style="padding: 2px 4px; font-weight: 700; vertical-align: top;">Ordered By</td>' +
        '        <td style="padding: 2px 4px; vertical-align: top;">:</td>' +
        '        <td style="padding: 2px 4px; vertical-align: top;">' + h(orderedByFull) + '</td>' +
        '      </tr>' +
        '    </table>' +
        '  </div>' +
        '</div>';

    var printWin = window.open("", "_blank");
    printWin.document.write(
        '<html><head><title>Print Preview</title><style>' +
        '@media print { @page { margin: 0; } body { margin: 1.6cm; } }' +
        'body { font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif; }' +
        '</style></head><body>' +
        html +
        '</body></html>'
    );
    printWin.document.close();
    printWin.focus();

    var closedAlready = false;
    var closeOnce = function () {
        if (closedAlready) return;
        closedAlready = true;
        try { printWin.close(); } catch (e) { }
    };

    printWin.onafterprint = closeOnce;
    printWin.print();

    setTimeout(function () {
        window.addEventListener("focus", function onFocusBack() {
            window.removeEventListener("focus", onFocusBack);
            closeOnce();
        });
    }, 300);
}

function RenderPreOrderSheets(batches) {
    var $list = $("#preorderList").empty();
    if (!batches || batches.length === 0) {
        $("#preorderEmptyState").show();
        return;
    }
    $("#preorderEmptyState").hide();

    var mealIcon = {
        Breakfast: '<img src="' + ASM_IMG + 'coffee.png" class="meal-icon" />',
        Lunch: '<img src="' + ASM_IMG + 'steak.png" class="meal-icon" />',
        Dinner: '<img src="' + ASM_IMG + 'soup.png" class="meal-icon" />'
    };

    $.each(batches, function (i, b) {
        PreOrderDocketCache[b.batchId] = b;
        var hasPatients = b.patientCount > 0;

        var statusHtml = b.locked
            ? '<span class="status-pill-locked"><img src="' + ASM_IMG + 'lock.png" class="aicon aicon-sm aicon-green" alt="" /> Locked</span>'
            : '<span class="status-pill-open">Open</span>';

        var bannerHtml = b.locked
            ? '<div class="preorder-locked-banner"><img src="' + ASM_IMG + 'notification.png" class="aicon aicon-sm" alt="" /> New batch ready. ' + b.patientCount + ' pre-orders are locked. Production can begin. Locked ' + b.lockedAt + '</div>'
            : '';

        var stationsHtml = "";
        if (hasPatients && b.stations && b.stations.length) {
            $.each(b.stations, function (j, s) {
                stationsHtml += '<div class="preorder-station-stat"><div class="stat-label-sm">' + s.name.toUpperCase() + '</div><div class="stat-value-lg">' + s.count + '</div><div class="stat-value-sub">' + s.sub + '</div></div>';
            });
            stationsHtml = '<div class="preorder-station-summary">' + stationsHtml + '</div>';
        }

        var viewPatientsHtml = "";
        var patientsListHtml = "";
        if (hasPatients) {
            viewPatientsHtml = '<div class="preorder-view-patients togglePatientsBtn" data-batch="' + b.batchId + '">' +
                '<span class="caret-triangle"></span> View ' + b.patientCount + ' patient' + (b.patientCount > 1 ? "s" : "") + '</div>';

            var rows = "";
            $.each(b.patients, function (k, p) {
                rows += '<div class="preorder-patient-row">' +
                    '<div><strong>' + p.name + '</strong> <span class="preorder-patient-room">Rm ' + p.room + '</span>' +
                    '<div class="preorder-patient-items">' + p.items.join(", ") + '</div></div>' +
                    (p.allergies ? '<div class="preorder-patient-allergy"><img src="' + ASM_IMG + 'alert.png" class="aicon aicon-sm aicon-red" alt="" /> ' + p.allergies + '</div>' : '') +
                    '</div>';
            });
            patientsListHtml = '<div class="preorder-patients-list" id="patients_' + b.batchId + '" style="display:none;">' + rows + '</div>';
        }

        var closeInfo = b.locked
            ? (b.closedAgo ? '<span><img src="' + ASM_IMG + 'clock.png" class="aicon aicon-sm" alt="" /> Closed ' + b.closedAgo + '</span>' : '')
            : (b.closesIn ? '<span><img src="' + ASM_IMG + 'clock.png" class="aicon aicon-sm" alt="" /> Closes in ' + b.closesIn + '</span>' : '');

        var printDisabled = hasPatients ? "" : "disabled";
        var lockDisabled = hasPatients ? "" : "disabled";

        var $card = $(
            '<div class="preorder-card-v2 ' + (b.locked ? "locked-highlight" : "") + '">' +
            '  <div class="preorder-card-v2-head">' +
            '    <div style="display:flex;gap:14px;">' +
            '      <div class="preorder-icon-circle">' + (mealIcon[b.mealType] || "🍽") + '</div>' +
            '      <div>' +
            '        <div class="preorder-card-v2-title">' + b.mealType + ' &middot; ' + b.mealDateDisplay + '</div>' +
            '        <div class="preorder-card-v2-sub">' +
            '            <span><span class="person-circle"><img src="' + ASM_IMG + 'person.png" class="aicon aicon-sm" alt="" /></span> ' + b.patientCount + ' patients</span>' +
            '            <span><img src="' + ASM_IMG + 'cube.png" class="aicon aicon-sm" alt="" /> ' + b.itemCount + ' items</span>' +
            closeInfo +
            '        </div>' +
            '    </div>' +
            statusHtml +
            '  </div>' +
            bannerHtml + stationsHtml + viewPatientsHtml + patientsListHtml +
            '  <div style="margin-top:14px;">' +
            '  <button type="button" class="btn-assembler-outline printAllDocketsBtn" ' + printDisabled + ' data-id="' + b.batchId + '"><img src="' + ASM_IMG + 'printer.png" class="aicon aicon-sm" alt="" /> Print all dockets</button>' +
            (!b.locked ? ' <button type="button" class="btn-assembler-outline lockNowBtn" ' + lockDisabled + ' data-id="' + b.batchId + '" data-mealtype="' + b.mealType + '" data-mealdate="' + b.mealDate + '"><img src="' + ASM_IMG + 'lock.png" class="aicon aicon-sm" alt="" /> Lock now</button>' : '') +
            '  </div>' +
            '</div>'
        );
        $list.append($card);
    });

    $(".printAllDocketsBtn").off("click").on("click", function () {
        if ($(this).prop("disabled")) return;
        PrintAllDockets($(this).data("id"));
    });
    $(".lockNowBtn").off("click").on("click", function () {
        if ($(this).prop("disabled")) return;
        OpenLockBatchModal($(this).data("mealdate"), $(this).data("mealtype"));
    });
    $(".togglePatientsBtn").off("click").on("click", function () {
        var batchId = $(this).data("batch");
        var $target = $("#patients_" + batchId);
        var $caret = $(this).find(".caret-triangle");
        $target.slideToggle(150);
        $caret.toggleClass("open");
    });
}

function GroupPreOrderSheets(rows) {
    function formatYMD(d) {
        var y = d.getFullYear();
        var m = ("0" + (d.getMonth() + 1)).slice(-2);
        var day = ("0" + d.getDate()).slice(-2);
        return y + "-" + m + "-" + day;
    }

    function parseDateOnly(value) {
        if (!value) return new Date();
        if (value instanceof Date) return value;
        var str = String(value);
        var datePart = str.split("T")[0].split(" ")[0];
        var parts = datePart.split("-");
        if (parts.length === 3) {
            return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        }
        var d = new Date(str);
        return isNaN(d.getTime()) ? new Date() : d;
    }

    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    var mealTypes = ["Breakfast", "Lunch", "Dinner"];
    var dates = [yesterday, today];

    var map = {};
    var order = [];

    $.each(dates, function (d, dateObj) {
        $.each(mealTypes, function (m, mealType) {
            var ymd = formatYMD(dateObj);
            var key = mealType + "_" + ymd;
            map[key] = {
                batchId: key,
                mealType: mealType,
                mealDate: ymd,
                mealDateDisplay: ymd,
                mealDateSort: dateObj,
                patientCount: 0,
                itemCount: 0,
                locked: false,
                lockedAt: "",
                closedAgo: "",
                closesIn: "",
                stations: [],
                patients: [],
                _patients: {},
                _stations: {}
            };
            order.push(key);
        });
    });

    $.each(rows || [], function (i, r) {
        var mealType = GetVal(r, ["MEALTYPE", "MEAL_TYPE", "MEALNAME"]) || "General";
        var mealDateRaw = GetVal(r, ["ORDERDATE", "MEALDATE", "PREORDERDATE", "PLANDATE", "REQUESTDATE"]);
        var mealDateObj = parseDateOnly(mealDateRaw);
        var key = mealType + "_" + formatYMD(mealDateObj);

        if (!map[key]) return;

        var batch = map[key];

        var roomNo = GetVal(r, ["ROOMNO", "ROOM_NO", "ROOM"]) || "-";
        var patientName = GetVal(r, ["PATIENTNAME", "PATIENT_NAME"]) || "Unknown";
        var stationName = GetVal(r, ["MEALTYPE", "MEAL_TYPE", "MEALNAME"]) || "General";
        var itemName = GetVal(r, ["ITEMNAME", "ITEM_NAME"]) || "Item";
        var qty = GetVal(r, ["QUANTITY", "QTY"]) || 1;
        var allergies = GetVal(r, ["ALLERGIES", "ALLERGY"]) || "";
        var isLockedRaw = GetVal(r, ["ISLOCKED", "LOCKED"]);
        var lockedAt = GetVal(r, ["LOCKEDAT", "LOCKED_AT"]);
        var closedAgo = GetVal(r, ["CLOSEDAGO", "CLOSED_AGO"]);
        var closesIn = GetVal(r, ["CLOSESIN", "CLOSES_IN"]);

        batch.itemCount++;

        if (!batch._patients[roomNo + "_" + patientName]) {
            batch._patients[roomNo + "_" + patientName] = {
                name: patientName,
                room: roomNo,
                allergies: allergies,
                items: []
            };
            batch.patientCount++;
        }
        batch._patients[roomNo + "_" + patientName].items.push(qty + "× " + itemName);

        if (!batch._stations[stationName]) {
            batch._stations[stationName] = { name: stationName, count: 0, sub: "" };
        }
        batch._stations[stationName].count++;

        batch.locked = (isLockedRaw === true || isLockedRaw === 1 || isLockedRaw === "1" ||
            (typeof isLockedRaw === "string" && isLockedRaw.toLowerCase() === "true"));
        batch.lockedAt = lockedAt || batch.lockedAt;
        batch.closedAgo = closedAgo || batch.closedAgo;
        batch.closesIn = closesIn || batch.closesIn;
    });

    var result = [];
    $.each(order, function (i, key) {
        var batch = map[key];

        $.each(batch._stations, function (x, st) {
            st.sub = st.count + (st.count === 1 ? " tray" : " trays");
            batch.stations.push(st);
        });
        $.each(batch._patients, function (x, p) {
            batch.patients.push(p);
        });

        delete batch._patients;
        delete batch._stations;

        result.push(batch);
    });

    return result;
}

var PreOrderDocketCache = {};

function PrintAllDockets(batchId) {
    var batch = PreOrderDocketCache[batchId];
    if (!batch || !batch.patients || batch.patients.length === 0) {
        alert("No patient orders to print for this batch.");
        return;
    }

    var win = window.open("", "_blank");
    var now = new Date();
    var dateStr = (now.getMonth() + 1) + "/" + now.getDate() + "/" + (now.getFullYear() % 100) + ", " +
        now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    var statusInfo = batch.locked
        ? ("Locked " + (batch.lockedAt || ""))
        : (batch.closesIn ? ("Closes in " + batch.closesIn) : "Open");

    var stationRowsHtml = "";
    $.each(batch.stations || [], function (i, s) {
        stationRowsHtml += '<tr><td>' + s.name + '</td><td>' + s.count + '</td><td>' + s.count + '</td></tr>';
    });

    var patientsHtml = "";
    $.each(batch.patients, function (i, p) {
        var allergyHtml = p.allergies
            ? '<div class="docket-allergy"><span class="allergy-icon">&#9888;</span> <strong>Allergies:</strong> ' + p.allergies + '</div>'
            : '';
        var itemsHtml = "";
        $.each(p.items, function (j, it) {
            it = it.replace(/^(\d+x?)/i, '<strong>$1</strong>');
            itemsHtml += '<div>' + it + '</div>';
        });

        patientsHtml += '<div class="patient-card">' +
            '<div class="patient-card-head">' +
            '<strong>' + p.name + '</strong>' +
            '<div class="diet-block"><div class="diet-label">Diet:</div><div class="diet-value">' + (p.diet || "&mdash;") + '</div></div>' +
            '</div>' +
            '<div class="patient-card-room">Room ' + p.room + ' &middot; ' + batch.mealType + ' &middot; ' + batch.mealDateDisplay + '</div>' +
            allergyHtml +
            '<div class="items-label">ITEMS</div>' +
            '<div class="items-list">' + itemsHtml + '</div>' +
            '</div>';
    });

    win.document.write(
        '<html><head><title>Dial50 - ' + batch.mealType + ' ' + batch.mealDateDisplay + '</title><style>' +
        'body{font-family:Arial,sans-serif;padding:24px;color:#1f2937;} ' +
        '.hd{display:flex;justify-content:space-between;font-size:12px;color:#888;margin-bottom:16px;} ' +
        'h1{font-size:22px;margin:0 0 4px;} ' +
        '.sub{font-size:13px;color:#666;margin-bottom:20px;} ' +
        'h2{font-size:15px;margin:20px 0 8px;} ' +
        'table{width:100%;border-collapse:collapse;margin-bottom:20px;} ' +
        'table th, table td{text-align:left;padding:8px 4px;border-bottom:1px solid #eee;font-size:13px;} ' +
        'table th{color:#888;font-weight:600;} ' +
        'table td:nth-child(2){font-weight:700;color:#111;} ' +
        'table td:nth-child(3){color:#2563eb;} ' +
        '.patient-card{border:1px solid #ccc;border-radius:10px;padding:16px 18px;margin-bottom:14px;} ' +
        '.patient-card-head{display:flex;justify-content:space-between;align-items:flex-start;} ' +
        '.patient-card-head strong{font-size:16px;} ' +
        '.diet-block{text-align:right;}' +
        '.diet-label{font-size:11px;color:#888;}' +
        '.diet-value{font-size:12px;color:#333;}' +
        '.patient-card-room{font-size:12px;color:#888;margin:2px 0 10px;} ' +
        '.docket-allergy{background:#fff5f5;border:1px solid #f5b5b5;color:#b91c1c;padding:8px 12px;border-radius:6px;margin-bottom:10px;font-size:13px;} ' +
        '.items-label{font-size:11px;font-weight:700;letter-spacing:.03em;color:#888;margin-bottom:6px;text-transform:uppercase;} ' +
        '.items-list div{font-size:13px;color:#111;margin-bottom:4px;} ' +
        '.items-list div strong{color:#111;} ' +
        '</style></head><body>' +
        '<div class="hd"><span>' + dateStr + '</span><span>dial50.com</span></div>' +
        '<h1>Dial50 &mdash; Pre-order Sheet</h1>' +
        '<div class="sub">' + batch.mealType + ' &middot; ' + batch.mealDateDisplay + ' &middot; ' + batch.patientCount + ' patients &middot; ' + batch.itemCount + ' items &middot; ' + statusInfo + '</div>' +
        '<h2>Station Roll-up</h2>' +
        '<table><thead><tr><th>Station</th><th>Items</th><th>Trays</th></tr></thead><tbody>' + stationRowsHtml + '</tbody></table>' +
        patientsHtml +
        '</body></html>'
    );
    win.document.close();
    win.focus();

    var closedAlready = false;
    var closeOnce = function () {
        if (closedAlready) return;
        closedAlready = true;
        try { win.close(); } catch (e) { }
    };

    win.onafterprint = closeOnce;
    win.print();

    setTimeout(function () {
        window.addEventListener("focus", function onFocusBack() {
            window.removeEventListener("focus", onFocusBack);
            closeOnce();
        });
    }, 300);
}

function OpenLockBatchModal(mealDate, mealType) {
    $("#hdnLockMealDate").val(mealDate);
    $("#hdnLockMealType").val(mealType);
    $("#lockBatchModal").addClass("show");
}

function CloseLockBatchModal() {
    $("#lockBatchModal").removeClass("show");
    $("#hdnLockMealDate").val("");
    $("#hdnLockMealType").val("");
}

function ConfirmLockBatch() {
    var mealDate = $("#hdnLockMealDate").val();
    var mealType = $("#hdnLockMealType").val();
    if (!mealDate || !mealType) return;

    $("#loader").show();

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("LOCKBATCH")) +
        "&MEALDATE=" + encodeURIComponent(Encrypt(mealDate)) +
        "&MEALTYPE=" + encodeURIComponent(Encrypt(mealType));

    $.ajax({
        url: url,
        type: "POST",
        dataType: "json",
        timeout: 30000,
        success: function (res) {
            $("#loader").hide();
            var result = res && res[0] ? res[0].RESULT : "";
            if (String(result).toUpperCase() === "TRUE") {
                CloseLockBatchModal();
                ShowAssemblerAlert(mealType + " batch locked — kitchen notified.");
                loadPreOrderSheets();
            } else {
                alert("Failed to lock batch");
            }
        },
        error: function (xhr, status, error) {
            $("#loader").hide();
            if (status !== "timeout" && status !== "abort") {
                console.log(error);
            }
            CloseLockBatchModal();
            alert("Ajax error");
        }
    });
}

function ShowAssemblerAlert(message) {
    var $alert = $("#assemblerAlert");
    $alert.stop(true, true)
        .html('<span>&#10003;</span> <span>' + message + '</span>')
        .show();

    setTimeout(function () {
        $alert.fadeOut(400);
    }, 3000);
}

function LoadAssemblyPass(onDone) {
    $("#loader").show();
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETASSEMBLYQUEUE"));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 30000,
        success: function (response) {
            $("#loader").hide();
            var items = GroupAssemblyQueue(response || []);
            RenderAssemblyPass(items);
            if (onDone) onDone();
        },
        error: function (xhr, status, error) {
            $("#loader").hide();
            if (status !== "timeout" && status !== "abort") {
                console.log(error);
            }
            RenderAssemblyPass([]);
            if (onDone) onDone();
        }
    });
}

function GroupAssemblyQueue(rows) {
    if (!rows || rows.length === 0) return [];

    var orders = {};

    $.each(rows, function (i, row) {
        var orderId = GetVal(row, ["ORDERID", "ORDER_ID"]);
        if (orderId === null) return;

        if (!orders[orderId]) {
            orders[orderId] = {
                orderId: orderId,
                patientName: GetVal(row, ["PATIENTNAME", "PATIENT_NAME"]) || "Unknown",
                room: FormatRoom(GetVal(row, ["ROOMNO", "ROOM_NO", "ROOM"])),
                meal: GetVal(row, ["MEALTYPE", "MEAL_TYPE"]) || "-",
                allergy: GetVal(row, ["ALLERGIES", "ALLERGY"]) || "",
                status: GetVal(row, ["STATUS"]) || "Ready",
                placedTime: GetVal(row, ["PLACEDTIME", "PLACED_TIME", "CREATEDON"]),
                receivedTime: GetVal(row, ["RECEIVEDTIME", "RECEIVED_TIME", "ASSEMBLINGTIME"]),
                servingDate: GetVal(row, ["SERVINGDATE", "ORDERDATE", "CREATEDON"]),
                dob: GetVal(row, ["DOB"]),
                age: GetVal(row, ["AGE"]),
                mrn: GetVal(row, ["MRN"]),
                passportNo: GetVal(row, ["PASSPORTNO"]),
                isolation: GetVal(row, ["IS_ISOLATION", "ISOLATION"]),
                ward: GetVal(row, ["WARD"]),
                bed: GetVal(row, ["BEDNO"]),
                dietType: GetVal(row, ["DIETTYPE"]),
                dietaryNotes: GetVal(row, ["DIETARYNOTES"]),
                medicalNotes: GetVal(row, ["MEDICALNOTES"]),
                remarks: GetVal(row, ["SPECIALINSTRUCTION", "REMARKS"]),
                orderedBy: GetVal(row, ["ORDEREDBY", "ORDERBY"]),
                stations: [],
                _stations: {}
            };
        }

        var order = orders[orderId];
        var itemName = GetVal(row, ["ITEMNAME", "ITEM_NAME", "FOODNAME"]) || "Item";
        var qty = GetVal(row, ["QUANTITY", "QTY"]) || 1;

        var stationName = GetVal(row, ["STATIONNAME", "STATION_NAME", "STATION", "CATEGORYNAME", "CATEGORY"])
            || CategorizeFoodItem(itemName);
        stationName = String(stationName).toUpperCase();

        if (!order._stations[stationName]) {
            order._stations[stationName] = { name: stationName, items: [] };
            order.stations.push(order._stations[stationName]);
        }

        order._stations[stationName].items.push({
            name: itemName,
            qty: qty
        });
    });

    var result = [];

    $.each(orders, function (id, order) {
        delete order._stations;
        result.push(order);
    });

    return result;
}

$(document).off("click.assemblyPrintDocket", ".printAssemblyDocketBtn").on("click.assemblyPrintDocket", ".printAssemblyDocketBtn", function (e) {
    e.preventDefault();

    var orderId = $(this).attr("data-id");

    PrintDocket(orderId);
});
function RenderAssemblyPass(items) {
    var $list = $("#assemblyList").empty();
    if (!items || items.length === 0) {
        $("#assemblyEmptyState").show();
        return;
    }
    $("#assemblyEmptyState").hide();
    AssemblyDocketCache = {};

    var $sectionLabel = $(
        '<div class="assembly-section-label">' +
        '  <div class="assembly-section-icon"><img src="' + ASM_IMG + 'charge.png" class="aicon aicon-md aicon-orange" alt="" /></div>' +
        '  <div><strong>INSTANT ORDERS (WALK-UP)</strong><div style="font-size:12px;color:var(--assembler-text-muted);">Same-day requests — assemble as they come in.</div></div>' +
        '  <span class="assembly-section-count">' + items.length + '</span>' +
        '</div>'
    );
    $list.append($sectionLabel);

    $.each(items, function (i, o) {
        AssemblyDocketCache[o.orderId] = o;

        var stationsHtml = "";
        $.each(o.stations, function (j, st) {
            var itemsHtml = "";
            $.each(st.items, function (k, it) {
                var label = (typeof it === "string") ? it : ((it.qty || 1) + "× " + it.name);
                itemsHtml += '<div class="assembly-station-item"><img src="' + ASM_IMG + 'check-mark.png" class="aicon aicon-sm aicon-green" alt="" />' + label + '</div>';
            });
            stationsHtml += '<div class="assembly-station-box"><div class="order-station-box-head">' + st.name + ' &middot; Cooking Station</div>' + itemsHtml + '</div>';
        });

        var isAssembling = ((o.status || "") + "").trim().toLowerCase() === "assembling";
        var badgeHtml = isAssembling
            ? '<span class="badge-assembling"><img src="' + ASM_IMG + 'cube.png" class="aicon aicon-sm aicon-teal" alt="" /> Assembling</span>'
            : '<span class="badge-ready">Ready</span>';

        var $card = $(
            '<div class="assembly-card">' +
            '  <div class="order-card-head">' +
            '    <div class="order-card-left">' +
            '      <div class="order-avatar"><img src="' + ASM_IMG + 'person.png" class="aicon aicon-md" alt="" /></div>' +
            '      <div>' +
            '        <div><span class="order-badge-instant"><img src="' + ASM_IMG + 'charge.png" class="aicon aicon-sm aicon-orange" alt="" /> INSTANT</span><span class="tag-pill" style="margin-right:8px;">' + o.orderId + '</span><span class="order-patient-name">' + o.patientName + '</span></div>' +
            '        <div class="order-sub-meta"><img src="' + ASM_IMG + 'pin.png" class="aicon aicon-sm" alt="" /> ' + o.room + ' &middot; ' + o.meal + '</div>' +
            '      </div>' +
            '    </div>' +
            '    ' + badgeHtml +
            '  </div>' +
            '  <div class="order-station-grid" style="margin-top:14px;">' + stationsHtml + '</div>' +
            '  <div style="display:flex;gap:10px;margin-top:14px;">' +
            ((o.status || "").toLowerCase() === "assembling"
                ? '<button type="button" class="btn-print-docket printAssemblyDocketBtn" data-id="' + o.orderId + '">' +
                '<img src="' + ASM_IMG + 'printer.png" class="aicon aicon-sm" alt="" /> Print docket</button>'
                : '') +
            (isAssembling ? '' : '    <button type="button" class="btn-start-assembly startAssemblyBtn" data-id="' + o.orderId + '"><img src="' + ASM_IMG + 'cube.png" class="aicon aicon-sm" alt="" /> Start assembly</button>') +
            '    <button type="button" class="btn-ready-deliver sendToDeliveryBtn" data-id="' + o.orderId + '"><img src="' + ASM_IMG + 'truck.png" class="aicon aicon-sm aicon-white" alt="" /> Ready to deliver</button>' +
            '  </div>' +
            '</div>'
        );
        $list.append($card);
    });

    $(".startAssemblyBtn").off("click").on("click", function () {
        var $btn = $(this);
        var orderId = $btn.data("id");
        var $card = $btn.closest(".assembly-card");

        $btn.prop("disabled", true).css("opacity", "0.6");

        var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("UPDATEFOODORDERSTATUSFORASSEMBLY")) +
            "&ORDERID=" + encodeURIComponent(Encrypt(orderId)) +
            "&STATUS=" + encodeURIComponent(Encrypt("Assembling"));

        $.ajax({
            url: url,
            type: "POST",
            dataType: "json",
            timeout: 30000,
            success: function () {
                if (AssemblyDocketCache[orderId]) {
                    AssemblyDocketCache[orderId].status = "Assembling";
                }

                $card.find(".badge-ready, .badge-assembling").replaceWith(
                    '<span class="badge-assembling">Assembling</span>'
                );
                $btn.remove();
                if ($card.find(".printAssemblyDocketBtn").length === 0) {
                    var printButton =
                        '<button type="button" class="btn-print-docket printAssemblyDocketBtn" data-id="' +
                        orderId + '">' +
                        '<img src="' + ASM_IMG +
                        'printer.png" class="aicon aicon-sm" alt="" /> Print docket</button>';

                    $card.find(".sendToDeliveryBtn").before(printButton);
                }
            },
            error: function (xhr, status, error) {
                if (status !== "timeout" && status !== "abort") {
                    console.log(error);
                }
                $btn.prop("disabled", false).css("opacity", "1");
                alert("Could not start assembly. Please try again.");
            }
        });
    });

    $(".sendToDeliveryBtn").off("click").on("click", function () {
        var orderId = $(this).data("id");
        var $card = $(this).closest(".assembly-card");
        SendToDelivery(orderId, $card);
    });
}

function SendToDelivery(orderId, $card) {
    var cleanOrderId = String(orderId || "").replace(/^ORD-/i, "").trim();
    var cachedOrder = AssemblyDocketCache[orderId] || AssemblyDocketCache[cleanOrderId];

    if (cachedOrder && cachedOrder.isApprovedForDelivery === false) {
        var curStatus = (cachedOrder.status || "assembling").toLowerCase();
        ShowAssemblerErrorToast("Order must be dietitian-approved before delivery (current: '" + curStatus + "')");
        return;
    }

    $("#loader").show();

    var userId = sessionStorage.getItem('ID') || '';

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("SENDTODELIVERY")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(cleanOrderId)) +
        "&USERID=" + encodeURIComponent(Encrypt(userId));

    $.ajax({
        url: url,
        type: "POST",
        dataType: "json",
        timeout: 30000,
        success: function (res) {
            $("#loader").hide();
            var data = (typeof res === "string") ? JSON.parse(res) : res;

            if (data && data.length > 0 && String(data[0].RESULT || "").toUpperCase().indexOf("FALSE") === 0) {
                ShowAssemblerErrorToast(data[0].MSG || "Order must be dietitian-approved before delivery (current: 'assembling')");
                return;
            }

            delete AssemblyDocketCache[orderId];
            delete AssemblyDocketCache[cleanOrderId];
            if ($card && $card.length) $card.remove();
            ShowAssemblerAlert("Order #" + cleanOrderId + " updated to Ready for Pickup.");
            LoadAssemblyPass();
        },
        error: function (xhr, status, error) {
            $("#loader").hide();
            if (status !== "timeout" && status !== "abort") {
                console.log(error);
            }
            LoadAssemblyPass();
        }
    });
}
var asmErrorToastTimer = null;

function ShowAssemblerErrorToast(message) {
    var $toast = $("#asmErrorToast");
    if ($toast.length === 0) {
        $toast = $('<div id="asmErrorToast" class="asm-error-toast" role="alert">' +
            '<span class="asm-err-circle">!</span>' +
            '<span id="asmErrorToastMsg"></span>' +
            '</div>');
        $("body").append($toast);
    }

    $("#asmErrorToastMsg").text(message || "Order must be dietitian-approved before delivery (current: 'assembling')");
    $toast.addClass("show");

    clearTimeout(asmErrorToastTimer);
    asmErrorToastTimer = setTimeout(function () {
        $toast.removeClass("show");
    }, 3500);
}




function Encrypt(Value) {
    var key = CryptoJS.enc.Utf8.parse(CryptoKey);
    var iv = CryptoJS.enc.Utf8.parse(CryptoPwd);

    var encryptedVal = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(Value), key,
        {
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