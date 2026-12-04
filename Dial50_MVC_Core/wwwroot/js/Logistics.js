if (!window.__logisticsScriptInitialized) {
    window.__logisticsScriptInitialized = true;

    var servicesData = [];
    var selectedTaskId = 0;
    var rating = 0;

    var PAGE_LIMIT = 10;

    var TASK_TYPES_CACHE_KEY = 'logisticsTaskTypesCache';
    var TASK_TYPES_CACHE_TS = 'logisticsTaskTypesCacheTs';
    var TASK_TYPES_TTL_MS = 10 * 60 * 1000;
    var SHOWN_SUCCESS_IDS_KEY = 'logisticsShownSuccessIds';
    var SHOWN_SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;

    function getShownSuccessIds() {
        try {
            var raw = JSON.parse(sessionStorage.getItem(SHOWN_SUCCESS_IDS_KEY) || '{}') || {};
            var now = Date.now();
            var cleaned = {};
            Object.keys(raw).forEach(function (k) {
                if (now - Number(raw[k] || 0) < SHOWN_SUCCESS_TTL_MS) {
                    cleaned[k] = raw[k];
                }
            });
            sessionStorage.setItem(SHOWN_SUCCESS_IDS_KEY, JSON.stringify(cleaned));
            return cleaned;
        } catch (e) {
            return {};
        }
    }

    function markSuccessIdShown(requestNo) {
        var key = String(requestNo || '').trim();
        if (!key) return;
        try {
            var map = getShownSuccessIds();
            map[key] = Date.now();
            sessionStorage.setItem(SHOWN_SUCCESS_IDS_KEY, JSON.stringify(map));
        } catch (e) { }
    }

    function wasSuccessIdShown(requestNo) {
        var key = String(requestNo || '').trim();
        if (!key) return false;
        var map = getShownSuccessIds();
        return !!map[key];
    }

    function markTaskSeenAcrossViews(requestNo) {
        var key = String(requestNo || '').trim();
        if (!key) return;
        markSuccessIdShown(key);
        try {
            var bed = (window.BedContext && typeof BedContext.taskBedId === 'function' && BedContext.taskBedId())
                || (window.BedContext && typeof BedContext.get === 'function' && BedContext.get().bedId)
                || 'unknown';
            sessionStorage.setItem('lastSeenTaskId_' + bed, key);
        } catch (e) { }
    }

    function pad(n) { return n < 10 ? "0" + n : "" + n; }

    function detectLogisticsServiceType(titleText) {
        var t = String(titleText || "").trim().toLowerCase();
        if (!t) return "generic";
        if (t.indexOf("guest pass") !== -1) return "guest_pass";
        if (t.indexOf("car") !== -1 || t.indexOf("entrance") !== -1) return "car_entrance";
        if (t.indexOf("valet") !== -1) return "valet";
        if (t.indexOf("wheelchair") !== -1 || t.indexOf("transport") !== -1) return "transport";
        return "generic";
    }

    function findLogisticsService(services, categoryText) {
        function normalize(value) {
            return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
        }

        var wanted = normalize(categoryText);
        if (!wanted) return null;

        var exact = services.find(function (item) {
            return normalize(item.CategoryDescription) === wanted;
        });
        if (exact) return exact;

        var wantedType = detectLogisticsServiceType(categoryText);
        if (wantedType !== "generic") {
            var sameType = services.filter(function (item) {
                return detectLogisticsServiceType(item.CategoryDescription) === wantedType;
            });
            if (sameType.length === 1) return sameType[0];
        }

        if (window.UnifiedAIChild && window.UnifiedAIChild.resolveRequestCategory) {
            return window.UnifiedAIChild.resolveRequestCategory(services, categoryText) || null;
        }

        return null;
    }

    function mapServiceTypeToProcess(serviceType) {
        if (serviceType === "car_entrance") return "REQUESTCAR";
        if (serviceType === "valet") return "REQUESTVALET";
        if (serviceType === "transport") return "REQUESTWHEELCHAIR";
        return "REQUESTWHEELCHAIR";
    }

    function setDefaultScheduleInputs(dateEl, timeEl) {
        var now = new Date();
        if (dateEl && !dateEl.value) {
            dateEl.value =
                now.getFullYear() + "-" +
                pad(now.getMonth() + 1) + "-" +
                pad(now.getDate());
        }
        if (timeEl && !timeEl.value) {
            timeEl.value = pad(now.getHours()) + ":" + pad(now.getMinutes());
        }
    }

    function forceDefaultScheduleInputs(dateEl, timeEl) {
        var now = new Date();
        if (dateEl) {
            dateEl.value =
                now.getFullYear() + "-" +
                pad(now.getMonth() + 1) + "-" +
                pad(now.getDate());
        }
        if (timeEl) {
            timeEl.value = pad(now.getHours()) + ":" + pad(now.getMinutes());
        }
    }

    function extractActionFieldMap(action) {
        var map = {};
        if (!action || !Array.isArray(action.fields)) return map;
        action.fields.forEach(function (f) {
            if (!f || !f.label) return;
            var key = String(f.label).trim().toLowerCase();
            map[key] = f.value == null ? "" : String(f.value).trim();
        });
        return map;
    }

    function pickActionValue(action, fieldMap, keys, labelPatterns) {
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (action && action[k] != null && String(action[k]).trim() !== "") {
                return String(action[k]).trim();
            }
        }
        if (fieldMap && labelPatterns && labelPatterns.length) {
            var fieldKeys = Object.keys(fieldMap);
            for (var j = 0; j < fieldKeys.length; j++) {
                var fk = fieldKeys[j];
                for (var p = 0; p < labelPatterns.length; p++) {
                    if (fk.indexOf(labelPatterns[p]) !== -1 && fieldMap[fk] !== "") {
                        return fieldMap[fk];
                    }
                }
            }
        }
        return "";
    }

    function setInputValueWithEvents(el, val) {
        if (!el) return;
        el.value = String(val == null ? "" : val);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function setSelectValueWithEvents(selectEl, val) {
        if (!selectEl || !val) return;
        var wanted = String(val).trim().toLowerCase();
        var options = Array.from(selectEl.options || []);
        var match = options.find(function (opt) {
            return String(opt.value).trim().toLowerCase() === wanted
                || String(opt.textContent).trim().toLowerCase() === wanted;
        }) || options.find(function (opt) {
            return String(opt.value).trim().toLowerCase().indexOf(wanted) !== -1
                || String(opt.textContent).trim().toLowerCase().indexOf(wanted) !== -1;
        });
        if (match) {
            selectEl.value = match.value;
        } else {
            var opt = document.createElement("option");
            opt.value = String(val).trim();
            opt.textContent = String(val).trim();
            selectEl.appendChild(opt);
            selectEl.value = opt.value;
        }
        selectEl.dispatchEvent(new Event("input", { bubbles: true }));
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function GetTaskTypes() {
        try {
            var cached = sessionStorage.getItem(TASK_TYPES_CACHE_KEY);
            var ts = parseInt(sessionStorage.getItem(TASK_TYPES_CACHE_TS) || '0', 10);

            if (cached && ts && (Date.now() - ts) < TASK_TYPES_TTL_MS) {
                return $.Deferred().resolve(JSON.parse(cached)).promise();
            }
        } catch (e) { }

        if (window.__taskTypesRequest) {
            var deferred = $.Deferred();
            window.__taskTypesRequest.then(function (data) {
                try {
                    sessionStorage.setItem(TASK_TYPES_CACHE_KEY, JSON.stringify(data));
                    sessionStorage.setItem(TASK_TYPES_CACHE_TS, String(Date.now()));
                } catch (e) { }
                deferred.resolve(data);
            });
            return deferred.promise();
        }

        return $.ajax({
            url: '/Logistics/GetTaskTypes',
            type: 'GET'
        }).done(function (data) {
            try {
                sessionStorage.setItem(TASK_TYPES_CACHE_KEY, JSON.stringify(data));
                sessionStorage.setItem(TASK_TYPES_CACHE_TS, String(Date.now()));
            } catch (e) { }
        });
    }

    var taskTypesPromise = GetTaskTypes();

    function renderServiceCards(container, data) {
        servicesData = (data || []).filter(function (service) {
            return service.CategoryDescription &&
                service.CategoryDescription.trim() !== '' &&
                service.CategoryDescription !== 'null';
        });

        var frag = document.createDocumentFragment();

        servicesData.forEach(function (service) {
            var card = document.createElement("div");
            card.className = "service-card";
            card.dataset.categoryId = service.CategoryId;

            var titleText = String(service.CategoryDescription).trim();
            var serviceType = detectLogisticsServiceType(titleText);
            card.dataset.serviceType = serviceType;

            if (serviceType === "guest_pass") {
                card.setAttribute("data-action", "guest-pass");
            }

            card.innerHTML =
                '<div class="icon-box">' +
                '<img src="/' + service.CategoryImage + '" alt="" loading="lazy" decoding="async">' +
                '</div>' +
                '<div class="service-title">' + service.CategoryDescription + '</div>';

            card.addEventListener("click", function (e) {
                if (serviceType === "guest_pass") {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();

                    if (typeof window.openGuestPassModal === "function") {
                        window.openGuestPassModal();
                    }
                    return;
                }

                openModal(service.CategoryId);
            });

            frag.appendChild(card);
        });

        container.innerHTML = '';
        container.appendChild(frag);
    }

    function configureLogisticsModalFields(serviceType) {
        var hdnType = document.getElementById("hdnLogisticsType");
        if (hdnType) hdnType.value = serviceType || "generic";

        var scheduleRow = document.getElementById("logisticsScheduleRow");
        var vehicleFields = document.getElementById("vehicleServiceFields");
        var transportFields = document.getElementById("transportServiceFields");
        var pickupLabel = document.getElementById("pickupLocationLabel");
        var pickupSelect = document.getElementById("pickupLocationInput");
        var remarksLabel = document.getElementById("modalRemarksLabel");
        var remarksInput = document.getElementById("modalRemarks");

        forceDefaultScheduleInputs(
            document.getElementById("logisticsDateInput"),
            document.getElementById("logisticsTimeInput")
        );

        if (vehicleFields) vehicleFields.style.display = "none";
        if (transportFields) transportFields.style.display = "none";
        if (scheduleRow) scheduleRow.style.display = "block";

        if (serviceType === "car_entrance") {
            if (vehicleFields) vehicleFields.style.display = "block";
            if (pickupLabel) pickupLabel.innerHTML = 'ENTRANCE / PICKUP POINT <span>*</span>';
            if (pickupSelect) pickupSelect.value = "Main Entrance";
            if (remarksLabel) remarksLabel.textContent = "Special Instructions (Optional)";
            if (remarksInput) remarksInput.placeholder = "e.g. Luggage assistance, companion waiting";
        } else if (serviceType === "valet") {
            if (vehicleFields) vehicleFields.style.display = "block";
            if (pickupLabel) pickupLabel.innerHTML = 'VALET LOCATION <span>*</span>';
            if (pickupSelect) pickupSelect.value = "Valet Bay";
            if (remarksLabel) remarksLabel.textContent = "Valet Instructions (Optional)";
            if (remarksInput) remarksInput.placeholder = "e.g. Ticket number, pickup or drop-off details";
        } else if (serviceType === "transport") {
            if (transportFields) transportFields.style.display = "block";
            if (remarksLabel) remarksLabel.textContent = "Special Instructions (Optional)";
            if (remarksInput) remarksInput.placeholder = "e.g. Oxygen cylinder, IV stand, companion accompanying";
        } else {
            if (remarksLabel) remarksLabel.textContent = "Additional Details";
            if (remarksInput) remarksInput.placeholder = "Enter additional details";
        }
    }

    function resetLogisticsModalFields() {
        var ids = [
            "vehicleNumberInput",
            "vehicleContactInput",
            "transportDestinationInput",
            "transportReasonInput",
            "modalRemarks"
        ];
        ids.forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.value = "";
        });
        var pickupSelect = document.getElementById("pickupLocationInput");
        if (pickupSelect) pickupSelect.selectedIndex = 0;
    }

    function collectAndValidateLogisticsForm(serviceType, isAiAction) {
        var dateEl = document.getElementById("logisticsDateInput");
        var timeEl = document.getElementById("logisticsTimeInput");
        var remarksEl = document.getElementById("modalRemarks");

        if (isAiAction) {
            setDefaultScheduleInputs(dateEl, timeEl);
        }

        var requestDate = dateEl ? dateEl.value.trim() : "";
        var requestTime = timeEl ? timeEl.value.trim() : "";
        var remarks = remarksEl ? remarksEl.value.trim() : "";

        var vehicleNumber = "";
        var pickupLocation = "";
        var contactNo = "";
        var destination = "";
        var reason = "";

        if (serviceType === "car_entrance" || serviceType === "valet") {
            var vehicleEl = document.getElementById("vehicleNumberInput");
            var locationEl = document.getElementById("pickupLocationInput");
            var contactEl = document.getElementById("vehicleContactInput");

            vehicleNumber = vehicleEl ? vehicleEl.value.trim() : "";
            pickupLocation = locationEl ? locationEl.value.trim() : "";
            contactNo = contactEl ? contactEl.value.trim() : "";

            if (!isAiAction) {
                if (!requestDate || !requestTime) {
                    alert("Please select request date and time.");
                    return null;
                }
                if (!vehicleNumber) {
                    alert("Please enter your license plate or vehicle model.");
                    if (vehicleEl) vehicleEl.focus();
                    return null;
                }
                if (!contactNo) {
                    alert("Please enter a contact phone number.");
                    if (contactEl) contactEl.focus();
                    return null;
                }
            }
        } else if (serviceType === "transport") {
            var destEl = document.getElementById("transportDestinationInput");
            var reasonEl = document.getElementById("transportReasonInput");

            destination = destEl ? destEl.value.trim() : "";
            reason = reasonEl ? reasonEl.value.trim() : "";

            if (!isAiAction) {
                if (!requestDate || !requestTime) {
                    alert("Please select request date and time.");
                    return null;
                }
                if (!destination) {
                    alert("Please enter the destination within the hospital.");
                    if (destEl) destEl.focus();
                    return null;
                }
                if (!reason) {
                    alert("Please enter the reason for transport.");
                    if (reasonEl) reasonEl.focus();
                    return null;
                }
            }
        }

        return {
            Process: mapServiceTypeToProcess(serviceType),
            RequestDate: requestDate,
            RequestTime: requestTime,
            VehicleNumber: vehicleNumber,
            PickupLocation: pickupLocation,
            ContactNo: contactNo,
            Destination: destination,
            Reason: reason,
            Remarks: remarks
        };
    }

    function openModal(id) {
        var modal = document.getElementById("modalOverlay");
        var modalTitle = document.getElementById("modalTitle");
        var modalIcon = document.getElementById("modalIcon");

        var service = servicesData.find(function (s) { return String(s.CategoryId) === String(id); });
        if (!service) return;

        resetLogisticsModalFields();
        var serviceType = detectLogisticsServiceType(service.CategoryDescription);
        configureLogisticsModalFields(serviceType);

        if (modalTitle) modalTitle.textContent = service.CategoryDescription;
        if (modalIcon) modalIcon.src = "/" + service.CategoryImage;
        $("#hdnTaskTypeId").val(service.CategoryId);

        if (modal) modal.style.display = "flex";
    }

    function closeModal() {
        var modal = document.getElementById("modalOverlay");
        if (modal) modal.style.display = "none";
        resetLogisticsModalFields();
    }

    document.addEventListener("DOMContentLoaded", function () {
        closeSuccessModal();
        hideRequestLoading();

        var container = document.getElementById("servicesContainer");
        var modal = document.getElementById("modalOverlay");
        var modalSubmit = document.getElementById("modalSubmit");

        if (container) {
            taskTypesPromise.done(function (data) {
                renderServiceCards(container, data);
            });
        }

        if (modal) {
            modal.addEventListener("click", function (e) {
                if (e.target === modal) closeModal();
            });
        }

        if (modalSubmit) {
            var freshBtn = modalSubmit.cloneNode(true);
            modalSubmit.parentNode.replaceChild(freshBtn, modalSubmit);

            freshBtn.addEventListener("click", function () {
                if (freshBtn.disabled) return;

                var categoryId = $("#hdnTaskTypeId").val();
                var serviceType = $("#hdnLogisticsType").val() || "generic";
                var quantity = parseInt($("#txtQuantity").val() || "1", 10) || 1;
                var isAiAction = !!window.__unifiedAIRequestAction;

                if (!categoryId) {
                    if (isAiAction && window.UnifiedAIChild) {
                        window.UnifiedAIChild.respond(window.__unifiedAIRequestAction, false, null, "Please select a service.");
                        window.__unifiedAIRequestAction = null;
                        return;
                    }
                    alert("Please select a service.");
                    return;
                }

                var formData = collectAndValidateLogisticsForm(serviceType, isAiAction);
                if (!formData) return;

                var bedNo = (BedContext.get().bedId) || "";

                if (!bedNo) {
                    if (isAiAction && window.UnifiedAIChild) {
                        window.UnifiedAIChild.respond(window.__unifiedAIRequestAction, false, null, "Room information is missing.");
                        window.__unifiedAIRequestAction = null;
                        return;
                    }
                    alert("Room information is missing. Please scan the QR code again.");
                    return;
                }

                freshBtn.disabled = true;
                showRequestLoading();

                $.ajax({
                    url: "/Logistics/CreateLogRequest",
                    type: "POST",
                    contentType: "application/json",
                    dataType: "json",
                    data: JSON.stringify({
                        Process: formData.Process,
                        BedNo: bedNo,
                        CategoryId: String(categoryId),
                        RequestDate: formData.RequestDate,
                        RequestTime: formData.RequestTime,
                        VehicleNumber: formData.VehicleNumber,
                        PickupLocation: formData.PickupLocation,
                        ContactNo: formData.ContactNo,
                        Destination: formData.Destination,
                        Reason: formData.Reason,
                        Remarks: formData.Remarks,
                        Quantity: quantity
                    })
                })
                    .done(function (res) {
                        if (!res || !res.success) {
                            hideRequestLoading();
                            if (window.__unifiedAIRequestAction && window.UnifiedAIChild) {
                                window.UnifiedAIChild.respond(window.__unifiedAIRequestAction, false, null, (res && res.message) || "Request failed.");
                                window.__unifiedAIRequestAction = null;
                            }
                            alert("Failed: " + ((res && res.message) || "Unknown error"));
                            return;
                        }

                        if (window.__unifiedAIRequestAction && window.UnifiedAIChild) {
                            window.UnifiedAIChild.respond(window.__unifiedAIRequestAction, true, { requestNo: res.requestNo || null });
                            window.__unifiedAIRequestAction = null;
                        }

                        if (res.requestNo) {
                            markTaskSeenAcrossViews(res.requestNo);
                        }

                        closeModal();

                        fetchTasks().then(function (rows) {
                            successRequests = groupAllByRequestId(rows);
                            successIndex = 0;

                            if (res.requestNo) {
                                var index = successRequests.findIndex(function (request) {
                                    return String(request.RequestId) === String(res.requestNo);
                                });

                                if (index >= 0) {
                                    successIndex = index;
                                }
                            }

                            if (!successRequests.length) {
                                successRequests = [{
                                    RequestId: res.requestNo || "",
                                    TaskName: res.category || "",
                                    PorterName: "",
                                    Status: "PENDING",
                                    Eta: "-"
                                }];
                                successIndex = 0;
                            }

                            paintRequest();
                            loadTasks();
                            hideRequestLoading();

                            var successOverlay = document.getElementById("requestSuccessScreen");
                            if (successOverlay) {
                                successOverlay.classList.add("show");
                                document.body.style.overflow = "hidden";
                            }
                        }).catch(function (error) {
                            hideRequestLoading();
                            console.error("Error loading latest request data:", error);
                            var successOverlay = document.getElementById("requestSuccessScreen");
                            if (successOverlay) {
                                successRequests = [{
                                    RequestId: res.requestNo || "",
                                    TaskName: res.category || "",
                                    PorterName: "",
                                    Status: "PENDING",
                                    Eta: "-"
                                }];
                                successIndex = 0;
                                paintRequest();
                                successOverlay.classList.add("show");
                                document.body.style.overflow = "hidden";
                            }
                        });
                    })
                    .fail(function (xhr) {
                        hideRequestLoading();
                        if (window.__unifiedAIRequestAction && window.UnifiedAIChild) {
                            window.UnifiedAIChild.respond(window.__unifiedAIRequestAction, false, null, "Request failed with HTTP " + xhr.status + ".");
                            window.__unifiedAIRequestAction = null;
                        }

                        alert("Error: " + xhr.status + " " + xhr.statusText);
                    })
                    .always(function () {
                        freshBtn.disabled = false;
                    });
            });
        }

        loadTasks();

        document.querySelectorAll(".star").forEach(function (star) {
            star.onclick = function () {
                rating = this.getAttribute("data");
                document.querySelectorAll(".star").forEach(function (s) { s.classList.remove("active"); });
                for (var i = 0; i < rating; i++) {
                    document.querySelectorAll(".star")[i].classList.add("active");
                }
            };
        });
    });

    window.addEventListener("pageshow", function () {
        closeSuccessModal();
        hideRequestLoading();
    });

    function renderTasks(data) {
        if (!Array.isArray(data)) data = [];

        data.sort(function (a, b) {
            var aId = Number(a.taskId ?? a.TaskId ?? a.RequestNo ?? 0) || 0;
            var bId = Number(b.taskId ?? b.TaskId ?? b.RequestNo ?? 0) || 0;
            return bId - aId;
        });

        var activeHTML = "";
        var completedHTML = "";
        var activeCount = 0;
        var completedCount = 0;

        data.forEach(function (t) {
            if (!t) return;

            var rawStatus = String(
                t.status ?? t.Status ??
                t.requestStatus ?? t.RequestStatus ??
                t.REQUESTSTATUS ?? ""
            ).trim();

            var status = rawStatus.toLowerCase();

            var taskId = t.taskId ?? t.TaskId ?? t.RequestNo ?? t.requestId ?? "";
            var categoryName = t.taskName ?? t.TaskName ?? t.CategoryName ?? "";
            var porterName = t.porterName ?? t.PorterName ?? "";
            var fromRoom = t.fromRoom ?? t.FromRoom ?? t.FROM ?? "";
            var requestDate = t.requestDate ?? t.RequestDate ?? "";
            var serviceType = t.service ?? t.Service ?? "";

            var displayDate = "";
            if (requestDate) {
                var d = new Date(requestDate);
                if (!isNaN(d)) {
                    displayDate = d.toLocaleDateString("en-US", {
                        month: "short", day: "2-digit", year: "numeric"
                    }) + " " + d.toLocaleTimeString("en-US", {
                        hour: "2-digit", minute: "2-digit"
                    });
                }
            }

            var displayStatus = "PENDING";
            var pillClass = "pill-pending";

            switch (status) {
                case "pending":
                case "placed":
                    displayStatus = "PENDING";
                    pillClass = "pill-pending";
                    break;
                case "accepted":
                    displayStatus = "PENDING";
                    pillClass = "pill-assigned";
                    break;
                case "ready":
                    displayStatus = "READY";
                    pillClass = "pill-assigned";
                    break;
                case "assigned":
                    displayStatus = "ASSIGNED";
                    pillClass = "pill-assigned";
                    break;
                case "in-progress":
                case "inprogress":
                case "in progress":
                    displayStatus = "IN-PROGRESS";
                    pillClass = "pill-inprogress";
                    break;
                case "executed":
                    displayStatus = "EXECUTED";
                    pillClass = "pill-inprogress";
                    break;
                case "completed":
                    displayStatus = "COMPLETED";
                    pillClass = "pill-completed";
                    break;
                case "delivered":
                    displayStatus = "DELIVERED";
                    pillClass = "pill-completed";
                    break;
                case "cancelled":
                case "canceled":
                    displayStatus = "CANCELLED";
                    pillClass = "pill-cancelled";
                    break;
                case "onhold":
                case "on hold":
                    displayStatus = "ONHOLD";
                    pillClass = "pill-assigned";
                    break;
                default:
                    displayStatus = rawStatus ? rawStatus.toUpperCase() : "PENDING";
                    pillClass = "pill-pending";
            }

            var porterDisplay = porterName && porterName.trim() !== ""
                ? porterName
                : "Not assigned";

            var porterClass = porterName && porterName.trim() !== "" ? "" : "muted";
            var hasPorter = porterName && porterName.trim() !== "" ? "1" : "0";

            var card =
                '<div class="task-card" onclick="handleActive(\'' + status + '\',\'' + taskId + '\',\'' + hasPorter + '\',\'' + serviceType + '\')">' +
                '<div class="task-card__head">' +
                '<div class="task-card__title">' + categoryName + '</div>' +
                '<span class="status-pill ' + pillClass + '">' + displayStatus + '</span>' +
                '</div>' +
                '<div class="task-card__row">' +
                '<span class="task-card__label">From Room</span>' +
                '<span class="task-card__value">' + fromRoom + '</span>' +
                '</div>' +
                '<div class="task-card__row">' +
                '<span class="task-card__label">Porter</span>' +
                '<span class="task-card__value ' + porterClass + '">' + porterDisplay + '</span>' +
                '</div>' +
                '<div class="task-card__foot">' +
                '<span class="task-card__id">REQ-' + taskId + '</span>' +
                '<span class="task-card__date">' + displayDate + '</span>' +
                '</div>' +
                '</div>';

            var isCompleted = (status === "completed"
                || status === "delivered"
                || status === "cancelled"
                || status === "canceled");

            if (isCompleted) {
                completedCount++;
                if (completedCount <= PAGE_LIMIT) {
                    completedHTML += card;
                }
            } else {
                activeCount++;
                if (activeCount <= PAGE_LIMIT) {
                    activeHTML += card;
                }
            }
        });

        var activeMore = activeCount > PAGE_LIMIT ? '+' + (activeCount - PAGE_LIMIT) + ' more' : '';
        var completedMore = completedCount > PAGE_LIMIT ? '+' + (completedCount - PAGE_LIMIT) + ' more' : '';

        var activeEl = document.getElementById("activeList");
        var completedEl = document.getElementById("completedList");
        var activeMoreEl = document.getElementById("activeMore");
        var completedMoreEl = document.getElementById("completedMore");

        if (activeEl) activeEl.innerHTML = activeHTML;
        if (completedEl) completedEl.innerHTML = completedHTML;
        if (activeMoreEl) activeMoreEl.textContent = activeMore;
        if (completedMoreEl) completedMoreEl.textContent = completedMore;
    }

    function handleActive(status, id, hasPorter, serviceType) {
        if (hasPorter !== "1") {
            if (typeof window.showToast === "function") {
                window.showToast("Porter not assigned yet");
            }
            return;
        }

        var bedId = BedContext.get().bedId;
        if (!bedId) {
            if (typeof window.showToast === "function") {
                window.showToast("Session expired. Please scan the QR again.");
            }
            return;
        }

        var orderId = id;
        var svc = String(serviceType || '').toUpperCase().trim();

        if (svc.indexOf('FOOD') !== -1) {
            BedContext.go('FoodDining/OrderSuccess', { orderIds: orderId });
        } else {
            BedContext.go('Tracking', { RequestID: orderId });
        }
    }

    function toggleCompleted(id) {
        var el = document.getElementById("detail_" + id);
        if (!el) return;
        el.style.display = el.style.display === "block" ? "none" : "block";
    }

    function openFeedback(id) {
        selectedTaskId = id;
        var fb = document.getElementById("feedbackModal");
        if (fb) fb.style.display = "flex";
    }

    function submitFeedback() {
        var remarks = (document.getElementById("remarks") || {}).value || "";

        fetch('/MyRequests/SubmitRating', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                RequestNo: selectedTaskId,
                Rating: rating,
                Remarks: remarks
            })
        })
            .then(function () {
                if (typeof window.showToast === "function") {
                    window.showToast("Thanks for your valuable feedback");
                }
                var fb = document.getElementById("feedbackModal");
                if (fb) fb.style.display = "none";
                loadTasks();
            });
    }

    function loadTasks() {
        var bedId = encodeURIComponent(BedContext.get().bedId || "");
        var bedNumber = encodeURIComponent(BedContext.get().roomBed || "");

        return fetch(
            "/MyRequests/GetTasks?BedId=" + bedId + "&BedNumber=" + bedNumber
        )
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("Failed to load tasks: " + res.status);
                }
                return res.json();
            })
            .then(function (data) {
                if (!Array.isArray(data)) data = [];
                window.allTasks = data;
                renderTasks(data);
                if (typeof updateSectionVisibility === "function") {
                    updateSectionVisibility();
                }
                return data;
            });
    }

    var successRequests = [];
    var successIndex = 0;

    function getBedId() {
        return BedContext.get().bedId || '';
    }

    function getBedNumber() {
        return BedContext.get().roomBed || '';
    }

    function getField(obj, camel, pascal) {
        if (!obj) return '';
        if (obj[camel] !== undefined && obj[camel] !== null) return obj[camel];
        if (obj[pascal] !== undefined && obj[pascal] !== null) return obj[pascal];
        return '';
    }

    function getTaskId(r) {
        return String(
            getField(r, 'taskId', 'TaskId') ||
            getField(r, 'requestId', 'RequestId') ||
            ''
        ).trim();
    }

    function getTaskName(r) {
        return String(getField(r, 'taskName', 'TaskName') || '').trim();
    }

    function getPorterName(r) {
        return String(getField(r, 'porterName', 'PorterName') || '').trim();
    }

    function getStatus(r) {
        return String(getField(r, 'status', 'Status') || '').trim().toUpperCase();
    }

    function getEta(r) {
        return String(
            getField(r, 'eta', 'Eta') ||
            getField(r, 'ETA', 'ETA') ||
            ''
        ).trim();
    }

    function statusColorFor(status) {
        switch ((status || '').toUpperCase()) {
            case 'READY':
            case 'ACCEPTED':
            case 'ASSIGNED':
                return '#3b82f6';
            case 'IN-PROGRESS':
            case 'INPROGRESS':
            case 'EXECUTED':
                return '#3b82f6';
            case 'COMPLETED':
            case 'DELIVERED':
                return '#10b981';
            case 'CANCELLED':
            case 'CANCELED':
                return '#ef4444';
            case 'ONHOLD':
                return '#f59e0b';
            default:
                return '#00a86b';
        }
    }

    function resolveEta(rawEta, porterName) {
        var eta = String(rawEta || '').trim();
        if (eta && eta !== '-') return eta;
        var hasPorter = porterName && porterName.trim() !== '';
        if (hasPorter) return '5 Mins';
        return '-';
    }

    function fetchTasks() {
        var bedId = encodeURIComponent(getBedId());
        var bedNumber = encodeURIComponent(getBedNumber());
        var url = '/Logistics/GetTasks?BedId=' + bedId + '&BedNumber=' + bedNumber;

        return $.ajax({
            url: url,
            type: 'GET',
            dataType: 'json'
        })
            .then(function (data) {
                return Array.isArray(data) ? data : [];
            })
            .catch(function () {
                return [];
            });
    }

    function groupAllByRequestId(rows) {
        var map = {};
        var order = [];

        rows.forEach(function (r) {
            var id = getTaskId(r);
            if (!id) return;

            if (!map[id]) {
                map[id] = {
                    RequestId: id,
                    TaskNames: [],
                    PorterName: '',
                    Status: 'PENDING',
                    Eta: '',
                    FromRoom: getField(r, 'fromRoom', 'FromRoom'),
                    Service: getField(r, 'service', 'Service'),
                    RequestDate: getField(r, 'requestDate', 'RequestDate')
                };
                order.push(id);
            }

            var taskName = getTaskName(r);
            if (taskName && map[id].TaskNames.indexOf(taskName) === -1) {
                map[id].TaskNames.push(taskName);
            }

            var porter = getPorterName(r);
            if (!map[id].PorterName && porter !== '') {
                map[id].PorterName = porter;
            }

            var rowStatus = getStatus(r);
            var curStatus = String(map[id].Status || '').toUpperCase();

            var priority = {
                'PENDING': 1,
                'READY': 2,
                'ACCEPTED': 2,
                'ASSIGNED': 3,
                'IN-PROGRESS': 4,
                'INPROGRESS': 4,
                'EXECUTED': 5,
                'DELIVERED': 5,
                'COMPLETED': 6,
                'CANCELLED': 7,
                'CANCELED': 7,
                'ONHOLD': 8
            };

            if ((priority[rowStatus] || 1) > (priority[curStatus] || 1)) {
                map[id].Status = rowStatus;
            }

            var eta = getEta(r);
            if (eta && (!map[id].Eta || map[id].Eta === '' || map[id].Eta === '-')) {
                map[id].Eta = eta;
            }
        });

        return order.map(function (id) {
            var g = map[id];
            g.TaskName = g.TaskNames.join(', ');
            delete g.TaskNames;
            g.Eta = resolveEta(g.Eta, g.PorterName);
            return g;
        });
    }

    function paintRequest() {
        if (!successRequests.length) {
            successRequests = [{
                RequestId: '',
                TaskName: '',
                PorterName: '',
                Status: 'PENDING',
                Eta: '-'
            }];
            successIndex = 0;
        }

        if (successIndex < 0) successIndex = 0;
        if (successIndex > successRequests.length - 1) successIndex = successRequests.length - 1;

        var req = successRequests[successIndex];
        var porter = (req.PorterName || '').trim();

        var reqIdEl = document.getElementById('successReqId');
        var staffEl = document.getElementById('successStaffName');
        var taskEl = document.getElementById('successTaskName');
        var etaEl = document.getElementById('successEta');
        var statEl = document.getElementById('successStatus');

        if (reqIdEl) reqIdEl.textContent = req.RequestId ? '#' + req.RequestId : '#-';
        if (staffEl) staffEl.textContent = porter ? porter.toUpperCase() : 'will be';
        if (taskEl) taskEl.textContent = req.TaskName || '-';
        if (etaEl) etaEl.textContent = req.Eta || '-';

        if (statEl) {
            statEl.textContent = (req.Status || 'PENDING').toUpperCase();
            statEl.style.color = statusColorFor(req.Status);
        }

        var dotsEl = document.getElementById('dotsContainer');
        if (dotsEl) {
            var total = successRequests.length;
            var maxDots = 7;

            if (total <= maxDots) {
                dotsEl.innerHTML = successRequests.map(function (r, i) {
                    return '<span class="dot' + (i === successIndex ? ' active' : '') +
                        '" onclick="goToRequestIndex(' + i + ')"></span>';
                }).join('');
            } else {
                var half = Math.floor(maxDots / 2);
                var start = successIndex - half;
                var end = successIndex + half;

                if (start < 0) { start = 0; end = maxDots - 1; }
                if (end > total - 1) { end = total - 1; start = total - maxDots; }

                var html = '';

                if (start > 0) {
                    html += '<span class="dot" onclick="goToRequestIndex(0)"></span>';
                    if (start > 1) html += '<span class="dot-gap">…</span>';
                }

                for (var i = start; i <= end; i++) {
                    html += '<span class="dot' + (i === successIndex ? ' active' : '') +
                        '" onclick="goToRequestIndex(' + i + ')"></span>';
                }

                if (end < total - 1) {
                    if (end < total - 2) html += '<span class="dot-gap">…</span>';
                    html += '<span class="dot" onclick="goToRequestIndex(' + (total - 1) + ')"></span>';
                }

                dotsEl.innerHTML = html;
            }
        }

        var prevEl = document.getElementById('btnPrevRequest');
        var nextEl = document.getElementById('btnNextRequest');

        if (prevEl) {
            if (successIndex === 0) prevEl.classList.add('disabled');
            else prevEl.classList.remove('disabled');
        }

        if (nextEl) {
            if (successIndex === successRequests.length - 1) nextEl.classList.add('disabled');
            else nextEl.classList.remove('disabled');
        }
    }

    function goToRequestIndex(i) {
        if (i < 0 || i > successRequests.length - 1) return;
        successIndex = i;
        paintRequest();
    }

    function prevRequest() {
        if (successIndex <= 0) return;
        successIndex--;
        paintRequest();
    }

    function nextRequest() {
        if (successIndex >= successRequests.length - 1) return;
        successIndex++;
        paintRequest();
    }

    function showSuccessModal(requestNo) {
        var overlay = document.getElementById('requestSuccessScreen');
        if (!overlay) return;
        if (overlay.classList.contains('show')) return;

        var key = String(requestNo || '').trim();
        if (key && wasSuccessIdShown(key)) {
            return;
        }

        fetchTasks().then(function (rows) {
            successRequests = groupAllByRequestId(rows);

            var targetId = key;
            if (!targetId && successRequests.length) {
                targetId = String(successRequests[0].RequestId || '').trim();
            }

            if (targetId && wasSuccessIdShown(targetId)) {
                return;
            }

            if (targetId) {
                markTaskSeenAcrossViews(targetId);
            }

            overlay.classList.add('show');
            document.body.style.overflow = 'hidden';

            if (!successRequests.length) {
                successRequests = [{
                    RequestId: targetId,
                    TaskName: '',
                    PorterName: '',
                    Status: 'PENDING',
                    Eta: '-'
                }];
                successIndex = 0;
            } else {
                successIndex = 0;
                if (targetId) {
                    for (var i = 0; i < successRequests.length; i++) {
                        if (String(successRequests[i].RequestId) === targetId) {
                            successIndex = i;
                            break;
                        }
                    }
                }
            }

            paintRequest();
        });
    }

    function showRequestLoading() {
        var loadingScreen = document.getElementById("requestLoadingScreen");
        if (loadingScreen) {
            loadingScreen.classList.add("show");
            document.body.style.overflow = "hidden";
        }
    }

    function hideRequestLoading() {
        var loadingScreen = document.getElementById("requestLoadingScreen");
        if (loadingScreen) {
            loadingScreen.classList.remove("show");
            document.body.style.overflow = "";
        }
    }

    function closeSuccessModal() {
        var overlay = document.getElementById('requestSuccessScreen');
        if (overlay) {
            overlay.classList.remove('show');
            document.body.style.overflow = '';
        }
    }

    function goToTracking() {
        var req = successRequests[successIndex] || {};
        if (!req.RequestId) return;
        markTaskSeenAcrossViews(req.RequestId);
        closeSuccessModal();
        BedContext.go('Tracking', { RequestID: req.RequestId });
    }

    window.closeModal = closeModal;
    window.openModal = openModal;
    window.showSuccessModal = showSuccessModal;
    window.closeSuccessModal = closeSuccessModal;
    window.goToTracking = goToTracking;
    window.prevRequest = prevRequest;
    window.nextRequest = nextRequest;
    window.goToRequestIndex = goToRequestIndex;
    window.handleActive = handleActive;
    window.toggleCompleted = toggleCompleted;
    window.openFeedback = openFeedback;
    window.submitFeedback = submitFeedback;

    window.DailCareRedirect = function (RedirectURL) {
        if (window.UnifiedAIChild) {
            window.UnifiedAIChild.navigate(RedirectURL);
        } else {
            window.location.href = RedirectURL;
        }
    };

    var handledAiRequests = new Set();

    function handleLogisticsAiAction(action) {
        if (!action || (action.action !== "request.options" && action.action !== "request.create" && action.action !== "ui.click") || action.module !== "logistics") return;

        if (action.request_id) {
            if (handledAiRequests.has(action.request_id)) return;
            handledAiRequests.add(action.request_id);
        }

        taskTypesPromise.done(function (data) {
            var container = document.getElementById("servicesContainer");
            if (!servicesData.length && container) renderServiceCards(container, data);

            var availableServices = (data || []).filter(function (service) {
                return service.CategoryDescription
                    && service.CategoryDescription.trim()
                    && service.CategoryDescription.trim().toUpperCase() !== "PREPARE GUEST PASS";
            });

            if (action.action === "request.options") {
                if (window.UnifiedAIChild) {
                    window.UnifiedAIChild.respond(action, true, {
                        categories: availableServices.map(function (service) {
                            return { id: service.CategoryId, name: service.CategoryDescription };
                        })
                    });
                }
                return;
            }

            var fieldMap = extractActionFieldMap(action);
            var categoryText = action.category || action.categoryName || action.serviceName || action.taskName || action.label || "";
            var service = availableServices.find(function (item) {
                return action.categoryId != null && String(item.CategoryId) === String(action.categoryId);
            }) || findLogisticsService(availableServices, categoryText);
            if (!service) {
                if (window.UnifiedAIChild) {
                    window.UnifiedAIChild.respond(action, false, {
                        availableCategories: availableServices.map(function (item) { return item.CategoryDescription; })
                    }, "Could not uniquely match the requested logistics service '" + categoryText + "'. Available: "
                    + availableServices.map(function (item) { return item.CategoryDescription; }).join(", "));
                }
                return;
            }

            var card = Array.from(container ? container.querySelectorAll(".service-card") : []).find(function (item) {
                var title = item.querySelector(".service-title");
                return title && title.textContent.trim().toLowerCase() === service.CategoryDescription.trim().toLowerCase();
            });
            if (!card) {
                if (window.UnifiedAIChild) window.UnifiedAIChild.respond(action, false, null, "The selected service card is unavailable.");
                return;
            }

            window.__unifiedAIRequestAction = action;
            card.scrollIntoView({ behavior: "smooth", block: "center" });
            card.click();

            var dateEl = document.getElementById("logisticsDateInput");
            var timeEl = document.getElementById("logisticsTimeInput");
            var reqDateVal = pickActionValue(action, fieldMap, ["requestDate", "date"], ["request date", "date"]);
            var reqTimeVal = pickActionValue(action, fieldMap, ["requestTime", "time"], ["request time", "time"]);
            if (reqDateVal) setInputValueWithEvents(dateEl, reqDateVal);
            if (reqTimeVal) setInputValueWithEvents(timeEl, reqTimeVal);
            setDefaultScheduleInputs(dateEl, timeEl);

            var serviceType = detectLogisticsServiceType(service.CategoryDescription);
            if (serviceType === "car_entrance" || serviceType === "valet") {
                var vInput = document.getElementById("vehicleNumberInput");
                var lInput = document.getElementById("pickupLocationInput");
                var cInput = document.getElementById("vehicleContactInput");

                var vehVal = pickActionValue(action, fieldMap, ["vehicleNumber", "vehicle"], ["license plate", "vehicle"]);
                var locVal = pickActionValue(action, fieldMap, ["location", "pickupLocation"], ["entrance", "pickup", "valet location"]);
                var phVal = pickActionValue(action, fieldMap, ["phone", "contact", "contactNo", "guestPhone"], ["phone", "contact"]);

                if (vehVal) setInputValueWithEvents(vInput, vehVal);
                if (locVal) setSelectValueWithEvents(lInput, locVal);
                if (phVal) setInputValueWithEvents(cInput, phVal);
            } else if (serviceType === "transport") {
                var dInput = document.getElementById("transportDestinationInput");
                var rInput = document.getElementById("transportReasonInput");

                var destVal = pickActionValue(action, fieldMap, ["destination"], ["destination"]);
                var reasonVal = pickActionValue(action, fieldMap, ["reason"], ["reason"]);

                if (destVal) setInputValueWithEvents(dInput, destVal);
                if (reasonVal) setInputValueWithEvents(rInput, reasonVal);
            }

            var remarksInput = document.getElementById("modalRemarks");
            var remarks = pickActionValue(action, fieldMap,
                ["remarks", "patientRemarks", "details", "description", "comment", "userRequest", "transcript", "message"],
                ["special instruction", "valet instruction", "additional detail", "remark"])
                || action.categoryName || action.category || "";
            if (remarksInput) {
                setInputValueWithEvents(remarksInput, String(remarks).slice(0, 1000));
            }

            var quantityInput = document.getElementById("txtQuantity");
            if (quantityInput && Number.isInteger(Number(action.quantity))) {
                quantityInput.value = String(Math.max(1, Math.min(20, Number(action.quantity))));
            }

            if (action.submit === false) {
                window.__unifiedAIRequestAction = null;
                if (window.UnifiedAIChild) {
                    window.UnifiedAIChild.respond(action, true, { filled: true, category: service.CategoryDescription });
                }
                return;
            }

            var submitButton = document.getElementById("modalSubmit");
            if (!submitButton) {
                window.__unifiedAIRequestAction = null;
                if (window.UnifiedAIChild) window.UnifiedAIChild.respond(action, false, null, "Request form is unavailable.");
                return;
            }
            submitButton.click();
        }).fail(function () {
            if (window.UnifiedAIChild) window.UnifiedAIChild.respond(action, false, null, "Could not load logistics services.");
        });
    }

    window.addEventListener("unified-ai:action", function (event) {
        handleLogisticsAiAction(event.detail);
    });

    window.addEventListener("message", function (event) {
        if (!event || !event.data || typeof event.data !== "object") return;
        if (event.data.type === "unified_ai_action" && event.data.action) {
            handleLogisticsAiAction(event.data.action);
        }
    });

    function formatValidUntil(input) {
        var d = input ? new Date(input) : new Date(Date.now() + 4 * 60 * 60 * 1000);
        if (isNaN(d)) d = new Date(Date.now() + 4 * 60 * 60 * 1000);
        var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        var h = d.getHours();
        var m = d.getMinutes();
        var ampm = h >= 12 ? "PM" : "AM";
        h = h % 12; if (h === 0) h = 12;
        return days[d.getDay()] + ", " + h + ":" + pad(m) + " " + ampm;
    }

    function formatRequestTime(dateStr, timeStr) {
        if (!dateStr || !timeStr) return "-";

        var d = new Date(dateStr + "T" + timeStr + ":00");
        if (isNaN(d)) return dateStr + " " + timeStr;

        return d.toLocaleDateString("en-US", {
            month: "short", day: "2-digit", year: "numeric"
        }) + " " + d.toLocaleTimeString("en-US", {
            hour: "2-digit", minute: "2-digit"
        });
    }

    window.openGuestPassModal = function () {
        var m = document.getElementById("guestPassModal");
        if (!m) return;

        forceDefaultScheduleInputs(
            document.getElementById("guestRequestDateInput"),
            document.getElementById("guestRequestTimeInput")
        );

        m.classList.add("is-open");
        document.body.style.overflow = "hidden";
        setTimeout(function () {
            var g = document.getElementById("guestName");
            if (g) g.focus();
        }, 150);
    };

    window.closeGuestPassModal = function () {
        var m = document.getElementById("guestPassModal");
        if (!m) return;
        m.classList.remove("is-open");
        document.body.style.overflow = "";

        var n = document.getElementById("guestName");
        var p = document.getElementById("guestPhone");
        var d = document.getElementById("guestRequestDateInput");
        var t = document.getElementById("guestRequestTimeInput");
        var c = document.getElementById("guestMembersContainer");

        if (n) n.value = "";
        if (p) p.value = "";
        if (d) d.value = "";
        if (t) t.value = "";
        if (c) c.innerHTML = "";
    };

    window.addGuestMember = function () {
        var c = document.getElementById("guestMembersContainer");
        if (!c) return;

        var i = c.children.length + 1;
        var id = "guestMember_" + i;

        var d = document.createElement("div");
        d.className = "guest-member-input";
        d.id = id;
        d.innerHTML =
            '<input type="text" placeholder="e.g. Emily Miller" autocomplete="off">' +
            '<button type="button" class="remove-member-btn" onclick="removeGuestMember(\'' + id + '\')">×</button>';

        c.appendChild(d);
    };

    window.removeGuestMember = function (id) {
        var m = document.getElementById(id);
        if (m) m.remove();
    };

    window.requestGuestPass = function () {
        var n = document.getElementById("guestName");
        var p = document.getElementById("guestPhone");
        var d = document.getElementById("guestRequestDateInput");
        var t = document.getElementById("guestRequestTimeInput");

        if (!n || n.value.trim() === "") { if (n) n.focus(); return; }
        if (!p || p.value.trim() === "") { if (p) p.focus(); return; }

        if (!d || d.value === "") {
            alert("Please select a request date.");
            if (d) d.focus();
            return;
        }

        if (!t || t.value === "") {
            alert("Please select a request time.");
            if (t) t.focus();
            return;
        }

        var guestName = n.value.trim();
        var guestPhone = p.value.trim();

        var requestDateRaw = d.value;
        var requestTimeRaw = t.value;
        var requestDateTimeRaw = requestDateRaw + "T" + requestTimeRaw;
        var requestTime = formatRequestTime(requestDateRaw, requestTimeRaw);

        var members = [];
        document.querySelectorAll("#guestMembersContainer .guest-member-input input")
            .forEach(function (inp) {
                if (inp.value.trim() !== "") members.push(inp.value.trim());
            });

        var bedInfo = BedContext.get().bedId || "";
        var visiting = BedContext.get().patientName || "";

        if (!bedInfo) {
            alert("Session expired. Please scan the QR again.");
            return;
        }

        var btn = document.querySelector(".request-pass-btn");
        if (btn) { btn.disabled = true; btn.textContent = "Requesting..."; }

        fetch('/Logistics/CreateGuestPass', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                BedInfo: bedInfo,
                GuestName: guestName,
                GuestPhone: guestPhone,
                Members: members,
                VisitingPatient: visiting,
                RequestTime: requestDateTimeRaw
            })
        })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (btn) { btn.disabled = false; btn.textContent = "Request Guest Pass"; }

                if (!res || !res.success) {
                    alert(res && res.message ? res.message : "Could not create Guest Pass.");
                    return;
                }

                var roomLabel = res.roomBed
                    || BedContext.get().roomBed
                    || BedContext.get().roomNumber
                    || BedContext.get().bedNumber
                    || "";

                if (roomLabel && roomLabel.indexOf("Room") !== 0 &&
                    roomLabel.indexOf("Bed") !== 0 &&
                    roomLabel.indexOf("Ward") !== 0) {
                    roomLabel = "Room " + roomLabel;
                }

                document.getElementById("sentGuestName").textContent = res.guestName || guestName;
                document.getElementById("sentPhone").textContent = res.guestPhone || guestPhone;
                document.getElementById("sentBannerPhone").textContent = res.guestPhone || guestPhone;
                document.getElementById("sentPassCode").textContent = res.passCode || "";
                document.getElementById("sentVisitingName").textContent = res.patientName || visiting;
                document.getElementById("sentRoom").textContent = roomLabel;

                var reqTimeEl = document.getElementById("sentRequestTime");
                if (reqTimeEl) reqTimeEl.textContent = requestTime;

                document.getElementById("sentValidUntil").textContent = formatValidUntil(res.validUntil);

                var qrBox = document.querySelector(".vp-qr");
                if (qrBox && res.qrImageUrl) {
                    qrBox.innerHTML = '<img src="' + res.qrImageUrl +
                        '" alt="QR" width="80" height="80" />';
                }

                window.closeGuestPassModal();

                var s = document.getElementById("guestPassSentModal");
                if (s) {
                    s.classList.add("is-open");
                    document.body.style.overflow = "hidden";
                }
            })
            .catch(function () {
                if (btn) { btn.disabled = false; btn.textContent = "Request Guest Pass"; }
                alert("Network error. Please try again.");
            });
    };

    window.closeGuestPassSentModal = function () {
        var s = document.getElementById("guestPassSentModal");
        if (!s) return;
        s.classList.remove("is-open");
        document.body.style.overflow = "";
    };

    document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape") return;
        var m = document.getElementById("guestPassModal");
        var s = document.getElementById("guestPassSentModal");
        if (m && m.classList.contains("is-open")) { window.closeGuestPassModal(); return; }
        if (s && s.classList.contains("is-open")) { window.closeGuestPassSentModal(); }
    });
}