var globalData = [];
var currentTab = "all";
var currentStatusFilter = "all";
var globalMealCategories = [];
var foodOrderingFlag = 0;
var autoRefreshTimer = null;
var isRefreshing = false;

var currentSessionFilter = "all";

function LoadSessionDropdown(callback) {
    var servingUrl = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETSERVINGLIST"));

    $.ajax({
        url: servingUrl,
        type: "GET",
        dataType: "json",
        success: function (srvRes) {
            var list = Array.isArray(srvRes) ? srvRes : [];
            globalMealCategories = list.map(function (item) {
                return item.NAME || "";
            }).filter(Boolean);

            var prevSession = $('#ddlSessionFilter').val() || currentSessionFilter || 'all';
            var sessionHtml = '<option value="all">Select Session</option>';

            $.each(list, function (i, item) {
                var code = item.CODE != null ? String(item.CODE) : "";
                var name = item.NAME || "";
                if (code && name) {
                    sessionHtml += '<option value="' + escapeHtml(code) + '">' + escapeHtml(name) + '</option>';
                }
            });

            $('#ddlSessionFilter').html(sessionHtml);

            if ($('#ddlSessionFilter option[value="' + prevSession.replace(/"/g, '\\"') + '"]').length > 0) {
                $('#ddlSessionFilter').val(prevSession);
            } else {
                $('#ddlSessionFilter').val('all');
                currentSessionFilter = 'all';
            }

            if (typeof callback === "function") callback();
        },
        error: function (xhr, status, err) {
            console.warn("[MyStation] Failed to load session dropdown:", err);
            if (typeof callback === "function") callback();
        }
    });
}

function LoadMyStation() {
    if (isRefreshing) return;
    isRefreshing = true;

    var selectedDate = $('#txtMealOrderDate').val() || '';
    var selectedSession = $('#ddlSessionFilter').val() || currentSessionFilter || 'all';

    var flagUrl = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETFOODORDERINGFLAG"));

    $.ajax({
        url: flagUrl,
        type: "GET",
        dataType: "json",
        success: function (flagRes) {
            if (flagRes && flagRes.length > 0) {
                var raw = flagRes[0].IsShown;
                foodOrderingFlag = (raw === true || raw === "true" || raw === 1 || raw === "1") ? 1 : 0;
            } else {
                foodOrderingFlag = 0;
            }

            if (foodOrderingFlag === 1) {
                $("#readyBox").show();
                $("#deliveredBox").hide();
                if (currentStatusFilter === "delivered") currentStatusFilter = "all";
            } else {
                $("#readyBox").hide();
                $("#deliveredBox").show();
                if (currentStatusFilter === "ready") currentStatusFilter = "all";
            }

            var dataUrl = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETMYSTATIONDATA")) +
                "&ORDERDATE=" + encodeURIComponent(Encrypt(selectedDate)) +
                "&SESSION=" + encodeURIComponent(Encrypt(selectedSession));

            $.ajax({
                url: dataUrl,
                type: "GET",
                dataType: "json",
                success: function (res) {
                    globalData = res || [];
                    renderDashboard();
                },
                complete: function () {
                    isRefreshing = false;
                }
            });
        },
        error: function () {
            foodOrderingFlag = 0;
            $("#readyBox").hide();
            $("#deliveredBox").show();
            if (currentStatusFilter === "ready") currentStatusFilter = "all";

            var dataUrl = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETMYSTATIONDATA")) +
                "&ORDERDATE=" + encodeURIComponent(Encrypt(selectedDate)) +
                "&SESSION=" + encodeURIComponent(Encrypt(selectedSession));
            $.ajax({
                url: dataUrl,
                type: "GET",
                dataType: "json",
                success: function (res) {
                    globalData = res || [];
                    renderDashboard();
                },
                complete: function () {
                    isRefreshing = false;
                }
            });
        }
    });
}

function StartAutoRefresh() {
    if (autoRefreshTimer) clearInterval(autoRefreshTimer);

    autoRefreshTimer = setInterval(function () {
        if (document.visibilityState === 'visible' && !$('.modal.show').length && !isRefreshing) {
            if (currentTab === 'chefboard') {
                LoadChefCookingBoard();
            } else {
                LoadMyStation();
            }
            LoadNotifications();
            GetUnreadCount();
        }
    }, 10000);
}
function StopAutoRefresh() {
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
    }
}



document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === 'visible') {
        if (currentTab === 'chefboard') {
            LoadChefCookingBoard();
        } else {
            LoadMyStation();
        }
        StartAutoRefresh();
    } else {
        StopAutoRefresh();
    }
});

function renderDashboard() {
    if (currentTab === "chefboard") {
        OpenChefCookingBoard();
        return;
    }
    var $wrapper = $("#orders-wrapper");
    $wrapper.empty();

    if (currentStatusFilter === "feedback") {
        $(".filter-tabs-wrapper").addClass("d-none");
    } else {
        $(".filter-tabs-wrapper").removeClass("d-none");
    }

    const countUniqueOrders = (arr) => [...new Set(arr.map(x => x.ORDERID))].length;


    const pendingItems = globalData.filter(x => x.STATUS === 'Placed' || x.STATUS === 'Confirmed');
    $("#total-pending").text(pendingItems.length);

    const cookingItems = globalData.filter(x => x.STATUS === 'Preparing');
    $("#total-cooking").text(cookingItems.length);

    if (foodOrderingFlag === 1) {
        const readyItems = globalData.filter(x => x.STATUS === 'Ready');
        $("#total-ready").text(readyItems.length);
    } else {
        $("#total-ready").text(0);
        const deliveredItems = globalData.filter(x => x.STATUS === 'Delivered');
        $("#total-Delivered").text(deliveredItems.length);
    }
    const feedbackData = globalData.filter(x =>
        x.STATUS === 'Delivered' &&
        (x.RATING == 0 || x.RATING == 1 || x.RATING == 2) &&
        x.RATING !== null && x.RATING !== ""
    );
    $("#total-feedback").text(countUniqueOrders(feedbackData));
    $("#count-tab-all").text(globalData.length);
    $("#count-tab-instant").text(globalData.filter(x => x.ISPREORDER == "0").length);
    $("#count-tab-preorder").text(globalData.filter(x => x.ISPREORDER == "1").length);

    var filteredData = globalData;

    if (currentStatusFilter !== "all") {
        filteredData = filteredData.filter(function (o) {
            if (currentStatusFilter === "pending") {
                return (o.STATUS === 'Placed' || o.STATUS === 'Confirmed');
            }
            if (currentStatusFilter === "cooking") return o.STATUS === 'Preparing';
            if (currentStatusFilter === "ready") return o.STATUS === 'Ready';
            if (currentStatusFilter === "feedback") {
                return (o.STATUS === 'Delivered' && (o.RATING == 0 || o.RATING == 1 || o.RATING == 2) && o.RATING !== null);
            }
            return true;
        });
    }

    if (currentStatusFilter !== "feedback") {
        filteredData = filteredData.filter(function (item) {
            if (currentTab === "instant") return item.ISPREORDER == "0";
            if (currentTab === "preorder") return item.ISPREORDER == "1";
            return true;
        });
    } else {
        filteredData.sort((a, b) => (parseInt(a.RATING) || 0) - (parseInt(b.RATING) || 0));
    }


    if (filteredData.length === 0) {
        $("#orders-wrapper").addClass("d-none");
        $("#empty-state").removeClass("d-none");

        let mainTitle = "No orders found.";
        let subTitle = "Try changing your filters or switching tabs.";
        let icon = "fa-calendar-alt";

        if (currentStatusFilter === "pending") {
            mainTitle = "No pending orders.";
            subTitle = "Incoming orders will appear here automatically.";
            icon = "fa-clock";
        }
        else if (currentStatusFilter === "cooking") {
            mainTitle = "Nothing is cooking right now.";
            subTitle = "Tap <b>Start</b> on a pending order to move it here.";
            icon = "fa-fire-flame-curved";
        }
        else if (currentStatusFilter === "ready") {
            mainTitle = "No orders are ready yet.";
            subTitle = "Plated orders will stay here until delivered.";
            icon = "fa-check-circle";
        }
        else if (currentStatusFilter === "feedback") {
            mainTitle = "No feedback items found.";
            subTitle = "Delivered items with ratings will appear here.";
            icon = "fa-comment-dots";
        }

        if (currentTab === "preorder") {
            mainTitle = mainTitle.replace("orders", "pre-orders").replace("Nothing", "No pre-orders");
        } else if (currentTab === "instant") {
            mainTitle = mainTitle.replace("orders", "instant orders").replace("Nothing", "No instant orders");
        }
        if (currentTab === "chefboard") {
            $("#orders-wrapper").removeClass("d-none");
            $("#empty-state").addClass("d-none");
            renderChefCookingBoard($wrapper, globalData);
            return;
        }
        $("#empty-state h5").text(mainTitle);
        $("#empty-state p").html(subTitle);
        $(".empty-icon-wrap i").attr("class", "fas " + icon);

        return;
    }
    $("#orders-wrapper").removeClass("d-none");
    $("#empty-state").addClass("d-none");

    if (currentStatusFilter === "feedback") {
        var renderedOrders = new Set();
        $wrapper.append('<div class="active-items-container mt-3"></div>');

        filteredData.forEach(item => {
            if (!renderedOrders.has(item.ORDERID)) {
                var orderItems = filteredData.filter(x => x.ORDERID === item.ORDERID);
                $wrapper.find(".active-items-container").append(createFeedbackCard(orderItems));
                renderedOrders.add(item.ORDERID);
            }
        });
    } else {
        if (globalMealCategories && globalMealCategories.length > 0) {
            window._retriedServingList = false;

            $.each(globalMealCategories, function (i, mealName) {
                var mealOrders = filteredData.filter(function (x) {
                    return String(x.MEALTYPE || '').trim().toLowerCase() === String(mealName || '').trim().toLowerCase();
                });
                if (mealOrders.length > 0) {
                    var themeName = mealName.toLowerCase().replace(/\s+/g, '');
                    $wrapper.append(createMealSection(mealName, mealOrders, themeName));
                }
            });

            var normalizedCategories = globalMealCategories.map(function (c) {
                return String(c || '').trim().toLowerCase();
            });
            var unmatched = filteredData.filter(function (x) {
                return !normalizedCategories.includes(String(x.MEALTYPE || '').trim().toLowerCase());
            });
            if (unmatched.length > 0) {
                $wrapper.append(createMealSection("Other Items", unmatched, "other"));
            }
        } else if (!window._retriedServingList) {
            window._retriedServingList = true;
            LoadSessionDropdown(function () {
                renderDashboard();
            });
        } else {
            $wrapper.append(`
                <div class="text-center p-5 text-muted">
                    <i class="fas fa-exclamation-triangle fa-2x mb-3"></i>
                    <h5>No category configuration found.</h5>
                    <p>Please check the Serving Master settings.</p>
                </div>
            `);
        }
    }

}
var chefBoardDate = "";
var chefBoardSession = "all";

function OpenChefCookingBoard() {
    $(".filter-tabs-wrapper").addClass("chef-board-mode");
    $("#orders-wrapper").addClass("d-none");
    $("#empty-state").addClass("d-none");
    $("#filter-notification").addClass("d-none");
    $("#topRightFilters").addClass("d-none");
    $(".status-filter").closest(".row").addClass("d-none");
    $("#chef-board-wrapper").removeClass("d-none");

    if (!chefBoardDate) {
        chefBoardDate = $('#txtMealOrderDate').val() || '';
    }
    if (!chefBoardSession || chefBoardSession === 'all') {
        var topSession = $('#ddlSessionFilter').val();
        chefBoardSession = (topSession && topSession !== 'all') ? topSession : 'all';
    }

    BuildChefBoardShell();
    LoadChefCookingBoard();
}
function BuildChefBoardShell() {
    var $board = $("#chef-board-wrapper");

    var sessionOptionsHtml = '<option value="all">All Sessions</option>';
    $('#ddlSessionFilter option').each(function () {
        var val = $(this).val();
        var txt = $(this).text();
        if (val && val !== 'all') {
            var selectedAttr = (String(val) === String(chefBoardSession)) ? ' selected' : '';
            sessionOptionsHtml += '<option value="' + escapeHtml(val) + '"' + selectedAttr + '>' + escapeHtml(txt) + '</option>';
        }
    });

    var shellHtml = `
        <div class="chef-board-section">
            <h4 class="chef-board-main-heading">Chef Cooking Board</h4>

            <div class="row g-4 mb-4">
                <div class="col-md-5">
                    <label for="txtChefBoardDate" class="chef-filter-label">Meal Order Date</label>
                    <input type="date" id="txtChefBoardDate" class="form-control chef-filter-input" value="${escapeHtml(chefBoardDate)}" />
                </div>
                <div class="col-md-5 ms-md-auto">
                    <label for="ddlChefBoardSession" class="chef-filter-label">Select Session</label>
                    <select id="ddlChefBoardSession" class="form-select chef-filter-input">
                        ${sessionOptionsHtml}
                    </select>
                </div>
            </div>

            <h5 id="chefBoardListHeading" class="chef-list-heading">All Sessions Cooking List</h5>

            <div class="chef-board-card">
                <div class="table-responsive">
                    <table class="chef-board-table">
                        <thead>
                            <tr>
                                <th>Menu Name</th>
                                <th class="text-center">Total to Cook</th>
                                <th class="text-center">Already Cooked</th>
                                <th class="text-center">Pending to Cook</th>
                            </tr>
                        </thead>
                        <tbody id="chefBoardTableBody">
                            <tr>
                                <td colspan="4" class="text-center py-4 text-muted">Loading...</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>`;

    $board.html(shellHtml);

    $('#txtChefBoardDate').off('change').on('change', function () {
        var val = $(this).val();
        if (!val) return;
        chefBoardDate = val;
        LoadChefCookingBoard();
    });

    $('#ddlChefBoardSession').off('change').on('change', function () {
        chefBoardSession = $(this).val() || 'all';
        LoadChefCookingBoard();
    });
}
function CloseChefCookingBoard() {
    $(".filter-tabs-wrapper").removeClass("chef-board-mode");
    $("#chef-board-wrapper").addClass("d-none").empty();
    $("#topRightFilters").removeClass("d-none");
    $(".status-filter").closest(".row").removeClass("d-none");
}

function LoadChefCookingBoard() {
    if ($('#txtChefBoardDate').length === 0) {
        BuildChefBoardShell();
    }

    var inputVal = $('#txtChefBoardDate').val();
    var selectedDate = inputVal || chefBoardDate || $('#txtMealOrderDate').val() || '';
    var selectedSession = $('#ddlChefBoardSession').val() || chefBoardSession || 'all';

    chefBoardDate = selectedDate;
    chefBoardSession = selectedSession;
    isBoardRefreshing = true;

    var boardUrl = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("GETCHEFCOOKINGBOARD")) +
        "&ORDERDATE=" + encodeURIComponent(Encrypt(selectedDate)) +
        "&SESSION=" + encodeURIComponent(Encrypt(selectedSession));

    $.ajax({
        url: boardUrl,
        type: "GET",
        dataType: "json",
        success: function (res) {
            RenderChefCookingBoardView(res || []);
        },
        error: function () {
            RenderChefCookingBoardView([]);
        },
        complete: function () {
            isBoardRefreshing = false;
        }
    });
}

function RenderChefCookingBoardView(rows) {
    var activeSessionLabel = "All Sessions";
    if (chefBoardSession && chefBoardSession !== 'all') {
        var matchedOpt = $('#ddlChefBoardSession option[value="' + String(chefBoardSession).replace(/"/g, '\\"') + '"]');
        activeSessionLabel = matchedOpt.length ? matchedOpt.text().trim() : chefBoardSession;
    }
    $('#chefBoardListHeading').text(activeSessionLabel + ' Cooking List');

    var summaryList = (rows || []).map(function (row) {
        var totalQty = parseInt(row.TotalToCook != null ? row.TotalToCook : (row.TotalCookQty != null ? row.TotalCookQty : row.TOTALCOOKQTY), 10);
        var cookedQty = parseInt(row.AlreadyCooked != null ? row.AlreadyCooked : row.ALREADYCOOKED, 10);
        var pendingQty = parseInt(row.PendingToCook != null ? row.PendingToCook : row.PENDINGTOCOOK, 10);

        totalQty = isNaN(totalQty) ? 0 : totalQty;
        cookedQty = isNaN(cookedQty) ? 0 : cookedQty;
        if (isNaN(pendingQty)) {
            pendingQty = Math.max(0, totalQty - cookedQty);
        }

        return {
            menuName: String(row.MenuName != null ? row.MenuName : (row.MENUNAME || row.ITEMNAME || 'Unknown Item')).trim().toUpperCase(),
            totalToCook: totalQty,
            alreadyCooked: cookedQty,
            pendingToCook: pendingQty
        };
    });

    var tableBodyHtml = "";
    if (summaryList.length === 0) {
        tableBodyHtml = `
            <tr>
                <td colspan="4" class="text-center py-4 text-muted">
                    No items found to cook for the selected date and session.
                </td>
            </tr>`;
    } else {
        tableBodyHtml = summaryList.map(function (row) {
            return `
                <tr>
                    <td>${escapeHtml(row.menuName)}</td>
                    <td class="text-center">${row.totalToCook}</td>
                    <td class="text-center">${row.alreadyCooked}</td>
                    <td class="text-center">${row.pendingToCook}</td>
                </tr>`;
        }).join('');
    }

    $('#chefBoardTableBody').html(tableBodyHtml);
}
function groupOrdersById(data) {
    var groups = {};
    data.forEach(function (item) {
        var id = item.ORDERID;
        if (!groups[id]) groups[id] = [];
        groups[id].push(item);
    });
    return Object.keys(groups).map(key => groups[key]);
}
function createMealSection(name, orders, theme) {
    var iconClass = "fa-bowl-food"; // Default
    if (theme === "serving1") iconClass = "fa-sun";
    if (theme === "serving2") iconClass = "fa-utensils";
    if (theme === "serving3") iconClass = "fa-moon";
    if (theme === "serving4") iconClass = "fa-glass-water";
    if (theme === "serving5") iconClass = "fa-cookie-bite";

    var rawPreorders = orders.filter(x => x.STATUS !== 'Ready' && x.STATUS !== 'Delivered' && x.ISPREORDER == "1");
    var rawInstant = orders.filter(x => x.STATUS !== 'Ready' && x.STATUS !== 'Delivered' && x.ISPREORDER == "0");
    var rawCompleted = orders.filter(x => x.STATUS === 'Ready' || x.STATUS === 'Delivered');
    var rawToPrepare = orders.filter(x =>
        x.ISPREORDER == "1" &&
        (x.STATUS === 'Placed' || x.STATUS === 'Confirmed')
    );
    var groupedPreorders = groupOrdersById(rawPreorders);
    var groupedInstant = groupOrdersById(rawInstant);
    var groupedCompleted = groupOrdersById(rawCompleted);

    var countSheetReady = orders.filter(x => x.ISPREORDER == "1" && x.STATUS === 'Ready').length;
    var countSheetAll = orders.filter(x => x.ISPREORDER == "1" && x.STATUS !== 'Cancelled').length;
    var isAnyCooking = orders.some(x => x.STATUS === 'Preparing');

    var countReady = orders.filter(x => x.STATUS === 'Ready').length;
    var countCooking = orders.filter(x => x.STATUS === 'Preparing').length;
    var countTotal = orders.length;
    var readyAllLabel = (foodOrderingFlag === 1) ? 'Mark All Ready' : 'Mark All Delivered';

    var preorderIds = [...new Set(rawPreorders.map(x => x.ORDERID))];
    var preorderIdsAttr = preorderIds.join(',');

    var preparingEligibleIds = [...new Set(rawPreorders.filter(x => x.STATUS !== 'Preparing').map(x => x.ORDERID))];
    var preparingEligibleAttr = preparingEligibleIds.join(',');

    var safeName = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    return `
    <div class="meal-group mb-4 ${theme}-theme" id="section-${theme}">
        <div class="meal-header ${theme}-theme d-flex justify-content-between align-items-center">
            <div class="d-flex align-items-center">
                <span class="meal-icon"><i class="fas ${iconClass}"></i></span>
                <div class="ms-3">
                    <h5 class="mb-0">${name}</h5>
                   <small class="text-muted">${countTotal} items · ${countReady} ready · ${countCooking} cooking</small>
                </div>
            </div>
            <div class="header-actions d-flex gap-2 align-items-center">
               ${countSheetReady > 0 ? `<button type="button" class="btn-header-outline" onclick="PrintMealSheet('${safeName}', 'Ready', '${preorderIdsAttr}')"><i class="fas fa-print me-1"></i> Sheet · Ready (${countSheetReady})</button>` : ''}
               ${countSheetAll > 0 ? `<button type="button" class="btn-header-outlineAll" onclick="PrintMealSheet('${safeName}', 'All', '${preorderIdsAttr}')"><i class="fas fa-print me-1"></i> Sheet · All (${countSheetAll})</button>` : ''}
                   <button type="button" class="btn-header-preparing ${rawToPrepare.length == 0 ? 'disabled' : ''}" onclick="MarkAllPreparingByMeal('${name}')">
                        <i class="fas fa-fire-flame-curved me-1"></i> Mark All Preparing
                    </button>
                    <button type="button" class="btn-header-ready ${rawPreorders.length == 0 ? 'disabled' : ''}" onclick="MarkAllReadyByMeal('${name}')">
                        <i class="far fa-check-circle me-1"></i> ${readyAllLabel}
                    </button>
                <span class="${isAnyCooking ? 'status-badge-progress' : 'status-badge-pending'} ms-2">${isAnyCooking ? 'In progress' : 'Pending'}</span>
            </div>
        </div>

        <div class="orders-list p-3">
            ${groupedPreorders.length > 0 ? `
                <div class="category-header preorder-cat">
                    <div class="d-flex align-items-center"><span class="cat-icon"><i class="fas fa-calendar-alt"></i></span><div class="ms-2"><div class="cat-title">PRE-ORDERS</div></div></div>
                    <span class="cat-count-pill">${rawPreorders.length} items</span>
                </div>
                <div class="active-items-container mb-4">${groupedPreorders.map(orderItems => createOrderCard(orderItems)).join('')}</div>
            ` : ''}

            ${groupedInstant.length > 0 ? `
                <div class="category-header instant-cat">
                    <div class="d-flex align-items-center">
                        <span class="cat-icon"><i class="fas fa-bolt"></i></span>
                        <div class="ms-2">
                            <div class="cat-title">INSTANT ORDERS (WALK-UP)</div>
                            <div class="cat-subtitle">Cook as they come in.</div>
                        </div>
                    </div>
                    <span class="cat-count-pill">${rawInstant.length} items</span>
                </div>
                <div class="active-items-container">${groupedInstant.map(orderItems => createOrderCard(orderItems)).join('')}</div>
            ` : ''}

            <div class="completed-card-container mt-3 ${rawCompleted.length === 0 ? 'd-none' : ''}">
                <div class="accordion-header" onclick="toggleAccordion(this)">
                    <div class="d-flex align-items-center">
                        <div class="check-icon-circle me-2"><i class="fas fa-check"></i></div>
                        <span class="fw-bold">Completed — ${name}</span>
                        <small class="ms-2 text-muted">${rawCompleted.length} items done</small>
                    </div>
                    <i class="fas fa-chevron-down arrow"></i>
                </div>
                <div class="accordion-body p-2" style="display: none; background-color: #fafafa;">
                    ${groupedCompleted.map(orderItems => createOrderCard(orderItems)).join('')}
                </div>
            </div>
        </div>
    </div>`;
}
function MarkAllPreparingByMeal(mealName) {
    var itemsToUpdate = globalData.filter(x =>
        x.MEALTYPE === mealName &&
        (x.STATUS === 'Placed' || x.STATUS === 'Confirmed')
    );

    if (itemsToUpdate.length === 0) {
        ShowToast('No pending items to mark as Preparing in ' + mealName + '.', 'info');
        return;
    }

    var totalItems = itemsToUpdate.length;
    var processedCount = 0;
    var failedCount = 0;

    function finish() {
        var msg = 'All ' + mealName + ' items (' + totalItems + ') marked as Preparing successfully.';
        if (failedCount > 0) {
            msg = failedCount + ' of ' + totalItems + ' items failed. Please retry.';
        }
        $('#LBLRequestResult').html(msg);
        ShowModalPopUp('modalSuccess');
        setTimeout(function () {
            HideModalPopUp('modalSuccess');
        }, 2500);
        LoadMyStation();
    }

    $.each(itemsToUpdate, function (index, item) {
        var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("UPDATEFOODORDERSTATUS")) +
            "&ID=" + encodeURIComponent(Encrypt(item.ID.toString())) +
            "&STATUS=" + encodeURIComponent(Encrypt("Preparing"));

        $.ajax({
            url: url,
            type: "POST",
            success: function (res) {
                try {
                    var data = JSON.parse(res);
                    if (data[0].RESULT === "TRUE") {
                        processedCount++;
                    } else {
                        failedCount++;
                    }
                } catch (e) {
                    failedCount++;
                }
                if ((processedCount + failedCount) === totalItems) finish();
            },
            error: function () {
                failedCount++;
                if ((processedCount + failedCount) === totalItems) finish();
            }
        });
    });
}
function MarkAllReadyByMeal(mealName) {
    var targetStatus = (foodOrderingFlag === 1) ? 'Ready' : 'Delivered';

    var itemsToUpdate = globalData.filter(x =>
        x.MEALTYPE === mealName &&
        x.ISPREORDER == "1" &&
        (x.STATUS !== 'Ready' && x.STATUS !== 'Delivered')
    );

    if (itemsToUpdate.length === 0) return;

    var totalItems = itemsToUpdate.length;
    var processedCount = 0;

    $.each(itemsToUpdate, function (index, item) {
        var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("UPDATEFOODORDERSTATUSFORALL")) +
            "&ORDERID=" + encodeURIComponent(Encrypt(item.ORDERID.toString())) +
            "&STATUS=" + encodeURIComponent(Encrypt(targetStatus));

        $.ajax({
            url: url,
            type: "POST",
            success: function (res) {
                var data = JSON.parse(res);
                if (data[0].RESULT === "TRUE") {
                    processedCount++;
                    if (processedCount === totalItems) {
                        $('#LBLRequestResult').html('All ' + mealName + ' pre-orders (' + totalItems + ' items) marked as ' + targetStatus + ' successfully.');
                        ShowModalPopUp('modalSuccess');
                        setTimeout(function () {
                            HideModalPopUp('modalSuccess');
                        }, 2500);
                        LoadMyStation();
                    }
                }
            },
            error: function () {
                processedCount++;
                if (processedCount === totalItems) LoadMyStation();
            }
        });
    });
}

function PrintMealSheet(mealName, type) {
    var filteredItems = globalData.filter(function (o) {
        var matchesMeal = o.MEALTYPE === mealName;
        var isPreorder = o.ISPREORDER == "1";
        if (type === 'Ready') {
            return matchesMeal && isPreorder && o.STATUS === 'Ready';
        } else {
            return matchesMeal && isPreorder && o.STATUS !== 'Cancelled';
        }
    });

    if (filteredItems.length === 0) {
        alert("No items found to print for " + mealName + " (" + type + ")");
        return;
    }

    filteredItems.sort((a, b) => a.ROOMNO.localeCompare(b.ROOMNO));

    var now = new Date();
    var dayMonth = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).replace(/ /g, '').toUpperCase();
    var mealCode = mealName.substring(0, 3).toUpperCase();
    var sessionCode = "BLK-" + mealCode + "-" + dayMonth;
    var subTitle = type === 'Ready' ? "Ready trays" : "All pre-orders";

    var tableRows = filteredItems.map(function (item, index) {
        var allergyHtml = "";
        if (item.ALLERGENS && item.ALLERGENS.toLowerCase() !== "none" && item.ALLERGENS.trim() !== "") {
            allergyHtml = `
                <div style="border: 1px solid #fecaca; color: #b91c1c; background: #fff5f5; 
                            padding: 2px 8px; border-radius: 4px; font-weight: 800; font-size: 11px; 
                            display: inline-flex; align-items: center; text-transform: uppercase;">
                    <span style="margin-right: 4px;">⚠</span> ${item.ALLERGENS}
                </div>`;
        }

        var isDenied = (item.ISDENIED == 1 || item.ISDENIED === true || item.STATUS === 'Denied');

        // FIX: Only strike through the name and qty, NOT the denied reason div.
        var itemNameStyle = isDenied ? 'text-decoration: line-through; color: #dc2626; opacity: 0.7;' : 'color: #000;';
        var qtyStyle = isDenied ? 'text-decoration: line-through; color: #dc2626; opacity: 0.7;' : 'color: #000;';

        var statusLabel = isDenied ? `<div style="display:block; font-size: 10px; font-weight:800; color:#dc2626; text-transform:uppercase; margin-top:4px; text-decoration:none;">⛔ DENIED: ${item.DENIEDREASON || 'No reason'}</div>` : '';

        return `
            <tr style="border-bottom: 1px dotted #cbd5e1;">
                <td style="padding: 15px 5px; font-weight: 700; color: #64748b; width: 30px;">${index + 1}</td>
                <td style="padding: 15px 10px; width: 200px;">
                    <div style="font-weight: 800; font-size: 14px; color: #000;">${item.PATIENTNAME || item.ORDERBY}</div>
                    <div style="color: #94a3b8; font-size: 12px; font-weight: 600;">Room ${item.ROOMNO}</div>
                    <div style="font-weight: 800; font-size: 11px; margin-top: 2px;">#${item.ORDERID}</div>
                </td>
                <td style="padding: 15px 10px;">
                    <span style="color: #94a3b8; font-size: 11px; font-weight: 600; margin-right: 15px;">${item.ORDERID}-1</span>
                    <span style="font-size: 15px; font-weight: 900; margin-right: 10px; ${qtyStyle}">${item.QUANTITY}x</span>
                    <span style="font-size: 15px; font-weight: 600; ${itemNameStyle}">${item.ITEMNAME}</span>
                    ${statusLabel}
                </td>
                <td style="padding: 15px 10px; text-align: right;">
                    ${allergyHtml}
                </td>
                <td style="padding: 15px 5px; text-align: right; width: 40px;">
                    <div style="width: 20px; height: 18px; border: 2px solid #1e293b; border-radius: 5px; display: inline-block;"></div>
                </td>
            </tr>`;
    }).join('');

    var dateStr = now.toLocaleDateString('en-US', { day: 'numeric', month: 'numeric', year: '2-digit' });
    var timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    var html = `
        <div style="padding: 30px; font-family: 'Segoe UI', Tahoma, sans-serif; color: #1e293b; max-width: 900px; margin: auto;">
            <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; color: #64748b; margin-bottom: 15px;">
                <span>${dateStr}, ${timeStr}</span>
                <span>dial50.com</span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2.5px solid #1e293b; padding-bottom: 15px; margin-bottom: 20px;">
                <div>
                    <div style="font-size: 10px; font-weight: 800; color: #64748b; letter-spacing: 0.5px; text-transform: uppercase;">DIAL50 · Kitchen Station Pre-Order Sheet</div>
                    <h1 style="font-size: 34px; font-weight: 900; margin: 5px 0;">${mealName} pre-orders · ${subTitle}</h1>
                    <div style="font-size: 14px; font-weight: 600; color: #64748b;">${filteredItems.length} orders · ${filteredItems.length} items</div>
                </div>
               
            </div>

            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr style="text-align: left; font-size: 11px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">
                        <th style="padding: 10px 5px;">#</th>
                        <th style="padding: 10px 10px;">Patient · Room</th>
                        <th style="padding: 10px 10px;">Items</th>
                        <th style="padding: 10px 10px; text-align: right;">Notes / Allergies</th>
                        <th style="padding: 10px 5px;"></th>
                    </tr>
                </thead>
                <tbody>
                    ${tableRows}
                </tbody>
            </table>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; color: #64748b; margin-top: 30px;">
                <span>Tick each row as the tray is plated and dispatched.</span>
                <span>Page 1 of 1</span>
            </div>
        </div>`;

    openPrintWindow(html);
} function PrintMealSheet(mealName, type) {
    var filteredItems = globalData.filter(function (o) {
        var matchesMeal = o.MEALTYPE === mealName;
        var isPreorder = o.ISPREORDER == "1";
        if (type === 'Ready') {
            return matchesMeal && isPreorder && o.STATUS === 'Ready';
        } else {
            return matchesMeal && isPreorder && o.STATUS !== 'Cancelled';
        }
    });

    if (filteredItems.length === 0) {
        alert("No items found to print for " + mealName + " (" + type + ")");
        return;
    }

    filteredItems.sort((a, b) => a.ROOMNO.localeCompare(b.ROOMNO));

    var now = new Date();
    var dayMonth = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).replace(/ /g, '').toUpperCase();
    var mealCode = mealName.substring(0, 3).toUpperCase();
    var sessionCode = "BLK-" + mealCode + "-" + dayMonth;
    var subTitle = type === 'Ready' ? "Ready trays" : "All pre-orders";

    var tableRows = filteredItems.map(function (item, index) {
        var allergyHtml = "";
        if (item.ALLERGENS && item.ALLERGENS.toLowerCase() !== "none" && item.ALLERGENS.trim() !== "") {
            allergyHtml = `
                <div style="border: 1px solid #fecaca; color: #b91c1c; background: #fff5f5; 
                            padding: 2px 8px; border-radius: 4px; font-weight: 800; font-size: 11px; 
                            display: inline-flex; align-items: center; text-transform: uppercase;">
                    <span style="margin-right: 4px;">⚠</span> ${item.ALLERGENS}
                </div>`;
        }

        var isDenied = (item.ISDENIED == 1 || item.ISDENIED === true || item.STATUS === 'Denied');

        // FIX: Only strike through the name and qty, NOT the denied reason div.
        var itemNameStyle = isDenied ? 'text-decoration: line-through; color: #dc2626; opacity: 0.7;' : 'color: #000;';
        var qtyStyle = isDenied ? 'text-decoration: line-through; color: #dc2626; opacity: 0.7;' : 'color: #000;';

        var statusLabel = isDenied ? `<div style="display:block; font-size: 10px; font-weight:800; color:#dc2626; text-transform:uppercase; margin-top:4px; text-decoration:none;">⛔ DENIED: ${item.DENIEDREASON || 'No reason'}</div>` : '';

        return `
            <tr style="border-bottom: 1px dotted #cbd5e1;">
                <td style="padding: 15px 5px; font-weight: 700; color: #64748b; width: 30px;">${index + 1}</td>
                <td style="padding: 15px 10px; width: 200px;">
                    <div style="font-weight: 800; font-size: 14px; color: #000;">${item.PATIENTNAME || item.ORDERBY}</div>
                    <div style="color: #94a3b8; font-size: 12px; font-weight: 600;">Room ${item.ROOMNO}</div>
                    <div style="font-weight: 800; font-size: 11px; margin-top: 2px;">#${item.ORDERID}</div>
                </td>
                <td style="padding: 15px 10px;">
                    <span style="color: #94a3b8; font-size: 11px; font-weight: 600; margin-right: 15px;">${item.ORDERID}-1</span>
                    <span style="font-size: 15px; font-weight: 900; margin-right: 10px; ${qtyStyle}">${item.QUANTITY}x</span>
                    <span style="font-size: 15px; font-weight: 600; ${itemNameStyle}">${item.ITEMNAME}</span>
                    ${statusLabel}
                </td>
                <td style="padding: 15px 10px; text-align: right;">
                    ${allergyHtml}
                </td>
                <td style="padding: 15px 5px; text-align: right; width: 40px;">
                    <div style="width: 20px; height: 18px; border: 2px solid #1e293b; border-radius: 5px; display: inline-block;"></div>
                </td>
            </tr>`;
    }).join('');

    var dateStr = now.toLocaleDateString('en-US', { day: 'numeric', month: 'numeric', year: '2-digit' });
    var timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    var html = `
        <div style="padding: 30px; font-family: 'Segoe UI', Tahoma, sans-serif; color: #1e293b; max-width: 900px; margin: auto;">
            <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; color: #64748b; margin-bottom: 15px;">
                <span>${dateStr}, ${timeStr}</span>
                <span>dial50.com</span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2.5px solid #1e293b; padding-bottom: 15px; margin-bottom: 20px;">
                <div>
                    <div style="font-size: 10px; font-weight: 800; color: #64748b; letter-spacing: 0.5px; text-transform: uppercase;">DIAL50 · Kitchen Station Pre-Order Sheet</div>
                    <h1 style="font-size: 34px; font-weight: 900; margin: 5px 0;">${mealName} pre-orders · ${subTitle}</h1>
                    <div style="font-size: 14px; font-weight: 600; color: #64748b;">${filteredItems.length} orders · ${filteredItems.length} items</div>
                </div>
               
            </div>

            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr style="text-align: left; font-size: 11px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #e2e8f0;">
                        <th style="padding: 10px 5px;">#</th>
                        <th style="padding: 10px 10px;">Patient · Room</th>
                        <th style="padding: 10px 10px;">Items</th>
                        <th style="padding: 10px 10px; text-align: right;">Notes / Allergies</th>
                        <th style="padding: 10px 5px;"></th>
                    </tr>
                </thead>
                <tbody>
                    ${tableRows}
                </tbody>
            </table>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; color: #64748b; margin-top: 30px;">
                <span>Tick each row as the tray is plated and dispatched.</span>
                <span>Page 1 of 1</span>
            </div>
        </div>`;

    openPrintWindow(html);
}
function createOrderCard(items) {
    if (!items || !items.length) return "";

    var firstItem = items[0];
    var orderId = firstItem.ORDERID;
    var isPreorder = firstItem.ISPREORDER == "1";
    var displayTime = getFormattedTimeDisplay(firstItem.CREATEDON);

    var isFinished = items.every(function (o) {
        return o.STATUS === "Ready" || o.STATUS === "Delivered";
    });

    function h(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function jsArg(value) {
        return h(JSON.stringify(String(value == null ? "" : value)));
    }

    var rawMrn = firstItem.MRN != null ? String(firstItem.MRN).trim() : "";
    var mrnValue = rawMrn !== "" ? rawMrn : "-";

    var specialInstruction = (firstItem.SPECIALINSTRUCTION || "").trim();
    if (specialInstruction.toLowerCase() === "none") {
        specialInstruction = "";
    }

    var delayMinutes = parseInt(firstItem.DELAY_MINUTES || 0, 10) || 0;
    var delayNotified = firstItem.DELAY_NOTIFIED == 1 || firstItem.DELAY_NOTIFIED == "1";
    var delayReason = (firstItem.DELAY_REASON || "").trim();
    var menuChanged = firstItem.MENUCHANGED == 1 || firstItem.MENUCHANGED == "1";
    var menuReason = (firstItem.MENUCHANGE_REASON || "").trim();
    var dietName = firstItem.DIETTYPE || "";

    var uniqueAllergies = [...new Set(
        items.map(function (x) {
            return (x.ALLERGENS || "").trim();
        }).filter(function (x) {
            return x && x.toLowerCase() !== "none";
        })
    )].join(", ");

    var badgeHtml = isPreorder
        ? `<span class="oc-type-badge oc-preorder"><i class="far fa-calendar-alt"></i> Pre-order</span>`
        : `<span class="oc-type-badge oc-instant"><i class="fas fa-bolt"></i> Instant</span>`;

    var metaBadgesHtml = "";
    if (dietName || uniqueAllergies) {
        metaBadgesHtml = `<div class="oc-meta-group">`;
        if (dietName) {
            metaBadgesHtml += `<span class="oc-meta-badge oc-diet"><i class="fas fa-leaf"></i> <span>Diet:</span> ${h(dietName)}</span>`;
        }
        if (uniqueAllergies) {
            metaBadgesHtml += `<span class="oc-meta-badge oc-allergy"><i class="fas fa-exclamation-triangle"></i> <span>Allergy:</span> ${h(uniqueAllergies)}</span>`;
        }
        metaBadgesHtml += `</div>`;
    }

    var itemsHtml = items.map(function (o, index) {
        var isItemFinished = o.STATUS === "Ready" || o.STATUS === "Delivered";
        var isCooking = o.STATUS === "Preparing";
        var isDenied = o.ISDENIED == 1 || o.ISDENIED === true || o.STATUS === "Denied";
        var canStart = (o.STATUS === "Placed" || o.STATUS === "Confirmed") && !isDenied;
        var readyLabel = (foodOrderingFlag === 1) ? "Ready" : "Delivered";

        var itemClass = isDenied ? "oc-item-denied" : isCooking ? "oc-item-cooking" : isItemFinished ? "oc-item-completed" : "";

        var statusHtml = "";
        if (isDenied) {
            statusHtml = `<span class="oc-item-status oc-status-denied"><i class="fas fa-times-circle"></i> Denied</span>`;
        } else if (isCooking) {
            statusHtml = `<span class="oc-item-status oc-status-cooking"><span class="oc-status-dot"></span> Preparing</span>`;
        } else if (isItemFinished) {
            statusHtml = `<span class="oc-item-status oc-status-completed"><i class="fas fa-check-circle"></i> ${h(o.STATUS)}</span>`;
        } else {
            statusHtml = `<span class="oc-item-status oc-status-pending"><span class="oc-status-dot"></span> ${h(o.STATUS || "Pending")}</span>`;
        }

        var actionHtml = "";
        if (isDenied) {
            actionHtml = `<span class="oc-denied-label"><i class="fas fa-times-circle"></i> Denied</span>`;
        } else if (isItemFinished) {
            actionHtml = `<button type="button" class="oc-action-btn oc-print-btn" onclick="PrintItemSticker(${jsArg(o.ID)})"><i class="fas fa-print"></i> Print</button>`;
        } else if (canStart) {
            actionHtml = `
                <button type="button" class="oc-action-btn oc-start-btn" onclick="ChangeStatus(${jsArg(o.ID)}, 'Preparing')"><i class="fas fa-play"></i> Start</button>
                <button type="button" class="oc-action-btn oc-deny-btn" onclick="OpenDenyModal(${jsArg(o.ID)}, ${jsArg(o.ITEMNAME)})"><i class="fas fa-times-circle"></i> Deny</button>`;
        } else if (isCooking) {
            actionHtml = `<button type="button" class="oc-action-btn oc-ready-btn" onclick="ChangeStatus(${jsArg(o.ID)}, 'Ready')"><i class="fas fa-check"></i> ${readyLabel}</button>`;
        }

        return `
            <div class="oc-food-item ${itemClass}">
                <div class="oc-food-main">
                    <div class="oc-food-name-row">
                        <span class="oc-quantity">${h(o.QUANTITY)}<small>x</small></span>
                        <span class="oc-food-name">${h(o.ITEMNAME)}</span>
                    </div>
                    <div class="oc-food-details">
                        <span class="oc-item-reference"><i class="fas fa-hashtag"></i> ${h(orderId)}-${index + 1}</span>
                        ${statusHtml}
                    </div>
                    ${isDenied ? `
                        <div class="oc-denied-reason">
                            <i class="fas fa-info-circle"></i> ${h(o.DENIEDREASON || "No reason provided")}
                        </div>
                    ` : ""}
                </div>
                <div class="oc-food-actions">${actionHtml}</div>
            </div>`;
    }).join("");

    var extrasHtml = "";
    if (specialInstruction || delayNotified || menuChanged) {
        extrasHtml = `<div class="oc-extras">`;
        if (specialInstruction) {
            extrasHtml += `
                <div class="oc-instruction">
                    <i class="fas fa-comment-dots"></i>
                    <div>
                        <span class="oc-extra-heading">Special Instructions</span>
                        <span class="oc-extra-description">${h(specialInstruction)}</span>
                    </div>
                </div>`;
        }
        if (delayNotified || menuChanged) {
            extrasHtml += `<div class="oc-alert-group">`;
            if (delayNotified) {
                extrasHtml += `
                    <div class="oc-alert oc-delay-alert" title="${h(delayReason)}">
                        <i class="fas fa-clock"></i>
                        <span><strong>Delayed ${delayMinutes} min</strong> ${delayReason ? " — " + h(delayReason) : ""}</span>
                    </div>`;
            }
            if (menuChanged) {
                extrasHtml += `
                    <div class="oc-alert oc-menu-alert" title="${h(menuReason)}">
                        <i class="fas fa-utensils"></i>
                        <span><strong>Menu changed</strong> ${menuReason ? " — " + h(menuReason) : ""}</span>
                    </div>`;
            }
            extrasHtml += `</div>`;
        }
        extrasHtml += `</div>`;
    }

    var cardClass = isFinished ? "oc-completed-card" : isPreorder ? "oc-preorder-card" : "oc-instant-card";

    return `
        <div class="order-card oc-card ${cardClass}">
            <div class="oc-header">
                <div class="oc-header-left">
                    <div class="oc-primary-info">
                        ${badgeHtml}
                        <span class="oc-order-number"><span>ORD</span> ${h(orderId)}</span>
                        <span class="oc-patient"><i class="far fa-user"></i> ${h(firstItem.ORDERBY || firstItem.PATIENTNAME || "Patient")}</span>
                        <span class="oc-room"><i class="fas fa-door-open"></i> Room ${h(firstItem.ROOMNO)}</span>
                        <span class="oc-mrn"><i class="far fa-id-card"></i> <span>MRN NO</span> ${h(mrnValue)}</span>
                    </div>
                    <div class="oc-time"><i class="far fa-clock"></i> ${h(displayTime)}</div>
                    ${metaBadgesHtml}
                </div>
                <div class="oc-header-actions">
                    ${!isFinished ? `
                        <button type="button" class="oc-header-btn oc-delay-btn" onclick="OpenDelayModal(${jsArg(orderId)})"><i class="fas fa-clock"></i> Delay</button>
                        <button type="button" class="oc-header-btn oc-alternate-btn" onclick="OpenAltFoodModal(${jsArg(orderId)}, ${jsArg(firstItem.MEALTYPE)})"><i class="fas fa-exchange-alt"></i> Alternate Food</button>
                    ` : ""}
                    <button type="button" class="oc-header-btn oc-docket-btn" onclick="PrintFullDocket(${jsArg(orderId)}, ${jsArg(firstItem.MEALTYPE)})"><i class="fas fa-print"></i> Print Order</button>
                </div>
            </div>
            ${extrasHtml}
            <div class="oc-body">
                <div class="oc-items-heading">
                    <span><i class="fas fa-utensils"></i> Order Items</span>
                    <span class="oc-item-count">${items.length} ${items.length === 1 ? "Item" : "Items"}</span>
                </div>
                <div class="oc-items-list">${itemsHtml}</div>
            </div>
        </div>`;
}
function OpenMealOrderDatePicker(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    var input = document.getElementById("txtMealOrderDate");
    if (!input) return;

    input.focus();
    if (typeof input.showPicker === "function") {
        try {
            input.showPicker();
        } catch (err) {
            // Fallback already focused above
        }
    }
}
function OpenDenyModal(rowId, itemName) {
    $('#hdnDenyRowId').val(rowId);
    $('#txtDenyItemName').val(itemName);
    $('#txtDenyReason').val('');

    var modal = new bootstrap.Modal(document.getElementById('denyFoodModal'));
    modal.show();
}

function SubmitDenyFood() {
    var rowId = $('#hdnDenyRowId').val();
    var reason = $('#txtDenyReason').val().trim();

    if (!reason) {
        ShowToast('Please enter a reason for denial.', 'error');
        return;
    }

    var userName = sessionStorage.getItem('NAME') || 'System';
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("DENYFOOD")) +
        "&ROWID=" + encodeURIComponent(Encrypt(String(rowId))) +
        "&REASON=" + encodeURIComponent(Encrypt(reason)) +
        "&USER=" + encodeURIComponent(Encrypt(userName));

    var $btn = $('#btnSubmitDeny');
    var originalText = $btn.html();
    $btn.html('<i class="fas fa-spinner fa-spin me-1"></i> Processing...').prop('disabled', true);

    $.ajax({
        url: url,
        type: "POST",
        success: function (res) {
            $btn.html(originalText).prop('disabled', false);
            var ok = false;
            try {
                var data = JSON.parse(res);
                ok = (data[0] || {}).RESULT === "TRUE";
            } catch (e) { }

            if (ok) {
                bootstrap.Modal.getInstance(document.getElementById('denyFoodModal')).hide();
                ShowToast('Item successfully denied.', 'success');
                LoadMyStation();
            } else {
                ShowToast('Failed to deny item.', 'error');
            }
        },
        error: function () {
            $btn.html(originalText).prop('disabled', false);
            ShowToast('Server connection error', 'error');
        }
    });
}

function OpenDelayModal(orderId) {
    $('#hdnDelayOrderId').val(orderId);
    $('#txtDelayMinutes').val(15);
    $('#txtDelayReason').val('');
    new bootstrap.Modal(document.getElementById('delayModal')).show();
}

function SubmitDelay() {
    var orderId = $('#hdnDelayOrderId').val();
    var minutes = parseInt($('#txtDelayMinutes').val(), 10);
    var reason = $('#txtDelayReason').val().trim();

    if (!orderId) return;
    if (!minutes || minutes < 1 || minutes > 240) {
        ShowToast('Enter delay minutes between 1 and 240', 'error');
        return;
    }

    var userName = sessionStorage.getItem('NAME') || 'System';
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("NOTIFYDELAY")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(String(orderId))) +
        "&MINUTES=" + encodeURIComponent(Encrypt(String(minutes))) +
        "&REASON=" + encodeURIComponent(Encrypt(reason)) +
        "&USER=" + encodeURIComponent(Encrypt(userName));

    $.ajax({
        url: url,
        type: "POST",
        success: function (res) {
            var ok = false;
            try { ok = (JSON.parse(res)[0] || {}).RESULT === "TRUE"; } catch (e) { }
            if (ok) {
                bootstrap.Modal.getInstance(document.getElementById('delayModal')).hide();
                ShowToast('Patient notified of ' + minutes + ' minute delay', 'success');

                for (var i = 0; i < globalData.length; i++) {
                    if (String(globalData[i].ORDERID) === String(orderId)) {
                        globalData[i].DELAY_NOTIFIED = 1;
                        globalData[i].DELAY_MINUTES = minutes;
                        globalData[i].DELAY_REASON = reason;
                    }
                }

                LoadMyStation();
            } else {
                ShowToast('Failed to notify patient', 'error');
            }
        },
        error: function () { ShowToast('Failed to notify patient', 'error'); }
    });
}

var _altMenuCache = {};

function OpenAltFoodModal(orderId, mealType) {
    $('#hdnAltOrderId').val(orderId);
    $('#txtAltReason').val('');
    $('#ddlAltNewItem').html('<option value="">— Select alternate item —</option>');
    $('#ddlAltCurrentItem').html('<option value="">— Loading items… —</option>');

    var orderItems = globalData.filter(function (x) {
        var gId = String(x.ORDERID || '').trim().toUpperCase();
        var targetId = String(orderId).trim().toUpperCase();
        return gId === targetId;
    });

    var itemHtml = '';
    if (orderItems.length === 0) {
        itemHtml = '<option value="">— No items found —</option>';
    } else {
        $.each(orderItems, function (i, item) {
            var rowId = item.ID;
            var iName = item.ITEMNAME || 'Unknown Item';
            var iQty = item.QUANTITY || 1;
            var isDenied = (item.ISDENIED == 1 || item.ISDENIED === true || item.STATUS === 'Denied');

            // HIDE DENIED ITEMS FROM ALTERNATE DROPDOWN
            if (rowId !== '' && rowId !== null && rowId !== undefined && !isDenied) {
                itemHtml += '<option value="' + rowId + '">' + escapeHtml(iName) + ' (' + iQty + 'x)</option>';
            }
        });
    }
    $('#ddlAltCurrentItem').html(itemHtml);

    var modal = new bootstrap.Modal(document.getElementById('altFoodModal'));
    modal.show();

    var cacheKey = String(orderId) + '|' + String(mealType || '');

    if (_altMenuCache[cacheKey]) {
        OnAltItemSelected();
        return;
    }

    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETALTERNATEMENU")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(String(orderId))) +
        "&CATEGORY=" + encodeURIComponent(Encrypt(String(mealType || '')));

    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (res) {
            if (res && res.length > 0 && res[0].RESULT === "FALSE") {
                var msg = res[0].MESSAGE || 'Failed to load alternate menu';
                $('#ddlAltNewItem').html('<option value="">— ' + escapeHtml(msg) + ' —</option>');
                ShowToast(msg, 'error');
                return;
            }
            _altMenuCache[cacheKey] = res || [];
            OnAltItemSelected();
        },
        error: function () {
            $('#ddlAltNewItem').html('<option value="">— Failed to load —</option>');
        }
    });
}

function SubmitAlternateFood() {
    var orderId = $('#hdnAltOrderId').val();
    var oldRowId = $('#ddlAltCurrentItem').val();
    var newItemId = $('#ddlAltNewItem').val();
    var reason = $('#txtAltReason').val().trim();

    if (!orderId) return;

    if (!oldRowId || oldRowId === "" || oldRowId === "undefined") {
        ShowToast('Please select the item you want to change', 'error');
        return;
    }
    if (!newItemId || newItemId === "" || newItemId === "undefined") {
        ShowToast('Please select an alternate item', 'error');
        return;
    }

    var userName = sessionStorage.getItem('NAME') || 'System';
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("APPLYALTERNATEMENU")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(String(orderId))) +
        "&OLDITEMID=" + encodeURIComponent(Encrypt(String(oldRowId))) +
        "&NEWITEMID=" + encodeURIComponent(Encrypt(String(newItemId))) +
        "&REASON=" + encodeURIComponent(Encrypt(reason)) +
        "&USER=" + encodeURIComponent(Encrypt(userName));

    $.ajax({
        url: url,
        type: "POST",
        success: function (res) {
            var ok = false, newName = '', errorMsg = '';
            try {
                var data = JSON.parse(res);
                ok = (data[0] || {}).RESULT === "TRUE";
                newName = (data[0] || {}).NEWITEMNAME || '';
                errorMsg = (data[0] || {}).MESSAGE || '';
            } catch (e) { }

            if (ok) {
                bootstrap.Modal.getInstance(document.getElementById('altFoodModal')).hide();
                ShowToast('Item replaced with ' + (newName || 'alternate item'), 'success');
                LoadMyStation();
            } else {

                ShowToast(errorMsg || 'Failed to apply alternate menu', 'error');
            }
        },
        error: function () { ShowToast('Server connection error', 'error'); }
    });
}

function OnAltItemSelected() {
    var orderId = $('#hdnAltOrderId').val();
    var currentItemId = $('#ddlAltCurrentItem').val();
    var mealType = $('#ddlAltCurrentItem option:selected').data('mealtype') || '';

    var cacheKey = String(orderId) + '|' + String(mealType);
    var items = _altMenuCache[cacheKey] || [];

    if (!items || items.length === 0) {
        for (var key in _altMenuCache) {
            if (key.indexOf(orderId) === 0) {
                items = _altMenuCache[key];
                break;
            }
        }
    }

    PopulateNewAltDropdown(items, currentItemId);
}

function PopulateNewAltDropdown(items, currentItemId) {
    if (!items || items.length === 0) {
        $('#ddlAltNewItem').html('<option value="">— No alternate items available —</option>');
        return;
    }
    var html = '<option value="">— Select alternate item —</option>';
    $.each(items, function (i, it) {
        if (String(it.ID) === String(currentItemId)) return;
        html += '<option value="' + it.ID + '">' + escapeHtml(it.FOODNAME || '') + '</option>';
    });
    $('#ddlAltNewItem').html(html);
}


function ChangeStatus(id, requestedStatus) {

    var finalStatus = requestedStatus;
    if (requestedStatus === 'Ready' && foodOrderingFlag === 0) {
        finalStatus = 'Delivered';
    }

    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("UPDATEFOODORDERSTATUS")) +
        "&ID=" + encodeURIComponent(Encrypt(id.toString())) +
        "&STATUS=" + encodeURIComponent(Encrypt(finalStatus));

    $.ajax({
        url: url,
        type: "POST",
        success: function (res) {
            try {
                var data = JSON.parse(res);
                if (data[0].RESULT === "TRUE") {
                    $('#LBLRequestResult').html('Order status updated to <b>' + finalStatus + '</b> successfully.');
                    ShowModalPopUp('modalSuccess');
                    LoadMyStation();
                    setTimeout(function () {
                        HideModalPopUp('modalSuccess');
                    }, 1500);
                }
            } catch (e) {
                console.error("ChangeStatus parse error:", e);
            }
        }
    });
}

function PrintFullDocket(orderId, mealType) {
    var items = globalData.filter(function (x) {
        return String(x.ORDERID) === String(orderId) && String(x.MEALTYPE) === String(mealType);
    });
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
        return [...new Set(list)];
    }

    var o = items[0];

    var servingDate = formatDateShort(o.SERVINGDATE || o.ORDERDATE || o.CREATEDON);
    var patientName = o.PATIENTNAME || o.ORDERBY || "-";
    var dob = (o.DOB != null && String(o.DOB).trim() !== "") ? formatDateShort(o.DOB) : "-";
    var age = (o.AGE != null && String(o.AGE).trim() !== "") ? String(o.AGE) : "-";
    var mrn = (o.MRN != null && String(o.MRN).trim() !== "") ? String(o.MRN).trim() : "-";
    var passportNo = (o.PASSPORTNO != null && String(o.PASSPORTNO).trim() !== "") ? String(o.PASSPORTNO).trim() : "-";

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
        .join(" : ") || "-";

    var dietType = (o.DIETTYPE && String(o.DIETTYPE).trim() !== "") ? String(o.DIETTYPE) : "-";

    var uniqueDietaryNotes = collectUniqueNotes(items, "DIETARYNOTES");
    var dietaryNotesText = uniqueDietaryNotes.length > 0 ? uniqueDietaryNotes.join(" | ") : "-";

    var uniqueMedicalNotes = collectUniqueNotes(items, "MEDICALNOTES");
    var uniqueAllergies = collectUniqueNotes(items, "ALLERGENS");
    var allergyNotesCombined = [...new Set(uniqueMedicalNotes.concat(uniqueAllergies))];
    var allergyText = allergyNotesCombined.length > 0 ? allergyNotesCombined.join(", ") : "-";

    var specialInstructionsList = collectUniqueNotes(items, "SPECIALINSTRUCTION");
    var remarksText = specialInstructionsList.length > 0 ? specialInstructionsList.join(" | ") : "-";

    var itemsHtml = items.map(function (item) {
        var isDenied = (item.ISDENIED == 1 || item.ISDENIED === true || item.STATUS === "Denied");
        var qty = item.QUANTITY || 1;
        var itemName = item.ITEMNAME || "";
        var categoryLabel = (item.CATEGORYNAME || item.SUBCATEGORY || item.ITEMTYPE || "").trim();
        var itemDesc = (item.ITEMDESCRIPTION || item.DESCRIPTION || "").trim();

        var strikeStyle = isDenied ? "text-decoration: line-through; color: #dc2626;" : "color: #111827;";
        var deniedNote = isDenied
            ? `<div style="font-size: 11px; font-weight: 700; color: #dc2626; margin-top: 2px;">DENIED: ${h(item.DENIEDREASON || "No reason")}</div>`
            : "";

        return `
            <div style="margin-bottom: 12px; text-align: center;">
                ${categoryLabel ? `<div style="font-size: 12px; color: #4b5563; margin-bottom: 2px;">${h(categoryLabel)}</div>` : ""}
                <div style="font-size: 15px; font-weight: 800; ${strikeStyle}">
                    ${h(qty)}x ${h(itemName)}${itemDesc ? ` : <span style="font-weight: 600;">${h(itemDesc)}</span>` : ""}
                </div>
                ${deniedNote}
            </div>`;
    }).join("");

    var orderedByUser = o.ORDEREDBY || o.ORDERBY || sessionStorage.getItem("NAME") || "System";
    var orderedByTime = formatOrderedByDateTime(o.CREATEDON);
    var orderedByFull = orderedByTime ? (orderedByUser + ", " + orderedByTime) : orderedByUser;

    var html = `
        <div style="border: 2.5px solid #1e293b; border-radius: 15px; padding: 25px; width: 480px; margin: auto; font-family: 'Segoe UI', Tahoma, sans-serif; background: #fff; position: relative; color: #111827;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1.5px solid #f1f5f9; padding-bottom: 10px; margin-bottom: 15px;">
                <div style="font-size: 11px; font-weight: 800; color: #64748b; letter-spacing: 0.5px;">DIAL50 · KITCHEN ORDER DOCKET</div>
                <div style="text-align: right;">
                    <div style="font-size: 10px; font-weight: 700; color: #64748b;">ORDER NO</div>
                    <div style="font-size: 18px; font-weight: 900; color: #000;">#${h(orderNo)}</div>
                </div>
            </div>

            <div style="font-size: 13px; line-height: 1.4;">
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px;">
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700; width: 120px;">Serving Date</td>
                        <td style="padding: 2px 4px; width: 10px;">:</td>
                        <td style="padding: 2px 4px;" colspan="3">${h(servingDate)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">Patient Name</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px; font-weight: 700;" colspan="3">${h(patientName)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">DOB</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px;">${h(dob)}</td>
                        <td style="padding: 2px 4px; font-weight: 700; text-align: right;">Age</td>
                        <td style="padding: 2px 4px;">: ${h(age)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">MRN</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px;">${h(mrn)}</td>
                        <td style="padding: 2px 4px; font-weight: 700; text-align: right;">Isolation</td>
                        <td style="padding: 2px 4px;">: ${h(isolation)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">Passport No</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px;" colspan="3">${h(passportNo)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">Order No</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px; font-weight: 700;" colspan="3">${h(orderNo)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">Ward: Room/Bed</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px;" colspan="3">${h(wardRoomBed)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">Diet Type</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px;" colspan="3">${h(dietType)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">Dietary Notes</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px;" colspan="3">${h(dietaryNotesText)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700; padding-top: 8px;">Allergy</td>
                        <td style="padding: 2px 4px; padding-top: 8px;">:</td>
                        <td style="padding: 2px 4px; padding-top: 8px;" colspan="3">${h(allergyText)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700;">Remarks</td>
                        <td style="padding: 2px 4px;">:</td>
                        <td style="padding: 2px 4px;" colspan="3">${h(remarksText)}</td>
                    </tr>
                </table>

                <div style="border: 2px solid #111827; text-align: center; padding: 6px 10px; font-size: 20px; font-weight: 800; margin: 12px 0;">
                    ${h(mealType || o.MEALTYPE || "")}
                </div>

                <div style="margin: 12px 0;">
                    ${itemsHtml}
                </div>

                <div style="text-align: center; font-size: 11px; font-weight: 800; letter-spacing: 0.5px; margin: 14px 0;">
                    ************** END OF ORDER **************
                </div>

                <table style="width: 100%; border-collapse: collapse;">
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700; width: 95px; vertical-align: top;">Remarks</td>
                        <td style="padding: 2px 4px; width: 10px; vertical-align: top;">:</td>
                        <td style="padding: 2px 4px; vertical-align: top;">${h(remarksText)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 2px 4px; font-weight: 700; vertical-align: top;">Ordered By</td>
                        <td style="padding: 2px 4px; vertical-align: top;">:</td>
                        <td style="padding: 2px 4px; vertical-align: top;">${h(orderedByFull)}</td>
                    </tr>
                </table>
            </div>
        </div>`;

    openPrintWindow(html);
}

function PrintItemSticker(id) {
    var o = globalData.find(function (x) { return x.ID == id; });
    if (!o) return;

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

    function cleanNote(val) {
        if (val == null) return "";
        var s = String(val).trim();
        if (!s || s === "-" || s.toLowerCase() === "none") return "";
        return s;
    }

    var patientName = cleanNote(o.PATIENTNAME || o.ORDERBY) || "-";
    var dob = o.DOB ? formatDateShort(o.DOB) : "-";
    var age = cleanNote(o.AGE) || "-";
    var mrn = cleanNote(o.MRN) || "-";
    var passportNo = cleanNote(o.PASSPORTNO) || "-";

    var rawIsolation = o.IS_ISOLATION !== undefined ? o.IS_ISOLATION : o.ISOLATION;
    var normIsolation = rawIsolation == null ? "" : String(rawIsolation).trim().toLowerCase();
    var isolation = "No";
    if (rawIsolation === 1 || rawIsolation === "1" || rawIsolation === true || normIsolation === "yes" || normIsolation === "true") {
        isolation = "Yes";
    } else if (rawIsolation === 0 || rawIsolation === "0" || rawIsolation === false || normIsolation === "" || normIsolation === "no" || normIsolation === "false") {
        isolation = "No";
    } else {
        isolation = String(rawIsolation).trim();
    }

    var dietType = cleanNote(o.DIETTYPE) || "-";
    var dietaryNotes = cleanNote(o.DIETARYNOTES) || "-";

    var medNote = cleanNote(o.MEDICALNOTES);
    var allergyNote = cleanNote(o.ALLERGENS);
    var combinedAllergies = [...new Set([medNote, allergyNote].filter(Boolean))];
    var allergyText = combinedAllergies.length > 0 ? combinedAllergies.join(", ") : "-";

    var remarksText = cleanNote(o.SPECIALINSTRUCTION) || "-";
    var isDenied = (o.ISDENIED == 1 || o.ISDENIED === true || o.STATUS === "Denied");
    var qtyStyle = isDenied ? "text-decoration: line-through; color: #dc2626;" : "color: #000;";
    var deniedHtml = isDenied
        ? `<div style="font-size: 11px; font-weight: 800; color: #dc2626; margin-top: 4px;">DENIED: ${h(o.DENIEDREASON || "No reason")}</div>`
        : "";

    var html = `
        <div style="border: 2.5px solid #1e293b; border-radius: 15px; padding: 20px; width: 380px;
                    margin: auto; font-family: 'Segoe UI', Tahoma, sans-serif; background: #fff; color: #111827;">

            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 10px;">
                <span style="font-size: 10px; font-weight: 800; color: #64748b; letter-spacing: 0.5px;">DIAL50 · ITEM STICKER</span>
                <span style="font-size: 12px; font-weight: 800; color: #0f172a;">#${h(o.ORDERID)}</span>
            </div>

            <div style="margin-bottom: 12px;">
                <h1 style="font-size: 22px; font-weight: 900; margin: 0; line-height: 1.2; ${qtyStyle}">
                    ${h(o.QUANTITY)}x ${h(o.ITEMNAME)}
                </h1>
                <div style="font-size: 13px; font-weight: 600; color: #475569; margin-top: 2px;">
                    ${h(o.MEALTYPE || "")}
                </div>
                ${deniedHtml}
            </div>

            <table style="width: 100%; border-collapse: collapse; font-size: 12px; line-height: 1.45; border-top: 1px dashed #cbd5e1; padding-top: 8px;">
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700; width: 88px;">Patient</td>
                    <td style="padding: 2px 4px; width: 8px;">:</td>
                    <td style="padding: 2px 4px; font-weight: 800;" colspan="3">${h(patientName)}</td>
                </tr>
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700;">Room</td>
                    <td style="padding: 2px 4px;">:</td>
                    <td style="padding: 2px 4px; font-weight: 700;">${h(o.ROOMNO || "-")}</td>
                    <td style="padding: 2px 4px; font-weight: 700; text-align: right;">MRN</td>
                    <td style="padding: 2px 4px;">: ${h(mrn)}</td>
                </tr>
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700;">DOB</td>
                    <td style="padding: 2px 4px;">:</td>
                    <td style="padding: 2px 4px;">${h(dob)}</td>
                    <td style="padding: 2px 4px; font-weight: 700; text-align: right;">Age</td>
                    <td style="padding: 2px 4px;">: ${h(age)}</td>
                </tr>
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700;">Passport No</td>
                    <td style="padding: 2px 4px;">:</td>
                    <td style="padding: 2px 4px;">${h(passportNo)}</td>
                    <td style="padding: 2px 4px; font-weight: 700; text-align: right;">Isolation</td>
                    <td style="padding: 2px 4px; font-weight: 700;">: ${h(isolation)}</td>
                </tr>
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700;">Diet Type</td>
                    <td style="padding: 2px 4px;">:</td>
                    <td style="padding: 2px 4px;" colspan="3">${h(dietType)}</td>
                </tr>
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700;">Dietary Notes</td>
                    <td style="padding: 2px 4px;">:</td>
                    <td style="padding: 2px 4px;" colspan="3">${h(dietaryNotes)}</td>
                </tr>
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700;">Allergies</td>
                    <td style="padding: 2px 4px;">:</td>
                    <td style="padding: 2px 4px; color: #b91c1c; font-weight: 700;" colspan="3">${h(allergyText)}</td>
                </tr>
                <tr>
                    <td style="padding: 2px 4px; font-weight: 700;">Remarks</td>
                    <td style="padding: 2px 4px;">:</td>
                    <td style="padding: 2px 4px;" colspan="3">${h(remarksText)}</td>
                </tr>
            </table>
        </div>`;

    openPrintWindow(html);
}

function getFormattedTimeDisplay(createdOn) {
    if (!createdOn) return "placed --";

    var orderDate;
    if (typeof createdOn === "string" && createdOn.indexOf("Date") !== -1) {
        var miliseconds = parseInt(createdOn.replace(/\/Date\((.*?)\)\//gi, "$1"));
        orderDate = new Date(miliseconds);
    } else {
        orderDate = new Date(createdOn);
    }
    if (isNaN(orderDate.getTime())) {
        return "placed --";
    }

    var now = new Date();
    var hours = orderDate.getHours();
    var minutes = orderDate.getMinutes();
    var ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    minutes = minutes < 10 ? '0' + minutes : minutes;
    var timeStr = hours + ':' + minutes + ' ' + ampm;
    var diffMs = (now - orderDate);
    if (diffMs < 0) diffMs = 0;

    var diffHrs = Math.floor(diffMs / 3600000);
    var diffMins = Math.round(((diffMs % 3600000) / 60000));

    var agoStr = "";
    if (diffHrs > 0) {
        agoStr += diffHrs + "h ";
    }
    agoStr += diffMins + "m ago";

    return `placed ${timeStr} · ${agoStr}`;
}
function openPrintWindow(content) {
    var w = 900;
    var h = 800;
    var left = (window.screen.width / 2) - (w / 2);
    var top = (window.screen.height / 2) - (h / 2);
    var printWindow = window.open('', '_blank',
        'width=' + w + ',height=' + h + ',top=' + top + ',left=' + left + ',toolbars=no,scrollbars=yes,status=no,resizable=yes');

    if (!printWindow) {
        alert("Browser blocked the print window. Please allow popups for this site.");
        return;
    }
    printWindow.document.write(`
        <html>
            <head>
                <title>Print Preview</title>
                <style>
                    @media print {
                        @page { margin: 0; }
                        body { margin: 1.6cm; }
                    }
                    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
                </style>
            </head>
            <body>
                ${content}
                <script>
                    window.onload = function() {
                        window.print();
                        window.onafterprint = function() {
                            window.close();
                        };
                    };
                </script>
            </body>
        </html>
    `);

    printWindow.document.close();
}

function resetStatusFilter() {
    currentStatusFilter = "all";
    $(".status-filter").removeClass("active");
    $(".status-filter[data-status='all']").addClass("active");
    $("#filter-notification").addClass("d-none");
    $(".filter-tabs-wrapper").removeClass("d-none");
    renderDashboard();
}

function toggleAccordion(el) {
    var $body = $(el).next(".accordion-body");
    if ($body.is(":visible")) {
        $body.slideUp(300);
    } else {
        $body.css("display", "grid").hide().slideDown(300);
    }
    $(el).find(".arrow").toggleClass("fa-chevron-down fa-chevron-up");
}




function createFeedbackCard(items) {
    var o = items[0];
    var rating = parseInt(o.RATING);
    var ratingText = "", ratingClass = "", ratingIcon = "";

    if (rating === 0) {
        ratingText = "UNSATISFIED"; ratingClass = "rating-low"; ratingIcon = '<i class="fas fa-frown me-2"></i>';
    } else if (rating === 1) {
        ratingText = "NEUTRAL"; ratingClass = "rating-mid"; ratingIcon = '<i class="fas fa-meh me-2"></i>';
    } else {
        ratingText = "SATISFIED"; ratingClass = "rating-high"; ratingIcon = '<i class="fas fa-smile me-2"></i>';
    }

    var itemsListHtml = items.map(item => `
        <div class="d-flex align-items-center mb-2">
            <span class="qty me-2" style="font-weight:700; color:#64748b;">${item.QUANTITY}x</span>
            <span class="item-name" style="font-size:16px; font-weight:600;">${item.ITEMNAME}</span>
        </div>
    `).join('');

    return `
    <div class="order-card feedback-card mb-4" id="feedback-card-${o.ORDERID}">
        <div class="order-card-header bg-white">
            <div class="d-flex gap-2 align-items-center">
                <span class="rating-badge ${ratingClass}">${ratingIcon} ${ratingText}</span>
                <span class="order-no-box">ORD-${o.ORDERID}</span>
                <span class="patient-info ms-1"><b>${o.PATIENTNAME || o.ORDERBY}</b></span>
                <span class="room-info">Room ${o.ROOMNO}</span>
            </div>
            <div class="text-muted" style="font-size:11px;">Delivered: ${o.DELIVEREDON || 'Today'}</div>
        </div>
        
        <div class="order-item-strip border-0 bg-white d-flex justify-content-between align-items-center">
            <div class="item-info-side">
                ${itemsListHtml}
                <div class="mt-2 text-muted" style="font-style: italic; font-size: 13px;">
                    "${o.FeedBack || 'No specific comments provided.'}"
                </div>
            </div>
            <div class="action-side">
                <!-- CONDITION: Only show button if rating is 0 (Unsatisfied) -->
                ${rating === 0 ? `
                    <button type="button" class="btn-acknowledge" onclick="ShowRemarkBox('${o.ORDERID}')">
                        Acknowledge
                    </button>
                ` : ''}
            </div>
        </div>

        <div class="remark-container" id="remark-area-${o.ORDERID}" style="display:none;">
            <label class="d-block mb-2 fw-bold text-dark" style="font-size:13px;">Resolution Remark:</label>
            <textarea class="txt-feedback-remark" id="input-remark-${o.ORDERID}" placeholder="Explain how this was resolved..."></textarea>
            <div class="d-flex gap-2">
                <button type="button" class="btn-save-remark" onclick="SubmitAcknowledgementByOrder('${o.ORDERID}')">Submit & Resolve</button>
                <button type="button" class="btn-cancel-remark" onclick="$('#remark-area-${o.ORDERID}').slideUp()">Cancel</button>
            </div>
        </div>
    </div>`;
}

function ShowRemarkBox(id) {
    $(".remark-container").slideUp();
    $(`#remark-area-${id}`).slideDown();
    $(`#input-remark-${id}`).focus();
}


function SubmitAcknowledgementByOrder(orderId) {
    var remark = $(`#input-remark-${orderId}`).val();
    if (remark.trim() === "") {
        alert("Please enter a remark.");
        return;
    }

    var userName = sessionStorage.getItem('NAME');
    var url = hurl + "Service/Service.aspx?Process=" + encodeURIComponent(Encrypt("ACKNOWLEDGEFEEDBACK")) +
        "&ORDERID=" + encodeURIComponent(Encrypt(orderId)) +
        "&REMARK=" + encodeURIComponent(Encrypt(remark)) +
        "&USER=" + encodeURIComponent(Encrypt(userName));

    $.ajax({
        url: url,
        type: "POST",
        success: function (res) {
            $(`#feedback-card-${orderId}`).fadeOut(300, function () {
                $('#LBLRequestResult').html('Feedback Acknowledged Successfully.');
                ShowModalPopUp('modalSuccess');

                setTimeout(function () {
                    HideModalPopUp('modalSuccess');
                }, 2000);

                globalData = globalData.filter(x => x.ORDERID.toString() !== orderId.toString());


                var feedbackBox = $("#total-feedback");
                var currentCount = parseInt(feedbackBox.text()) || 0;
                if (currentCount > 0) {
                    feedbackBox.text(currentCount - 1);
                }
                $(`#feedback-card-${orderId}`).fadeOut(400, function () {
                    $(this).remove();
                    renderDashboard();
                });
            });
        }
    });
}

function getStationRoleId() {
    return (sessionStorage.getItem('ROLE') || sessionStorage.getItem('ROLEID') || '0').toString();
}

function LoadNotifications() {
    var roleId = getStationRoleId();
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
    var roleId = getStationRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("MARKNOTIFICATIONASREAD")) +
        "&NOTIFICATIONID=" + encodeURIComponent(Encrypt(NotificationID)) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
    $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        timeout: 5000,
        success: function (res) {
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
    var roleId = getStationRoleId();
    var url = hurl + "Service/Service.aspx?Process=" +
        encodeURIComponent(Encrypt("GETUNREADNOTIFICATIONCOUNTS")) +
        "&ROLEID=" + encodeURIComponent(Encrypt(roleId));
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
    var roleId = getStationRoleId();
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

function ReloadStationData(btn) {
    if (btn && btn.classList.contains('spinning')) return;

    if (btn) btn.classList.add('spinning');

    try {
        if (currentTab === 'chefboard') {
            LoadChefCookingBoard();
        } else {
            LoadMyStation();
        }
        LoadNotifications();
        GetUnreadCount();
        ShowToast('Data refreshed', 'success');
    } catch (e) {
        console.error('[MyStation] Refresh error:', e);
        ShowToast('Failed to refresh', 'error');
    }

    setTimeout(function () {
        if (btn) btn.classList.remove('spinning');
    }, 900);
}