(function () {
    const frameLayer = document.getElementById("unifiedAiModuleLayer");
    let frame = document.getElementById("unifiedAiModuleFrame");
    const floatingBar = document.getElementById("unifiedAiFloatingBar");
    const returnButton = document.getElementById("unifiedAiReturnButton");
    const barMicButton = document.getElementById("unifiedAiBarMicButton");
    const barChatButton = document.getElementById("unifiedAiBarChatButton");
    const barEndButton = document.getElementById("unifiedAiBarEndButton");
    const testPanel = document.getElementById("unifiedAiTestPanel");
    const callLayer = document.getElementById("callLayer");
    if (!frameLayer || !frame) return;

    const INCOMING_READY_MS = 1200;
    let incomingFrame = null;
    let incomingTimer = null;
    let spareFrame = createSpareFrame(frame);
    frame.style.zIndex = "2";
    attachFrameEvents(frame);
    attachFrameEvents(spareFrame);

    function createSpareFrame(source) {
        const spare = document.createElement("iframe");
        spare.id = source.id + "B";
        spare.title = source.title;
        spare.className = source.className;
        const allow = source.getAttribute("allow");
        if (allow) spare.setAttribute("allow", allow);
        const computed = window.getComputedStyle(source);
        ["position", "top", "right", "bottom", "left", "width", "height", "borderRadius", "background", "maxWidth", "maxHeight"].forEach(function (name) {
            if (computed[name]) spare.style[name] = computed[name];
        });
        spare.style.border = computed.borderTopWidth === "0px" ? "0" : computed.border;
        spare.style.visibility = "hidden";
        spare.style.zIndex = "1";
        source.parentNode.appendChild(spare);
        return spare;
    }

    function attachFrameEvents(target) {
        target.addEventListener("load", function () { onFrameLoad(target); });
        target.addEventListener("error", function () { onFrameError(target); });
    }

    const pageParams = new URLSearchParams(window.location.search);
    const isLocalTestMode = pageParams.get("UnifiedAITest") === "1"
        && ["localhost", "127.0.0.1", "::1", "[::1]"].includes(window.location.hostname);

    const routes = {
        room_comfort: "/RoomComfort/Index",
        logistics: "/Logistics/Index",
        video_request: "/MyDailyCare/Index",
        my_daily_care: "/MyDailyCare/Index",
        medications: "/Medication/Index",
        appointments: "/Appointments/Index",
        my_library: "/MyLibrary/Index",
        discharge: "/Discharge/Index",
        food_explore: "/FoodDining/FoodDining",
        food_other_services: "/FoodDining/OtherServices",
        food_order: "/FoodDining/MenuItems",
        food_order_type: "/FoodDining/FoodOrdering",
        food_menu: "/FoodDining/MenuItems",
        food_mode: "/FoodDining/PatientOrderMode",
        food_review: "/FoodDining/ReviewOrder",
        feedback: "/OverAllFeedback/Index"
    };

    const BLOCKED_LABEL_REGEX = /\b(log\s*out|logout|log\s*off|sign\s*out|signout|sign\s*off|end\s*(the\s*)?(call|session)|hang\s*up|disconnect\s*call|delete\s*account|exit\s*app)\b/i;
    const BLOCKED_ROUTE_REGEX = /^\/(?:account\/)?(?:log-?out|log-?off|sign-?out|log-?in|prelanding)(?:\/|\?|$)/i;
    const BLOCKED_HINT_REGEX = /log-?out|sign-?out|log-?off|end-?call|hang-?up/i;
    const CARD_SELECTOR = ".card, .service-card, .food-card, .bottom-card, .patient-status-card, .patfeedback-card, .order-card, .selection-card, .timing-card";
    const SCOPE_ATTRIBUTES = ["data-food-id", "data-category-id", "data-order-id", "data-notification-id", "data-question-id", "data-meal-type"];
    const CONTEXT_MIN_GAP_MS = 500;
    const NAVIGATION_TIMEOUT_MS = 8000;
    const SUCCESS_POPUP_MS = 2000;
    const SUCCESS_POPUP_POLL_MS = 200;
    const AFTER_SUBMIT_REDIRECT_MS = 2000;
    const VIDEO_POLL_MS = 2500;
    const AFTER_CALL_POLL_MS = 1500;
    const RETIRED_FEEDBACK_PATH_REGEX = /^\/aifeedback(\/index)?\/?$/i;
    const FEEDBACK_PATH_REGEX = /\/(aifeedback|overallfeedback|dischargefeedback)(\/|$)/i;
    const VIDEO_OVERLAY_SELECTOR = ".video-overlay.show, #videoOverlay.show";
    const AFTER_CALL_PAGES = { food: "FoodDining/MyOrders", request: "MyRequests" };
    const FOOD_SUBMIT_REGEX = /\b(place|confirm|submit)\s*(my\s*|the\s*)?order\b/i;
    const REQUEST_SUBMIT_REGEX = /\b(confirm|submit|send|raise)\s*(my\s*|the\s*)?request\b/i;
    const POPUP_CONTROL_REGEX = /^(\u00D7|x|close|dismiss|track\s*status|next.*|.*previous)$/i;

    let frameReady = false;
    let pendingActions = [];
    let pendingNavigation = null;
    let activeTarget = null;
    let latestFrameContext = null;
    let lastSentContext = "";
    let lastContextSentAt = 0;
    let contextRetryTimer = null;
    let lastContextRoute = "";
    let simulatedSession = false;
    let voiceNavSession = false;
    let screenWakeLock = null;
    let wakeLockRequestPending = false;
    let suppressReturnClickUntil = 0;
    let callPresentation = "full";
    let openingChat = false;
    let leavingCallScreen = false;
    let suppressEndedUntil = 0;
    let registry = {};
    let registryCount = 0;
    let lastSubmission = null;
    let fallbackKind = null;
    let lastSubmissionAt = 0;
    let videoPending = false;
    let videoPollBusy = false;
    let feedbackPending = false;
    let feedbackRequested = false;
    let callWasLive = false;
    let callWasConnected = false;
    let pendingFrameSrc = "";
    const pendingSubmissions = new Map();
    const successPopupSeen = new WeakMap();
    const originalCallLayerDisplay = callLayer ? callLayer.style.getPropertyValue("display") : "";
    const originalCallLayerDisplayPriority = callLayer ? callLayer.style.getPropertyPriority("display") : "";

    function isHomeHost() {
        return !!(callLayer && !callLayer.closest("#footerCallStateHooks")
            && !document.body.classList.contains("uai-non-home"));
    }

    function isPopupMode() {
        return document.body.classList.contains("uai-non-home")
            || document.body.getAttribute("data-call-presentation") === "popup";
    }

    const LOCK_Z = 2147483646;
    let touchShield = null;

    function ensureTouchLockStyle() {
        if (document.getElementById("unifiedAiTouchLockStyle")) return;
        const style = document.createElement("style");
        style.id = "unifiedAiTouchLockStyle";
        style.textContent =
            "#unifiedAiTouchShield{position:fixed;inset:0;width:100vw;height:100vh;z-index:" + LOCK_Z + ";" +
            "background:transparent;touch-action:none;-webkit-tap-highlight-color:transparent;cursor:not-allowed}" +
            "#unifiedAiTouchShield[hidden]{display:none!important}" +
            "body.uai-call-locked .fab-wrap,body.uai-call-locked .fab-overlay{pointer-events:none!important}" +
            "body.uai-call-locked .video-overlay,body.uai-call-locked #videoModal,body.uai-call-locked #videoPopup,body.uai-call-locked [data-video-popup='true']{" +
            "z-index:" + (LOCK_Z + 2) + "!important;pointer-events:auto!important}" +
            "#unifiedAiFloatingBar:not([hidden]):not(.is-minimized){display:flex!important;flex-direction:row!important;overflow:visible!important;width:max-content!important;" +
            "min-width:min(340px,calc(100vw - 24px))!important;pointer-events:auto!important;z-index:2147483647!important}" +
            "#unifiedAiFloatingBar:not(.is-minimized) #unifiedAiBarMicButton,#unifiedAiFloatingBar:not(.is-minimized) .unified-ai-bar-action{" +
            "display:grid!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;flex-shrink:0!important}" +
            "body.uai-call-locked #unifiedAiFloatingBar:not([hidden]){z-index:" + (LOCK_Z + 1) + "!important}" +
            "body.uai-call-locked #unifiedAiSuggestions{z-index:" + (LOCK_Z + 1) + "!important}";
        document.head.appendChild(style);
    }

    function isVideoAction(action) {
        if (!action || typeof action !== "object") return false;
        const name = String(action.action || action.type || "").toLowerCase();
        const mod = String(action.module || action.target || "").toLowerCase();
        return name === "video.play" || name === "video.stop" || name.indexOf("video.") === 0
            || mod === "video_request" || mod === "video";
    }

    function isVideoModule(value) {
        return /video|daily_?care/i.test(String(value || ""));
    }

    function openHostVideoPopup(payload) {
        const data = payload && typeof payload === "object" ? payload : {};
        const popupEl = document.getElementById("videoPopup")
            || document.getElementById("videoModal")
            || document.querySelector(".video-overlay, [data-video-popup='true']");

        if (popupEl && popupEl.querySelector("video")) {
            popupEl.hidden = false;
            popupEl.removeAttribute("hidden");
            popupEl.setAttribute("aria-hidden", "false");
            popupEl.classList.add("is-open", "open", "active", "show");
            popupEl.style.setProperty("display", "flex", "important");
            popupEl.style.setProperty("visibility", "visible", "important");
            popupEl.style.setProperty("opacity", "1", "important");
            popupEl.style.setProperty("z-index", String(LOCK_Z + 2), "important");

            const videoSrc = data.videoUrl || data.url || data.src || "";
            const videoEl = popupEl.querySelector("video");
            if (videoEl && videoSrc) {
                if (videoEl.src !== videoSrc) videoEl.src = videoSrc;
                videoEl.play().catch(function () { });
            }
            const titleEl = popupEl.querySelector("[data-video-title], .video-title, h2, h3");
            if (titleEl && (data.title || data.label)) {
                titleEl.textContent = data.title || data.label;
            }
            return true;
        }

        if (typeof window.openVideoModal === "function") {
            window.openVideoModal(data);
            return true;
        }
        if (typeof window.showVideoPopup === "function") {
            window.showVideoPopup(data);
            return true;
        }
        return false;
    }

    function closeHostVideoPopup() {
        const popupEl = document.getElementById("videoPopup")
            || document.getElementById("videoModal")
            || document.querySelector(".video-overlay, [data-video-popup='true']");
        if (popupEl) {
            popupEl.classList.remove("is-open", "open", "active", "show");
            popupEl.setAttribute("aria-hidden", "true");
            popupEl.style.setProperty("display", "none", "important");
            const videoEl = popupEl.querySelector("video");
            if (videoEl) {
                try { videoEl.pause(); } catch (e) { }
            }
        }
        if (typeof window.closeVideoModal === "function") {
            try { window.closeVideoModal(); } catch (e) { }
        }
    }

    function hostVideoOverlayOpen() {
        return !!document.querySelector(VIDEO_OVERLAY_SELECTOR);
    }

    function frameVideoOverlayOpen() {
        try {
            return !!(frame.contentDocument && frame.contentDocument.querySelector(VIDEO_OVERLAY_SELECTOR));
        } catch (error) {
            return false;
        }
    }

    function anyVideoOverlayOpen() {
        return hostVideoOverlayOpen() || frameVideoOverlayOpen();
    }

    function getBedNo() {
        const ctx = window.BedContext && typeof window.BedContext.get === "function" ? window.BedContext.get() : {};
        return (window.BedContext && typeof window.BedContext.taskBedId === "function" ? window.BedContext.taskBedId() : "")
            || ctx.bedId || "";
    }

    function joinLinks(links) {
        return Array.isArray(links) ? links.join(" ") : String(links || "");
    }

    function seenVideoKey(bedNo) {
        return "lastPlayedVideoReqId_" + bedNo;
    }

    function readSeenVideo(bedNo) {
        try { return sessionStorage.getItem(seenVideoKey(bedNo)) || ""; } catch (e) { return ""; }
    }

    function writeSeenVideo(bedNo, requestId) {
        try { sessionStorage.setItem(seenVideoKey(bedNo), String(requestId || "")); } catch (e) { }
    }

    function fetchLatestVideo(bedNo) {
        return fetch("/Home/CheckLatestVideo?bedNo=" + encodeURIComponent(bedNo), { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : null; })
            .catch(function () { return null; });
    }

    function videoKey(video) {
        if (!video || !video.hasVideo || !video.videoLinks) return "";
        return String(video.requestId || joinLinks(video.videoLinks));
    }

    function showVideoNow(links, title) {
        const payload = { action: "video.play", videoUrl: links, title: title || "", source: "host-poll" };
        if (openHostVideoPopup(payload)) return;
        dispatchToModule("video_request", payload);
    }

    function pollVideoDuringCall() {
        if (!videoPending || videoPollBusy || !isRealCallActive()) return;
        if (anyVideoOverlayOpen()) return;
        const bedNo = getBedNo();
        if (!bedNo) return;
        videoPollBusy = true;
        fetchLatestVideo(bedNo).then(function (v) {
            videoPollBusy = false;
            const key = videoKey(v);
            if (!videoPending || !key || key === readSeenVideo(bedNo)) return;
            writeSeenVideo(bedNo, key);
            videoPending = false;
            showVideoNow(joinLinks(v.videoLinks), v.categoryName || "");
        });
    }

    function getFeedbackBedId() {
        const ctx = window.BedContext && typeof window.BedContext.get === "function" ? window.BedContext.get() : {};
        return ctx.bedId || getBedNo();
    }

    function afterCallIds() {
        return { bedId: getFeedbackBedId(), bedNo: getBedNo() };
    }

    function noteFeedbackContext() {
        const framePath = frameLayer.classList.contains("is-open") ? currentFramePath() : "";
        if (FEEDBACK_PATH_REGEX.test(framePath) || FEEDBACK_PATH_REGEX.test(window.location.pathname)) {
            feedbackPending = true;
        }
    }

    function pollAfterCallData() {
        if (!isRealCallActive()) return;
        noteFeedbackContext();
        if (!window.UnifiedAfterCall) return;
        window.UnifiedAfterCall.pollDuringCall(Object.assign({ skipVideo: videoPending }, afterCallIds()));
    }

    function setTouchLock(locked) {
        ensureTouchLockStyle();
        if (locked && !touchShield) {
            touchShield = document.createElement("div");
            touchShield.id = "unifiedAiTouchShield";
            touchShield.setAttribute("aria-hidden", "true");
            ["pointerdown", "click", "touchstart", "wheel", "contextmenu"].forEach(function (type) {
                touchShield.addEventListener(type, function (event) {
                    event.preventDefault();
                    event.stopPropagation();
                }, { passive: false });
            });
            document.body.appendChild(touchShield);
        }
        if (touchShield) touchShield.hidden = !locked;
        document.body.classList.toggle("uai-call-locked", !!locked);
    }

    function normalizeText(value) {
        return String(value || "").replace(/\s+/g, " ").trim();
    }

    function neutralText(value) {
        return normalizeText(value).toLowerCase().replace(/[0-9\u20B9$\u20AC\u00A3.,:%]+/g, " ").replace(/\s+/g, " ").trim();
    }

    function fnv1aHash(value) {
        let hash = 2166136261;
        const input = String(value || "");
        for (let i = 0; i < input.length; i++) {
            hash ^= input.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }
        return (hash >>> 0).toString(36);
    }

    function stripPath(path) {
        return String(path || "").split("?")[0].replace(/^\/+|\/+$/g, "").toLowerCase();
    }

    function isBlockedElement(element, label, route) {
        if (BLOCKED_LABEL_REGEX.test(label || "") || BLOCKED_ROUTE_REGEX.test(String(route || "").trim())) return true;
        if (!element || !element.getAttribute) return false;
        const hints = [
            element.id,
            element.getAttribute("data-action"),
            element.getAttribute("href"),
            element.getAttribute("data-route"),
            element.getAttribute("onclick"),
            element.getAttribute("aria-label"),
            element.getAttribute("title"),
            typeof element.className === "string" ? element.className : ""
        ].join(" ");
        return BLOCKED_HINT_REGEX.test(hints);
    }

    function isCallActive() {
        const state = document.body.getAttribute("data-state");
        return simulatedSession || voiceNavSession || state === "connecting" || state === "connected";
    }

    function isRealCallActive() {
        const state = document.body.getAttribute("data-state");
        return state === "connecting" || state === "connected";
    }

    function isVoiceConnected() {
        return !simulatedSession && document.body.getAttribute("data-state") === "connected"
            && typeof window.sendVoiceAgentMessage === "function";
    }

    function isHiddenOnlyByCallOverlay(element) {
        if (!isRealCallActive() || callPresentation === "minimized") return false;
        if (element.closest("[hidden], [aria-hidden='true'], #interactiveCard, .idle-layer, #callLayer, #endedLayer, .modal-overlay, .rs-modal-overlay, .video-overlay, #autoStartLoader")) return false;
        if (element.style && element.style.display === "none") return false;
        return !!element.closest("#pageNav, .nav, .nav-bar, .bottom-nav, .top-nav, .app-nav, .patfeedback-card, .patient-status-card, .bottom-card");
    }

    function isBlankFrame(target) {
        const f = target || frame;
        try {
            return !f.contentWindow || f.contentWindow.location.href === "about:blank";
        } catch (error) {
            return false;
        }
    }

    function currentFramePath() {
        try { return frame.contentWindow ? frame.contentWindow.location.pathname : ""; }
        catch (error) { return ""; }
    }

    function discoveredRoutes() {
        const found = {};
        document.querySelectorAll("#pageNav [data-page], .navBtn[data-page]").forEach(function (element) {
            const page = String(element.getAttribute("data-page") || "").trim();
            if (!page) return;
            const route = "/" + page.replace(/^\/+/, "");
            if (BLOCKED_ROUTE_REGEX.test(route)) return;
            const key = stripPath(page).split("/")[0].replace(/[^a-z0-9]/g, "");
            if (key && !found[key]) found[key] = route;
        });
        return found;
    }

    function resolveRoute(target) {
        if (!target) return null;
        if (Object.prototype.hasOwnProperty.call(routes, target)) return routes[target];
        const wanted = String(target).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!wanted) return null;
        const known = Object.keys(routes).find(function (key) { return key.replace(/[^a-z0-9]/g, "") === wanted; });
        if (known) return routes[known];
        return discoveredRoutes()[wanted] || null;
    }

    function routeTargetForPath(path) {
        const normalized = stripPath(path);
        const withoutIndex = normalized.replace(/\/index$/, "");
        const entries = Object.keys(routes).map(function (key) { return [key, stripPath(routes[key])]; });
        const exact = entries.find(function (entry) {
            return entry[1] === normalized || entry[1].replace(/\/index$/, "") === withoutIndex;
        });
        if (exact) return exact[0];
        const controller = normalized.split("/")[0];
        if (controller === "fooddining") {
            if (/\/otherservices$/i.test(normalized)) return "food_other_services";
            if (/\/fooddining$/i.test(normalized) || normalized === "fooddining") return "food_explore";
            if (/\/foodordering$/i.test(normalized)) return "food_order_type";
            if (/\/patientordermode$/i.test(normalized)) return "food_mode";
            if (/\/revieworder$/i.test(normalized)) return "food_review";
            if (/\/menuitems$/i.test(normalized)) return "food_menu";
            return "food_menu";
        }
        const sameController = entries.find(function (entry) { return entry[1].split("/")[0] === controller; });
        return sameController ? sameController[0] : "page:" + normalized;
    }

    function normalizeAppOrigin(url) {
        if (url.protocol !== window.location.protocol || url.hostname !== window.location.hostname) return false;
        if (url.port !== window.location.port) url.port = window.location.port;
        return url.origin === window.location.origin;
    }

    function withContext(url) {
        if (RETIRED_FEEDBACK_PATH_REGEX.test(url.pathname)) {
            url.pathname = "/DischargeFeedback";
            url.searchParams.delete("showSummary");
        }
        const bedContext = window.BedContext && window.BedContext.get ? window.BedContext.get() : {};
        const bedInfo = bedContext.bedInfo || pageParams.get("BedInfo");
        const tenantId = bedContext.tenantId || pageParams.get("XTenantID") || sessionStorage.getItem("XTenantID");
        const region = bedContext.region || pageParams.get("region") || sessionStorage.getItem("region");
        if (bedInfo) url.searchParams.set("BedInfo", bedInfo);
        if (tenantId) url.searchParams.set("XTenantID", tenantId);
        if (region) url.searchParams.set("region", region);
        url.searchParams.set("Unified", "1");
        url.searchParams.set("UnifiedAI", "1");
        return url;
    }

    function alreadyOnPath(url) {
        if (!frameLayer.classList.contains("is-open") || !frameReady) return false;
        const current = currentFramePath();
        return !!current && current.toLowerCase() === url.pathname.toLowerCase();
    }

    function isCurrentPage(url) {
        if (frameLayer.classList.contains("is-open") || isHomeHost()) return false;
        const pageKey = function (path) {
            return stripPath(path).replace(/(^|\/)index$/, "");
        };
        return pageKey(url.pathname) === pageKey(window.location.pathname);
    }

    function clearPendingNavigation(success, result, error) {
        if (!pendingNavigation) return;
        const nav = pendingNavigation;
        pendingNavigation = null;
        clearTimeout(nav.fallbackTimer);
        clearTimeout(nav.timeoutTimer);
        reportResult(nav.action, success, result, error);
    }

    function resolvePendingNavigation() {
        if (!pendingNavigation || !latestFrameContext || !latestFrameContext.route) return;
        const actual = currentFramePath();
        if (actual && String(latestFrameContext.route).toLowerCase() !== actual.toLowerCase()) return;
        clearPendingNavigation(true, { target: pendingNavigation.result.target, path: actual || pendingNavigation.result.path });
    }

    function resetModuleFrame() {
        clearPendingNavigation(false, null, "The module closed before navigation finished.");
        frameReady = false;
        pendingFrameSrc = "";
        latestFrameContext = null;
        activeTarget = null;
        clearTimeout(incomingTimer);
        incomingFrame = null;
        [frame, spareFrame].forEach(function (target) {
            target.style.visibility = "hidden";
            const currentSrc = target.getAttribute("src");
            if (currentSrc && currentSrc !== "about:blank") {
                target.src = "about:blank";
            }
        });
    }

    function setCallPresentation(presentation) {
        if (presentation !== "full" && presentation !== "minimized") return;

        if (isPopupMode() && isRealCallActive()) {
            callPresentation = "minimized";
            document.body.setAttribute("data-call-presentation", "popup");
            if (callLayer) callLayer.style.setProperty("display", "none", "important");
            return;
        }

        if (presentation === "minimized" && !isRealCallActive()) return;

        callPresentation = presentation;
        if (presentation === "minimized") {
            document.body.setAttribute("data-call-presentation", "minimized");
            if (callLayer) callLayer.style.setProperty("display", "none", "important");
        } else {
            document.body.removeAttribute("data-call-presentation");
            if (callLayer) {
                if (originalCallLayerDisplay) {
                    callLayer.style.setProperty("display", originalCallLayerDisplay, originalCallLayerDisplayPriority);
                } else {
                    callLayer.style.removeProperty("display");
                }
            }
        }
    }

    function minimizeCall() {
        if (!isRealCallActive()) return false;
        setCallPresentation("minimized");
        updateFloatingBar();
        return true;
    }

    function currentPageContext() {
        return frameLayer.classList.contains("is-open") ? latestFrameContext : homePageContext();
    }

    function notifyTestContextChanged() {
        window.dispatchEvent(new CustomEvent("unified-ai:context-changed"));
        if (isLocalTestMode) {
            window.dispatchEvent(new CustomEvent("unified-ai:test-context-changed"));
        }
    }

    function scopeKey(element) {
        const scope = element.closest("[" + SCOPE_ATTRIBUTES.join("],[") + "]");
        const attrs = scope ? SCOPE_ATTRIBUTES.map(function (name) { return scope.getAttribute(name) || ""; }).join(".") : "";
        const card = element.closest(CARD_SELECTOR);
        const heading = card && card !== element ? card.querySelector("h1, h2, h3, h4, .card-title, .service-title, .food-title") : null;
        return attrs + "/" + (heading ? neutralText(heading.textContent).slice(0, 60) : "");
    }

    function makeId(prefix, element, label, used, extra, route) {
        const strong = [
            element.id || "",
            element.getAttribute("data-action") || "",
            route || "",
            element.getAttribute("name") || ""
        ].join("~");
        const hasStrong = strong.replace(/~/g, "") !== "";
        const key = [
            element.tagName,
            strong,
            hasStrong ? "" : neutralText(label),
            scopeKey(element),
            extra || ""
        ].join("|").toLowerCase();
        const keyHash = fnv1aHash(key);
        const base = prefix + keyHash;
        used[base] = (used[base] || 0) + 1;
        return { id: used[base] > 1 ? base + "-" + used[base] : base, key: keyHash };
    }

    function tag(target, attribute, ids) {
        if (target.getAttribute(attribute) !== ids.id) target.setAttribute(attribute, ids.id);
        if (target.getAttribute("data-uai-key") !== ids.key) target.setAttribute("data-uai-key", ids.key);
        if (!registry[ids.id]) {
            if (registryCount > 800) { registry = {}; registryCount = 0; }
            registryCount++;
        }
        registry[ids.id] = ids.key;
    }

    function elementRoute(element) {
        let routeValue = element.getAttribute("href") || element.getAttribute("data-route")
            || (element.dataset && element.dataset.page ? "/" + element.dataset.page : "");
        if (!routeValue) {
            const onclickAttr = element.getAttribute("onclick") || "";
            const goMatch = onclickAttr.match(/BedContext\.go\(\s*['"]([^'"]+)['"]/i);
            if (goMatch) routeValue = "/" + goMatch[1].replace(/^\/+/, "");
        }
        if (!routeValue || routeValue.trim() === "#") return "";
        try {
            const url = new URL(routeValue, window.location.href);
            if (url.origin !== window.location.origin) return "";
            ["BedInfo", "Unified", "UnifiedAI", "token", "patient", "user", "email", "uhid"]
                .forEach(function (param) { url.searchParams.delete(param); });
            return (url.pathname + url.search).slice(0, 120);
        } catch (error) {
            return "";
        }
    }

    function cartContext() {
        const cart = window.currentCart;
        const hasCartObject = !!cart && typeof cart === "object";
        const lines = [];
        let count = 0;
        if (hasCartObject) {
            Object.keys(cart).slice(0, 60).forEach(function (key) {
                const entry = cart[key];
                const qty = entry ? Number(entry.qty) || 0 : 0;
                if (qty <= 0) return;
                count += qty;
                const parts = key.split("_");
                lines.push({
                    foodId: parts[0],
                    meal: parts.slice(1).join("_"),
                    qty: qty,
                    name: normalizeText(entry.name || entry.foodName || entry.title || "").slice(0, 60)
                });
            });
        }
        const countEl = document.querySelector("#cartCount, .cart-count, [data-cart-count]");
        const totalEl = document.querySelector("#cartTotal, .cart-total, [data-cart-total]");
        if (!hasCartObject && !countEl && !totalEl) return null;
        const summary = { count: count, lines: lines };
        if (!count && countEl) summary.count = parseInt(String(countEl.textContent || "").replace(/[^0-9]/g, ""), 10) || 0;
        if (totalEl) summary.total = normalizeText(totalEl.textContent).slice(0, 30);
        return summary;
    }

    function homePageContext() {
        const bedContext = window.BedContext && window.BedContext.get ? window.BedContext.get() : {};
        const text = function (element, maxLen) {
            const limit = maxLen || 100;
            let value = String(typeof element === "string" ? element : element && (
                element.getAttribute("aria-label") || element.getAttribute("title")
                || element.value || element.innerText || element.textContent) || "")
                .replace(/\s+/g, " ").trim();
            ["bedInfo", "bedId", "patientName", "roomNumber", "roomBed", "bedNumber", "uhid", "userId", "ward"]
                .map(function (key) { return String(bedContext[key] || "").trim(); })
                .filter(function (identifier) { return identifier.length >= 3; })
                .forEach(function (identifier) {
                    const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                    value = value.replace(new RegExp(escaped, "ig"), "[redacted]");
                });
            return value.slice(0, limit);
        };
        const MODALS = ".modal-overlay, .rs-modal-overlay, .video-overlay";
        const isVisible = function (element) {
            if (element.closest("[hidden], [aria-hidden='true'], #unifiedAiFloatingBar, #unifiedAiTestPanel, #unifiedAiTestLauncher, #callLayer, #endedLayer, .idle-layer, #autoStartLoader, #footerCallStateHooks")) return false;
            const modal = element.closest(MODALS);
            if (modal) {
                if (isHomeHost()) return false;
                const modalStyle = window.getComputedStyle(modal);
                if (modalStyle.display === "none" || modalStyle.visibility === "hidden"
                    || modalStyle.pointerEvents === "none" || Number(modalStyle.opacity) === 0) return false;
            }
            const style = window.getComputedStyle(element);
            if (style.visibility === "hidden") return false;
            if (isHiddenOnlyByCallOverlay(element)) return true;
            if (style.display === "none" || !element.getClientRects().length) return false;
            for (let ancestor = element; ancestor && ancestor !== document.documentElement; ancestor = ancestor.parentElement) {
                const rect = ancestor.getBoundingClientRect();
                if (rect.width && (rect.right <= 0 || rect.left >= window.innerWidth)) return false;
            }
            return true;
        };

        const usedActionIds = {};
        const usedFieldIds = {};
        const usedChoiceIds = {};
        const seenRoutes = new Set();

        const actionElements = Array.from(document.querySelectorAll(
            "button, a[href], [role='button'], [role='tab'], summary, input[type='button'], input[type='submit'], input[type='reset'], [onclick], [data-action], [data-route], .navBtn, .service-card, .food-card, .bottom-card, .patient-status-card, .patfeedback-card, .order-card, .selection-card, .timing-card"
        ))
            .filter(function (element) { return element.id !== "mobileNotificationTrigger"; })
            .filter(isVisible)
            .sort(function (a, b) { return (b.closest(MODALS) ? 1 : 0) - (a.closest(MODALS) ? 1 : 0); })
            .slice(0, 150);

        const actions = actionElements
            .map(function (element) {
                const headingEl = element.querySelector("h1, h2, h3, h4, .card-title, .service-title, .food-title");
                let label = headingEl ? text(headingEl, 80) : text(element, 90);
                const parent = element.closest(CARD_SELECTOR);
                const parentName = parent && parent.querySelector("h3, h4, .service-title, .food-title");
                const name = parentName && text(parentName, 60);
                if (name && label.length < 20 && !label.toLowerCase().includes(name.toLowerCase())) label += " " + name;
                if (!label) {
                    const image = element.querySelector("img[alt]");
                    label = image ? text(image, 80) : "";
                }
                if (!label) return null;

                const resolvedRoute = text(elementRoute(element), 120);
                if (isBlockedElement(element, label, resolvedRoute)) return null;

                if (resolvedRoute) {
                    const routeKey = resolvedRoute.replace(/\/+$/, "").toLowerCase();
                    if (seenRoutes.has(routeKey)) return null;
                    seenRoutes.add(routeKey);
                }

                const ids = makeId("home-action-", element, label, usedActionIds, "", resolvedRoute);
                tag(element, "data-unified-ai-target", ids);

                const action = {
                    label: label,
                    disabled: !!element.disabled || element.getAttribute("aria-disabled") === "true",
                    targetId: ids.id
                };
                if (name && name.toLowerCase() !== label.toLowerCase()) action.group = name;
                if (resolvedRoute) action.route = resolvedRoute;
                return action;
            })
            .filter(Boolean);

        const fields = Array.from(document.querySelectorAll(
            "input:not([type='hidden']):not([type='password']):not([type='button']):not([type='submit']):not([type='reset']):not([type='checkbox']):not([type='radio']):not([type='file']), textarea, [contenteditable='true']"
        ))
            .filter(function (element) {
                const identity = [element.id, element.name, element.getAttribute("aria-label"), element.getAttribute("placeholder")].join(" ");
                const guestField = !!element.closest("#guestPassModal, .guest-pass-modal")
                    || (/guest|visitor|companion/i.test(identity) && !/uhid|token|password|patient/i.test(identity));
                return isVisible(element)
                    && (guestField
                        || /remark|instruction|comment|description|message|note/i.test(identity)
                        && !/uhid|token|password|email|phone|mobile/i.test(identity)
                        || !/bed|patient|room|uhid|user|token|password|doctor|physician|provider|name|email|phone|mobile|address|birth|age/i.test(identity))
                    && !element.closest(".patient-info, .patient-details, [data-patient-info]");
            })
            .slice(0, 50)
            .map(function (field) {
                const labels = Array.from(field.labels || []).map(function (label) { return label.textContent; });
                const fieldLabel = text(field.getAttribute("aria-label") || labels.join(" ")
                    || field.getAttribute("placeholder") || field.name || field.id || "Text field", 80);
                const ids = makeId("home-field-", field, fieldLabel, usedFieldIds, "", "");
                tag(field, "data-unified-ai-field", ids);
                return {
                    targetId: ids.id,
                    label: fieldLabel,
                    placeholder: text(field.getAttribute("placeholder") || "", 60)
                };
            });

        const choices = Array.from(document.querySelectorAll("input[type='checkbox'], input[type='radio']"))
            .filter(isVisible)
            .slice(0, 60)
            .map(function (input) {
                const labels = Array.from(input.labels || []).map(function (label) { return label.textContent; });
                const choiceLabel = text(input.getAttribute("aria-label") || labels.join(" ") || input.value || input.name || input.id, 80);
                if (!choiceLabel || isBlockedElement(input, choiceLabel, "")) return null;
                const ids = makeId("home-choice-", input, choiceLabel, usedChoiceIds, (input.name || "") + "|" + (input.value || ""), "");
                tag(input, "data-unified-ai-choice", ids);
                return {
                    targetId: ids.id,
                    label: choiceLabel,
                    checked: !!input.checked,
                    disabled: !!input.disabled || input.getAttribute("aria-disabled") === "true"
                };
            })
            .filter(Boolean);

        const context = {
            route: isHomeHost() ? "/Home/Index" : window.location.pathname,
            title: document.title,
            headings: Array.from(document.querySelectorAll("#pageContent h1, #pageContent h2, #pageContent h3"))
                .filter(function (heading) {
                    return !heading.closest(".modal-overlay, .rs-modal-overlay, .video-overlay, #endedLayer, .idle-layer");
                })
                .map(function (el) { return text(el, 80); })
                .filter(Boolean)
                .slice(0, 20),
            controls: Array.from(document.querySelectorAll("select"))
                .filter(isVisible)
                .filter(function (select) {
                    return !/bed|patient|room|uhid|user|token|password|doctor|physician|provider/i.test(
                        [select.id, select.name, select.getAttribute("aria-label")].join(" ")
                    );
                })
                .slice(0, 20)
                .map(function (select) {
                    const labels = Array.from(select.labels || []).map(function (label) { return label.textContent; });
                    return {
                        id: select.id || "",
                        label: text(select.getAttribute("aria-label") || labels.join(" ") || select.name || select.id, 60),
                        selected: select.options[select.selectedIndex]
                            ? { value: text(select.value, 60), label: text(select.options[select.selectedIndex].textContent, 60) }
                            : null,
                        options: Array.from(select.options).slice(0, 60).map(function (option) {
                            return { value: text(option.value, 60), label: text(option.textContent, 60), disabled: option.disabled };
                        })
                    };
                }),
            choices: choices,
            fields: fields,
            items: Array.from(document.querySelectorAll("#pageNav .navBtn, #pageNav [data-route], #pageNav [data-page], #pageContent .card, #pageContent .food-card, #pageContent .bottom-card, #pageContent .service-card, #pageContent [data-route], #pageContent [data-page]"))
                .filter(isVisible)
                .slice(0, 60)
                .map(function (item) {
                    const name = text(item.querySelector("h1, h2, h3, h4, .card-title") || item, 70);
                    const route = text(elementRoute(item), 120);
                    const result = { name: name, label: name, disabled: !!item.disabled };
                    if (route) result.route = route.split("?")[0];
                    if (isBlockedElement(item, result.label, result.route)) return null;
                    return result;
                })
                .filter(function (item) { return item && item.label; }),
            actions: actions
        };

        const cart = cartContext();
        if (cart) context.cart = cart;
        return context;
    }

    function sendCurrentPageContext(forceImmediate) {
        if (!isVoiceConnected()) return;
        const context = frameLayer.classList.contains("is-open") ? latestFrameContext : homePageContext();
        if (frameLayer.classList.contains("is-open") && context && frame.contentWindow) {
            try {
                if (context.route !== frame.contentWindow.location.pathname) return;
            } catch (error) {
                return;
            }
        }
        if (!context) return;
        const signature = JSON.stringify(context);
        if (signature === lastSentContext) return;
        const routeChanged = String(context.route || "") !== lastContextRoute;
        const wait = (forceImmediate || routeChanged) ? 0 : CONTEXT_MIN_GAP_MS - (Date.now() - lastContextSentAt);
        if (wait > 0) {
            if (!contextRetryTimer) {
                contextRetryTimer = setTimeout(function () {
                    contextRetryTimer = null;
                    sendCurrentPageContext(false);
                }, wait);
            }
            return;
        }
        if (window.sendVoiceAgentMessage({ type: "app_context", context: context })) {
            lastSentContext = signature;
            lastContextSentAt = Date.now();
            lastContextRoute = String(context.route || "");
        }
    }

    async function acquireScreenWakeLock() {
        if (!navigator.wakeLock || document.visibilityState !== "visible"
            || wakeLockRequestPending || screenWakeLock && !screenWakeLock.released) return;
        wakeLockRequestPending = true;
        try {
            screenWakeLock = await navigator.wakeLock.request("screen");
            screenWakeLock.addEventListener("release", function () {
                screenWakeLock = null;
            }, { once: true });
        } catch (error) {
            console.info("Screen wake lock is unavailable:", error && error.message ? error.message : error);
        } finally {
            wakeLockRequestPending = false;
        }
    }

    function syncScreenWakeLock(active) {
        if (active) {
            acquireScreenWakeLock();
            return;
        }
        const lock = screenWakeLock;
        screenWakeLock = null;
        if (lock && !lock.released) lock.release().catch(function (error) {
            console.info("Could not release screen wake lock:", error && error.message ? error.message : error);
        });
    }

    function updateFloatingBar() {
        const state = document.body.getAttribute("data-state");
        const realCall = state === "connecting" || state === "connected";
        const activeCall = simulatedSession || voiceNavSession || realCall;

        if (realCall && isPopupMode() && callPresentation !== "minimized") {
            setCallPresentation("minimized");
        }

        syncScreenWakeLock(realCall);
        setTouchLock(realCall && callPresentation === "minimized");
        if (!activeCall) lastSentContext = "";
        if (floatingBar) {
            floatingBar.hidden = !activeCall || realCall && callPresentation !== "minimized";
            const callStatus = document.getElementById("callStatus");
            const micButton = document.getElementById("micBtn");
            const statusText = document.getElementById("unifiedAiBarStatus");
            if (statusText) {
                statusText.textContent = simulatedSession
                    ? "Test simulation"
                    : voiceNavSession
                        ? "Voice navigation"
                        : state === "connected"
                            ? "Connected..."
                            : callStatus && callStatus.textContent.trim()
                            || (state === "connecting" ? "Connecting..." : "Listening...");
            }
            if (barMicButton) {
                const muted = !!(micButton && micButton.classList.contains("muted"));
                barMicButton.classList.toggle("is-muted", muted);
                barMicButton.innerHTML = muted
                    ? '<i class="fa-solid fa-microphone-slash" aria-hidden="true"></i>'
                    : '<i class="fa-solid fa-microphone" aria-hidden="true"></i>';
                barMicButton.setAttribute("aria-label", muted ? "Unmute microphone" : "Mute microphone");
                barMicButton.disabled = simulatedSession || voiceNavSession || state !== "connected";
            }
        }
        if (state === "connected" && !simulatedSession) sendCurrentPageContext(false);
    }

    function closeFrame() {
        frameLayer.classList.remove("is-open");
        frameLayer.setAttribute("aria-hidden", "true");
        resetModuleFrame();
        setCallPresentation("full");
        updateFloatingBar();
        notifyTestContextChanged();
    }

    function openChatScreen() {
        openingChat = true;
        if (typeof window.endChat === "function") window.endChat();
        try { sessionStorage.setItem("autoStartCall", "1"); } catch (e) { }
        if (typeof window.setState === "function") window.setState("idle");
        else document.body.setAttribute("data-state", "idle");
        document.body.removeAttribute("data-call-presentation");
        if (window.BedContext && typeof window.BedContext.go === "function") window.BedContext.go("Home");
        else window.location.href = "/Home";
    }

    function showChat() {
        if (frameLayer.classList.contains("is-open")) {
            closeFrame();
            return;
        }
        if (isPopupMode() && isRealCallActive()) {
            if (isHomeHost()) {
                document.body.removeAttribute("data-call-presentation");
                callPresentation = "full";
                if (callLayer) callLayer.style.removeProperty("display");
                updateFloatingBar();
            }
            return;
        }
        closeFrame();
    }

    function showHomePreservingCall() {
        frameLayer.classList.remove("is-open");
        frameLayer.setAttribute("aria-hidden", "true");
        resetModuleFrame();
        setCallPresentation(isRealCallActive() ? "minimized" : "full");
        updateFloatingBar();
        notifyTestContextChanged();
    }

    function goToChat() {
        if (!frameLayer.classList.contains("is-open") && isRealCallActive() && !isHomeHost()) {
            openChatScreen();
            return;
        }
        showChat();
    }

    function currentFrameUrl() {
        if (!frameLayer.classList.contains("is-open") || isBlankFrame()) return "";
        try {
            const url = new URL(frame.contentWindow.location.href);
            url.searchParams.delete("Unified");
            url.searchParams.delete("UnifiedAI");
            return url.toString();
        } catch (error) {
            return "";
        }
    }

    function markSubmission(kind) {
        if (kind === "video") videoPending = true;
        else fallbackKind = kind;
        lastSubmissionAt = Date.now();
        if (lastSubmission === "video" && kind !== "video") return;
        lastSubmission = kind;
    }

    function submissionKind(action) {
        if (action.action === "food.submit_order") return "food";
        if (action.action === "request.create") {
            if (isVideoModule(action.module)) return "video";
            return /^food/i.test(String(action.module || "")) ? "food" : "request";
        }
        if (action.action !== "ui.click") return null;
        const label = String(action.label || "");
        const route = frameLayer.classList.contains("is-open") ? currentFramePath() : window.location.pathname;
        if (FOOD_SUBMIT_REGEX.test(label)) return "food";
        if (/\/fooddining\/revieworder/i.test(route) && /\b(place|confirm|submit|pay)\b/i.test(label)) return "food";
        if (REQUEST_SUBMIT_REGEX.test(label)) return /\/mydailycare(\/|$)/i.test(route) ? "video" : "request";
        return null;
    }

    function successPopups() {
        const found = [];
        const documents = [document];
        try {
            if (frameLayer.classList.contains("is-open") && frame.contentDocument) documents.push(frame.contentDocument);
        } catch (error) {
            console.info("Module frame is not accessible:", error && error.message ? error.message : error);
        }
        documents.forEach(function (doc) {
            const popup = doc.getElementById("requestSuccessScreen");
            const view = doc.defaultView;
            if (!popup || !view || !popup.getClientRects().length) return;
            const style = view.getComputedStyle(popup);
            if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0
                || style.pointerEvents === "none") return;
            found.push(popup);
        });
        return found;
    }

    function closeSuccessPopup(popup) {
        const view = popup.ownerDocument.defaultView;
        try {
            if (view && typeof view.closeSuccessModal === "function") {
                view.closeSuccessModal();
                return;
            }
        } catch (error) {
            console.warn("Could not close the success popup:", error);
        }
        const closeButton = popup.querySelector(".modal-close-btn");
        if (closeButton) closeButton.click();
    }

    function watchSuccessPopups() {
        if (!isCallActive()) return;
        successPopups().forEach(function (popup) {
            const seenAt = successPopupSeen.get(popup);
            if (!seenAt) {
                successPopupSeen.set(popup, Date.now());
                const path = String(popup.ownerDocument.defaultView.location.pathname || "");
                markSubmission(/\/fooddining(\/|$)/i.test(path)
                    ? "food"
                    : /\/mydailycare(\/|$)/i.test(path) ? "video" : "request");
                return;
            }
            if (Date.now() - seenAt < SUCCESS_POPUP_MS) return;
            successPopupSeen.delete(popup);
            closeSuccessPopup(popup);
            sendCurrentPageContext(false);
            notifyTestContextChanged();
        });
    }

    function mustWaitForSuccessPopup(action) {
        if (isVideoAction(action)) return false;
        const name = action.action;
        const leavesPage = name === "navigate" || name.indexOf("food.") === 0 || name.indexOf("request.") === 0
            || name === "ui.click" && !POPUP_CONTROL_REGEX.test(String(action.label || "").trim());
        return leavesPage && isCallActive() && successPopups().length > 0;
    }

    function goToPage(page) {
        if (window.BedContext && typeof window.BedContext.go === "function") window.BedContext.go(page);
        else window.location.assign("/" + page);
    }

    function holdPopupFlush() {
        const original = window.flushPendingPopups;
        if (typeof original !== "function") return;
        const hold = function () { };
        window.flushPendingPopups = hold;
        setTimeout(function () {
            if (window.flushPendingPopups === hold) window.flushPendingPopups = original;
        }, 0);
    }

    function endOnCurrentScreen() {
        if (leavingCallScreen) return;
        const onCallScreen = isOnCallScreen();
        const stayUrl = onCallScreen ? "" : currentFrameUrl();
        noteFeedbackContext();
        const summary = Object.assign({
            connected: callWasConnected,
            expectFeedback: feedbackRequested,
            likelyFeedback: feedbackPending,
            expectVideo: videoPending || lastSubmission === "video",
            page: fallbackKind ? AFTER_CALL_PAGES[fallbackKind] : null,
            pageDelay: fallbackKind ? Math.max(0, AFTER_SUBMIT_REDIRECT_MS - (Date.now() - lastSubmissionAt)) : 0
        }, afterCallIds());

        lastSubmission = null;
        fallbackKind = null;
        videoPending = false;
        feedbackPending = false;
        feedbackRequested = false;
        callWasLive = false;
        callWasConnected = false;
        pendingSubmissions.clear();

        if (!onCallScreen) {
            suppressEndedUntil = Date.now() + 4000;
            if (typeof window.setState === "function") window.setState("idle");
            else document.body.setAttribute("data-state", "idle");
            document.body.removeAttribute("data-call-presentation");
        }
        setTouchLock(false);

        const handled = window.UnifiedAfterCall ? window.UnifiedAfterCall.end(summary) : false;

        if (!onCallScreen) {
            if (!handled && stayUrl) {
                leavingCallScreen = true;
                window.location.assign(stayUrl);
                return;
            }
            closeFrame();
            return;
        }
        updateFloatingBar();
    }

    function isOnCallScreen() {
        return isHomeHost() && !document.body.classList.contains("uai-non-home")
            && callPresentation !== "minimized" && !frameLayer.classList.contains("is-open")
            && Date.now() >= suppressEndedUntil;
    }

    const recentRequests = new Map();

    function isDuplicateRequest(action) {
        const id = action && action.request_id;
        if (!id) return false;
        const now = Date.now();
        recentRequests.forEach(function (entry, key) { if (now - entry.time > 60000) recentRequests.delete(key); });
        if (recentRequests.has(id)) return true;
        recentRequests.set(id, { time: now, name: action.action });
        return false;
    }

    function reportResult(action, success, result, error) {
        if (!action || !action.request_id) return;
        const submitted = pendingSubmissions.get(action.request_id);
        if (submitted) {
            pendingSubmissions.delete(action.request_id);
            if (success) markSubmission(submitted);
        }
        const known = recentRequests.get(action.request_id);
        const response = {
            request_id: action.request_id,
            action: action.action || (known && known.name) || "",
            success: !!success,
            result: result || null,
            error: error || null
        };
        sendCurrentPageContext(true);
        notifyTestContextChanged();
        window.dispatchEvent(new CustomEvent("unified-ai:action-result", { detail: response }));
        if (!isVoiceConnected()) return;

        window.sendVoiceAgentMessage(Object.assign({ type: "app_action_result" }, response));
    }

    function loadFrameUrl(targetUrl, target, action) {
        clearPendingNavigation(false, null, "Replaced by a newer navigation.");
        const wasOpen = frameLayer.classList.contains("is-open");
        latestFrameContext = null;
        lastSentContext = "";
        activeTarget = target;

        clearTimeout(incomingTimer);
        let targetFrame = frame;
        if (wasOpen) {
            if (!incomingFrame) incomingFrame = spareFrame;
            targetFrame = incomingFrame;
            targetFrame.style.visibility = "hidden";
        } else {
            incomingFrame = null;
            frame.style.visibility = "hidden";
        }

        pendingActions.forEach(function (pendingAction) {
            reportResult(pendingAction, false, null, "The module changed before this action could run.");
        });
        pendingActions = [];

        if (action) {
            if (action.action === "navigate" || action.action === "food.intent") {
                pendingNavigation = {
                    action: action,
                    result: { target: target, path: targetUrl.pathname },
                    fallbackTimer: null,
                    timeoutTimer: setTimeout(function () {
                        clearPendingNavigation(false, null, "The destination page took too long to load.");
                    }, NAVIGATION_TIMEOUT_MS)
                };
            } else {
                pendingActions.push(action);
            }
        }

        frameReady = false;
        pendingFrameSrc = targetUrl.pathname + targetUrl.search;
        updateFloatingBar();
        if (simulatedSession && testPanel) testPanel.hidden = false;
        targetFrame.src = targetUrl.toString();
        notifyTestContextChanged();
        return true;
    }

    function openModule(target, action) {
        const route = resolveRoute(target);
        if (!route) {
            reportResult(action, false, null, "Unsupported module.");
            return false;
        }
        const targetUrl = withContext(new URL(route, window.location.origin));
        if (action && (action.action === "navigate" || action.action === "food.intent")
            && (alreadyOnPath(targetUrl) || isCurrentPage(targetUrl))) {
            reportResult(action, true, { target: target, path: targetUrl.pathname, already: true });
            return true;
        }
        return loadFrameUrl(targetUrl, routeTargetForPath(route), action || null);
    }

    function openAppPage(page, extra) {
        const url = new URL(window.BedContext.url(page, extra), window.location.origin);
        if (!normalizeAppOrigin(url) || BLOCKED_ROUTE_REGEX.test(url.pathname)) return false;
        if (/^\/(?:home(?:\/index)?|ai\/chat)\/?$/i.test(url.pathname)) {
            showHomePreservingCall();
            return true;
        }
        if (/^\/FoodDining(?:\/Index)?\/?$/i.test(url.pathname)) {
            url.pathname = "/FoodDining/FoodDining";
        }
        withContext(url);
        return loadFrameUrl(url, routeTargetForPath(url.pathname), null);
    }

    function openAppUrl(value, navAction) {
        const path = String(value || "").trim();
        if (!path) return null;
        let targetUrl;
        try {
            targetUrl = new URL(path, window.location.origin);
        } catch (error) {
            return null;
        }
        if (!normalizeAppOrigin(targetUrl) || !targetUrl.pathname.startsWith("/")) return null;
        if (BLOCKED_ROUTE_REGEX.test(targetUrl.pathname)) return null;

        if (/^\/FoodDining(?:\/Index)?\/?$/i.test(targetUrl.pathname)) {
            targetUrl.pathname = "/FoodDining/FoodDining";
        }
        if (/\/(?:home(?:\/index)?|ai\/chat)\/?$/i.test(targetUrl.pathname)) {
            showHomePreservingCall();
            if (navAction) reportResult(navAction, true, { target: "home", path: "/Home/Index" });
            return { target: "home", deferred: true };
        }

        targetUrl.searchParams.delete("BedInfo");
        withContext(targetUrl);
        if (navAction && (alreadyOnPath(targetUrl) || isCurrentPage(targetUrl))) {
            reportResult(navAction, true, { target: routeTargetForPath(targetUrl.pathname), path: targetUrl.pathname, already: true });
            return { path: targetUrl.pathname, deferred: true };
        }
        loadFrameUrl(targetUrl, routeTargetForPath(targetUrl.pathname), navAction || null);
        return { path: targetUrl.pathname, deferred: !!navAction };
    }

    function dispatchToModule(target, action) {
        if (frameLayer.classList.contains("is-open") && activeTarget === target) {
            sendActionToFrame(action);
        } else {
            openModule(target, action);
        }
    }

    function isElementInteractable(element) {
        if (!element || element.closest("#unifiedAiModuleLayer")) return false;
        const style = window.getComputedStyle(element);
        if (style.visibility === "hidden") return false;
        if (isHiddenOnlyByCallOverlay(element)) return true;
        return style.display !== "none" && element.getClientRects().length > 0;
    }

    function findUiTarget(attribute, targetId) {
        if (!targetId) return null;
        return Array.from(document.querySelectorAll("[" + attribute + "]")).find(function (element) {
            return element.getAttribute(attribute) === targetId && isElementInteractable(element);
        }) || null;
    }

    function findByKey(attribute, keyHash) {
        if (!keyHash) return null;
        const matches = Array.from(document.querySelectorAll("[" + attribute + "][data-uai-key='" + keyHash + "']")).filter(isElementInteractable);
        return matches.length === 1 ? matches[0] : null;
    }

    function findTargetByLabelFallback(action, contextKey, attribute) {
        const expected = normalizeText(action.label).toLowerCase();
        if (!expected) return null;
        const loose = neutralText(expected);
        const context = homePageContext();
        const list = (context && context[contextKey] ? context[contextKey] : []).filter(function (item) { return !item.disabled; });
        let matches = list.filter(function (item) { return normalizeText(item.label).toLowerCase() === expected; });
        if (matches.length !== 1 && loose) {
            matches = list.filter(function (item) { return neutralText(item.label) === loose; });
        }
        if (matches.length !== 1) return null;
        return findUiTarget(attribute, matches[0].targetId);
    }

    function resolveHostTarget(attribute, action, contextKey, callback) {
        const previousKey = registry[action.targetId];
        const deadline = Date.now() + 1500;
        (function attempt() {
            let target = findUiTarget(attribute, action.targetId);
            if (!target) {
                homePageContext();
                target = findUiTarget(attribute, action.targetId)
                    || findByKey(attribute, previousKey)
                    || findTargetByLabelFallback(action, contextKey, attribute);
            }
            if (target) { callback(target); return; }
            if (Date.now() < deadline) { setTimeout(attempt, 150); return; }
            callback(null);
        })();
    }

    function executeHostUIAction(action) {
        if (action.action === "ui.click") {
            resolveHostTarget("data-unified-ai-target", action, "actions", function (target) {
                if (!target || target.disabled || target.getAttribute("aria-disabled") === "true") {
                    reportResult(action, false, null, "The selected visible action is no longer available.");
                    return;
                }
                const targetLabel = String(target.getAttribute("aria-label") || target.innerText || target.textContent || "").trim();
                if (isBlockedElement(target, targetLabel, elementRoute(target))) {
                    reportResult(action, false, null, "This action is blocked for patient session safety.");
                    return;
                }
                if (isHiddenOnlyByCallOverlay(target)
                    && !target.closest(".navBtn[data-page], a[href]")
                    && !/BedContext\.go\(/i.test(target.getAttribute("onclick") || "")) {
                    minimizeCall();
                } else if (!isHiddenOnlyByCallOverlay(target)) {
                    target.scrollIntoView({ behavior: "smooth", block: "center" });
                }
                target.click();
                reportResult(action, true, { clicked: targetLabel.slice(0, 90) });
            });
            return;
        }

        if (action.action === "ui.fill") {
            resolveHostTarget("data-unified-ai-field", action, "fields", function (target) {
                if (!target || target.disabled || target.readOnly) {
                    reportResult(action, false, null, "The selected visible field is no longer available.");
                    return;
                }
                const value = String(action.value == null ? "" : action.value).slice(0, 2000);
                target.scrollIntoView({ behavior: "smooth", block: "center" });
                target.focus({ preventScroll: true });
                if (target.isContentEditable) target.textContent = value;
                else target.value = value;
                target.dispatchEvent(new Event("input", { bubbles: true }));
                target.dispatchEvent(new Event("change", { bubbles: true }));
                reportResult(action, true, { filled: action.label || target.getAttribute("aria-label") || target.name || target.id });
            });
        }
    }

    function executeHostChoiceAction(action) {
        resolveHostTarget("data-unified-ai-choice", action, "choices", function (target) {
            const input = target instanceof HTMLInputElement ? target : target && target.control;
            if (!target || target.disabled || target.getAttribute("aria-disabled") === "true") {
                reportResult(action, false, null, "The selected visible choice is no longer available.");
                return;
            }
            if (!(input instanceof HTMLInputElement)) {
                reportResult(action, false, null, "The selected choice is not a supported checkbox or radio control.");
                return;
            }
            if (typeof action.checked !== "boolean" && action.checked !== "true" && action.checked !== "false") {
                reportResult(action, false, null, "A checked state is required for this choice.");
                return;
            }
            const requested = action.checked === true || action.checked === "true";
            if (input.type === "radio" && !requested) {
                reportResult(action, false, null, "A radio choice can only be selected, not cleared.");
                return;
            }
            if (input.checked !== requested) target.click();
            if (input.checked !== requested) {
                reportResult(action, false, null, "The page did not accept the requested choice.");
                return;
            }
            reportResult(action, true, { name: input.name || "", value: input.value || "", checked: input.checked });
        });
    }

    function selectHostOption(action) {
        const key = String(action.controlId || action.control || action.controlName || "").trim().toLowerCase();
        const requested = String(action.optionValue !== undefined ? action.optionValue
            : action.option !== undefined ? action.option : action.value == null ? "" : action.value).trim().toLowerCase();
        if (!key || !requested) {
            reportResult(action, false, null, "A visible dropdown and option are required.");
            return;
        }
        const matches = Array.from(document.querySelectorAll("select")).filter(function (select) {
            const style = window.getComputedStyle(select);
            if (style.display === "none" || style.visibility === "hidden" || !select.getClientRects().length
                || /bed|patient|room|uhid|user|token|password|doctor|physician|provider/i.test(
                    [select.id, select.name, select.getAttribute("aria-label")].join(" ")
                )) return false;
            const labels = Array.from(select.labels || []).map(function (label) { return label.textContent; });
            return [select.id, select.name, select.getAttribute("aria-label")].concat(labels)
                .some(function (label) { return String(label || "").trim().toLowerCase() === key; });
        });
        if (matches.length !== 1) {
            reportResult(action, false, null, matches.length ? "Dropdown name is ambiguous." : "Visible dropdown was not found.");
            return;
        }
        const select = matches[0];
        const options = Array.from(select.options).filter(function (option) {
            return !option.disabled && (String(option.value).trim().toLowerCase() === requested
                || String(option.textContent).trim().toLowerCase() === requested);
        });
        if (options.length !== 1) {
            reportResult(action, false, {
                options: Array.from(select.options).filter(function (option) {
                    return !option.disabled;
                }).map(function (option) { return { value: option.value, label: option.textContent.trim() }; })
            },
                options.length ? "Dropdown option is ambiguous." : "Dropdown option was not found.");
            return;
        }
        select.value = options[0].value;
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
        reportResult(action, true, { controlId: select.id || select.name, selected: options[0].textContent.trim() });
    }

    function sendActionToFrame(action) {
        if (!frame.contentWindow || !frameReady) {
            pendingActions.push(action);
            setTimeout(function () {
                const index = pendingActions.indexOf(action);
                if (index === -1) return;
                pendingActions.splice(index, 1);
                reportResult(action, false, null, "The page did not finish loading in time.");
            }, 10000);
            return;
        }

        frame.contentWindow.postMessage({
            type: "unified_ai_action",
            action: action
        }, window.location.origin);
    }

    function foodActionTarget(action, currentRoute) {
        if (action.action === "food.submit_order" && /\/FoodDining\/ReviewOrder\/?$/i.test(currentRoute)) {
            return "food_review";
        }
        const map = {
            "food.other_service": "food_other_services",
            "food.select_order_type": "food_order_type",
            "food.select_mode": "food_mode",
            "food.select_meal": "food_menu",
            "food.select_vendor": "food_menu",
            "food.select_diet": "food_menu",
            "food.select_language": "food_menu",
            "food.list_menu": "food_menu",
            "food.add_item": "food_menu",
            "food.set_quantity": "food_menu",
            "food.remove_item": "food_menu",
            "food.review_order": "food_menu",
            "food.submit_order": "food_menu"
        };
        return map[action.action] || "";
    }

    function handleAction(action) {
        if (!action || typeof action !== "object" || typeof action.action !== "string") return;
        if (isDuplicateRequest(action)) return;
        runAction(action);
    }

    function runAction(action, waitedMs) {
        const waited = waitedMs || 0;
        if (waited < SUCCESS_POPUP_MS * 3 && mustWaitForSuccessPopup(action)) {
            setTimeout(function () { runAction(action, waited + SUCCESS_POPUP_POLL_MS); }, SUCCESS_POPUP_POLL_MS);
            return;
        }

        const kind = submissionKind(action);
        if (kind) {
            if (action.request_id) pendingSubmissions.set(action.request_id, kind);
            else markSubmission(kind);
        }

        if (action.action === "video.play"
            || (action.action === "request.create" || action.action === "request.options") && isVideoModule(action.module)) {
            videoPending = true;
        }

        if (/feedback/i.test(action.action) || /feedback/i.test(String(action.module || ""))) {
            feedbackPending = true;
            feedbackRequested = true;
        }

        if (action.action === "video.play" || action.action === "video.stop") {
            if (action.action === "video.stop") {
                closeHostVideoPopup();
                if (frameLayer.classList.contains("is-open") && activeTarget === "video_request") {
                    sendActionToFrame(action);
                }
                reportResult(action, true, { stopped: true });
                return;
            }

            const handledOnHost = openHostVideoPopup(action);
            if (handledOnHost && !action.openModuleFrame) {
                videoPending = false;
                reportResult(action, true, { openedPopup: true, source: action.source || "host" });
                return;
            }

            dispatchToModule("video_request", action);
            return;
        }

        if (action.action === "food.intent") {
            const target = action.intent === "explore"
                ? "food_explore"
                : action.intent === "order"
                    ? "food_order_type"
                    : null;
            if (!target) {
                reportResult(action, false, null, "Food intent must be 'explore' or 'order'.");
                return;
            }
            openModule(target, action);
            return;
        }

        if (action.action === "navigate") {
            if (action.target && resolveRoute(action.target)) {
                openModule(action.target, action);
                return;
            }
            const destination = action.path || action.url || action.target;
            if (!openAppUrl(destination, action)) {
                reportResult(action, false, null, "The requested page is not a valid same-site route.");
            }
            return;
        }

        if (action.action === "ui.select") {
            if (!frameLayer.classList.contains("is-open")) {
                selectHostOption(action);
                return;
            }
            sendActionToFrame(action);
            return;
        }

        if (action.action === "ui.click" || action.action === "ui.fill" || action.action === "ui.set_choice") {
            if (frameLayer.classList.contains("is-open")) sendActionToFrame(action);
            else if (action.action === "ui.set_choice") executeHostChoiceAction(action);
            else executeHostUIAction(action);
            return;
        }

        if (action.action === "request.options" || action.action === "request.create") {
            const requestTargets = {
                room_comfort: "room_comfort",
                logistics: "logistics",
                food_other_services: "food_other_services"
            };
            const target = requestTargets[action.module] || (resolveRoute(action.module) ? action.module : null);
            if (!target) {
                reportResult(action, false, null, "Request module is not supported on this page.");
                return;
            }
            dispatchToModule(target, action);
            return;
        }

        if (action.action.indexOf("notification.") === 0) {
            if (frameLayer.classList.contains("is-open")) {
                sendActionToFrame(action);
            } else if (window.UnifiedNotifications && window.UnifiedNotifications.handleAction) {
                window.UnifiedNotifications.handleAction(action, function (success, result, error) {
                    reportResult(action, success, result, error);
                });
            } else {
                reportResult(action, false, null, "The notification service is not available on this page.");
            }
            return;
        }

        if (action.action.indexOf("feedback.") === 0) {
            dispatchToModule("feedback", action);
            return;
        }

        if (action.action.indexOf("food.") === 0) {
            const currentRoute = String(latestFrameContext && latestFrameContext.route || "");
            const targetKey = foodActionTarget(action, currentRoute);
            if (!targetKey) {
                reportResult(action, false, null, "Unsupported food action.");
                return;
            }
            const targetPath = resolveRoute(targetKey);
            if (frameLayer.classList.contains("is-open")
                && targetPath
                && currentRoute.toLowerCase() === targetPath.toLowerCase()) {
                sendActionToFrame(action);
            } else {
                const targetUrl = withContext(new URL(targetPath, window.location.origin));
                loadFrameUrl(targetUrl, targetKey, action);
            }
            return;
        }

        reportResult(action, false, null, "Unsupported app action.");
    }

    function activateLoadedFrame() {
        pendingFrameSrc = "";
        frameReady = true;
        frame.style.visibility = "visible";

        if (isRealCallActive() && callPresentation !== "minimized") setCallPresentation("minimized");

        frameLayer.classList.add("is-open");
        frameLayer.setAttribute("aria-hidden", "false");

        while (pendingActions.length) {
            frame.contentWindow.postMessage({
                type: "unified_ai_action",
                action: pendingActions.shift()
            }, window.location.origin);
        }
        if (pendingNavigation) {
            clearTimeout(pendingNavigation.fallbackTimer);
            pendingNavigation.fallbackTimer = setTimeout(function () {
                if (!pendingNavigation) return;
                clearPendingNavigation(true, { target: pendingNavigation.result.target, path: currentFramePath() || pendingNavigation.result.path });
            }, 900);
        }
        updateFloatingBar();
        notifyTestContextChanged();
    }

    function commitIncomingFrame() {
        if (!incomingFrame) return;
        clearTimeout(incomingTimer);
        const previous = frame;
        frame = incomingFrame;
        incomingFrame = null;
        spareFrame = previous;
        frame.style.zIndex = "2";
        previous.style.zIndex = "1";
        activateLoadedFrame();
        setTimeout(function () {
            if (previous === frame) return;
            previous.style.visibility = "hidden";
            if (previous.getAttribute("src") !== "about:blank") previous.src = "about:blank";
        }, 250);
    }

    function onFrameLoad(target) {
        if (isBlankFrame(target)) return;

        var actual = "";
        try { actual = target.contentWindow.location.pathname + target.contentWindow.location.search; }
        catch (error) { actual = ""; }
        if (pendingFrameSrc && actual && actual !== pendingFrameSrc) return;

        if (target === incomingFrame) {
            clearTimeout(incomingTimer);
            incomingTimer = setTimeout(commitIncomingFrame, INCOMING_READY_MS);
            return;
        }
        if (target !== frame) return;

        activateLoadedFrame();
    }

    function onFrameError(target) {
        if (isBlankFrame(target)) return;
        if (target === incomingFrame) {
            commitIncomingFrame();
            return;
        }
        if (target !== frame) return;
        pendingFrameSrc = "";
        frame.style.visibility = "visible";
        frameLayer.classList.add("is-open");
        frameLayer.setAttribute("aria-hidden", "false");
    }

    window.addEventListener("voice-agent:app-action", function (event) {
        handleAction(event.detail);
    });
    window.addEventListener("unified-ai:video-request", function (event) {
        const detail = event && event.detail && typeof event.detail === "object" ? event.detail : {};
        handleAction(Object.assign({
            action: detail.action || "video.play",
            source: detail.source || "external-api"
        }, detail));
    });
    window.addEventListener("voice-agent:transcript", function (event) {
        const detail = event.detail || {};
        if (isRealCallActive() && /feedback/i.test(String(detail.text || ""))) feedbackPending = true;
    });
    window.addEventListener("voice-agent:connection-state", function (event) {
        const detail = event.detail || {};
        if (detail.connected) callWasConnected = true;
        else if (callWasConnected && !openingChat && window.UnifiedAfterCall) holdPopupFlush();
        if (!detail.connected) { lastSentContext = ""; lastContextRoute = ""; }
        updateFloatingBar();
        if (detail.connected) sendCurrentPageContext(true);
    });

    window.addEventListener("unified-ai:order-confirmed", function (event) {
        if (isCallActive()) markSubmission("food");
        if (!isVoiceConnected()) return;
        window.sendVoiceAgentMessage({ type: "app_order_confirmed", confirmation: event.detail || {} });
    });

    window.addEventListener("message", function (event) {
        if (event.origin !== window.location.origin) return;
        if (!event.data || typeof event.data !== "object") return;
        const fromIncoming = !!incomingFrame && event.source === incomingFrame.contentWindow;
        if (!fromIncoming && event.source !== frame.contentWindow) return;
        if (fromIncoming) {
            if (event.data.type !== "unified_ai_page_context") return;
            commitIncomingFrame();
        }

        if (event.data.type === "unified_ai_action_result") {
            reportResult(event.data, event.data.success, event.data.result, event.data.error);
        } else if (event.data.type === "unified_ai_page_context") {
            latestFrameContext = event.data.context;
            if (latestFrameContext && latestFrameContext.route) {
                activeTarget = routeTargetForPath(latestFrameContext.route);
            }
            resolvePendingNavigation();
            sendCurrentPageContext(false);
            notifyTestContextChanged();
        } else if (event.data.type === "unified_ai_show_chat") {
            showChat();
        } else if (event.data.type === "unified_ai_show_home") {
            showHomePreservingCall();
        }
    });

    if (barEndButton) {
        barEndButton.addEventListener("click", function () {
            if (simulatedSession) {
                simulatedSession = false;
                updateFloatingBar();
                notifyTestContextChanged();
                return;
            }
            if (voiceNavSession) {
                endVoiceNavSession();
                return;
            }
            if (typeof window.endChat === "function") window.endChat();
            endOnCurrentScreen();
        });
    }

    if (barChatButton) barChatButton.addEventListener("click", goToChat);

    if (barMicButton) {
        barMicButton.addEventListener("click", function (event) {
            event.stopPropagation();
            const micButton = document.getElementById("micBtn");
            if (!simulatedSession && !voiceNavSession && isCallActive() && micButton) micButton.click();
            updateFloatingBar();
        });
    }

    if (floatingBar) {
        let barDrag = null;

        floatingBar.addEventListener("pointerdown", function (event) {
            if (!event.isPrimary || event.button !== 0) return;
            if (event.target.closest("#unifiedAiBarMicButton, #unifiedAiBarChatButton, #unifiedAiBarEndButton")) return;

            const rect = floatingBar.getBoundingClientRect();
            barDrag = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                left: rect.left,
                top: rect.top,
                nextLeft: rect.left,
                nextTop: rect.top,
                moved: false,
                captured: false,
                raf: null
            };
        }, true);

        floatingBar.addEventListener("pointermove", function (event) {
            if (!barDrag || barDrag.pointerId !== event.pointerId) return;
            const dx = event.clientX - barDrag.startX;
            const dy = event.clientY - barDrag.startY;
            if (!barDrag.moved && Math.hypot(dx, dy) < 5) return;

            if (!barDrag.moved) {
                barDrag.moved = true;
                floatingBar.classList.add("is-dragging");
                floatingBar.style.left = barDrag.left + "px";
                floatingBar.style.top = barDrag.top + "px";
                floatingBar.style.right = "auto";
                floatingBar.style.bottom = "auto";
                floatingBar.style.transform = "none";
                floatingBar.style.transition = "none";
                try {
                    floatingBar.setPointerCapture(event.pointerId);
                    barDrag.captured = true;
                } catch (_) { }
            }

            const pad = 12;
            const maxLeft = Math.max(pad, window.innerWidth - floatingBar.offsetWidth - pad);
            const maxTop = Math.max(pad, window.innerHeight - floatingBar.offsetHeight - pad);
            barDrag.nextLeft = Math.max(pad, Math.min(maxLeft, barDrag.left + dx));
            barDrag.nextTop = Math.max(pad, Math.min(maxTop, barDrag.top + dy));

            if (!barDrag.raf) {
                barDrag.raf = requestAnimationFrame(function () {
                    if (!barDrag) return;
                    barDrag.raf = null;
                    floatingBar.style.left = barDrag.nextLeft + "px";
                    floatingBar.style.top = barDrag.nextTop + "px";
                });
            }
        });

        const finishBarDrag = function (event) {
            if (!barDrag || barDrag.pointerId !== event.pointerId) return;
            if (barDrag.raf) {
                cancelAnimationFrame(barDrag.raf);
                barDrag.raf = null;
            }
            if (barDrag.captured) {
                try {
                    if (floatingBar.hasPointerCapture(event.pointerId)) {
                        floatingBar.releasePointerCapture(event.pointerId);
                    }
                } catch (_) { }
            }

            const wasMoved = barDrag.moved;
            floatingBar.classList.remove("is-dragging");
            floatingBar.style.transition = "";
            barDrag = null;

            if (wasMoved) {
                suppressReturnClickUntil = Date.now() + 350;
            }
        };

        floatingBar.addEventListener("pointerup", finishBarDrag);
        floatingBar.addEventListener("pointercancel", finishBarDrag);

        floatingBar.addEventListener("click", function (event) {
            if (event.target.closest("#unifiedAiBarMicButton, #unifiedAiBarChatButton, #unifiedAiBarEndButton")) return;

            if (Date.now() < suppressReturnClickUntil) {
                event.preventDefault();
                event.stopPropagation();
                return;
            }

            if (floatingBar.classList.contains("is-minimized")) {
                event.preventDefault();
                event.stopPropagation();
                window.dispatchEvent(new CustomEvent("unified-ai:expand-bar"));
            }
        }, true);
    }

    if (returnButton) {
        returnButton.addEventListener("click", function (event) {
            if (Date.now() < suppressReturnClickUntil) {
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            if (floatingBar && floatingBar.classList.contains("is-minimized")) {
                event.preventDefault();
                event.stopPropagation();
                window.dispatchEvent(new CustomEvent("unified-ai:expand-bar"));
                return;
            }
            showChat();
        });
    }

    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden" && isRealCallActive()) {
            setCallPresentation("minimized");
        } else if (document.visibilityState === "visible" && isRealCallActive()
            && !frameLayer.classList.contains("is-open")) {
            setCallPresentation("full");
        }
        updateFloatingBar();
    });

    const IGNORED_ATTRIBUTES = ["data-unified-ai-target", "data-unified-ai-field", "data-unified-ai-choice", "data-uai-key"];
    let homeContextTimer = null;
    const homeContextObserver = new MutationObserver(function (records) {
        if (frameLayer.classList.contains("is-open")) return;
        const relevantChanges = records.some(function (record) {
            const target = record.target instanceof Element ? record.target : record.target.parentElement;
            if (target && target.closest("#unifiedAiFloatingBar, #unifiedAiTestPanel, #unifiedAiTestLauncher")) return false;
            return record.type !== "attributes" || !IGNORED_ATTRIBUTES.includes(record.attributeName);
        });
        if (!relevantChanges) return;
        if (homeContextTimer) clearTimeout(homeContextTimer);
        homeContextTimer = setTimeout(function () {
            sendCurrentPageContext(false);
            notifyTestContextChanged();
        }, 300);
    });
    homeContextObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });

    document.addEventListener("click", function (event) {
        if (!isCallActive()) return;
        const element = event.target instanceof Element ? event.target : null;
        const navButton = element && element.closest(".navBtn[data-page]");
        if (navButton) {
            const page = navButton.getAttribute("data-page");
            if (BLOCKED_ROUTE_REGEX.test("/" + String(page || "").replace(/^\/+/, ""))
                || isBlockedElement(navButton, navButton.innerText || navButton.textContent, "")) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            openAppPage(page);
            return;
        }
        const link = element && element.closest("a[href]");
        if (!link || link.hasAttribute("download") || link.target === "_blank") return;

        const targetUrl = new URL(link.href, window.location.href);
        if (!normalizeAppOrigin(targetUrl)
            || targetUrl.hash && targetUrl.pathname === window.location.pathname) return;
        if (BLOCKED_ROUTE_REGEX.test(targetUrl.pathname)) return;
        if (/\/(?:home(?:\/index)?|ai\/chat)\/?$/i.test(targetUrl.pathname)) {
            event.preventDefault();
            event.stopImmediatePropagation();
            showHomePreservingCall();
            return;
        }

        withContext(targetUrl);
        event.preventDefault();
        event.stopImmediatePropagation();
        loadFrameUrl(targetUrl, routeTargetForPath(targetUrl.pathname), null);
    }, true);

    ["transitionend", "animationend"].forEach(function (type) {
        document.addEventListener(type, function (event) {
            if (!event.target.closest || !event.target.closest(".modal-overlay, .rs-modal-overlay")) return;
            sendCurrentPageContext(false);
            notifyTestContextChanged();
        }, true);
    });

    function endVoiceNavSession() {
        if (!voiceNavSession) return false;
        voiceNavSession = false;
        closeFrame();
        updateFloatingBar();
        notifyTestContextChanged();
        window.dispatchEvent(new CustomEvent("unified-ai:voice-nav-ended"));
        return true;
    }

    if ("serviceWorker" in navigator) {
        navigator.serviceWorker.addEventListener("message", function (event) {
            const data = event.data || {};
            if (data.type !== "push-open" || !data.url) return;
            let resolvedUrl = data.url;
            try {
                const parsed = new URL(data.url, window.location.origin);
                if (normalizeAppOrigin(parsed)) {
                    withContext(parsed);
                    parsed.searchParams.delete("Unified");
                    parsed.searchParams.delete("UnifiedAI");
                    resolvedUrl = parsed.toString();
                }
            } catch (e) { }
            if (isCallActive()) {
                if (!openAppUrl(resolvedUrl, null)) console.warn("Notification target is not a valid same-site route:", resolvedUrl);
            } else {
                window.location.href = resolvedUrl;
            }
        });
    }

    if (window.navigation && typeof window.navigation.addEventListener === "function") {
        window.navigation.addEventListener("navigate", function (event) {
            if (!isRealCallActive() || !event.cancelable || event.hashChange || event.formData) return;
            if (event.downloadRequest !== null && event.downloadRequest !== undefined) return;
            if (event.navigationType === "reload") {
                event.preventDefault();
                return;
            }
            if (event.navigationType !== "push" && event.navigationType !== "replace") return;
            if (event.destination.sameDocument) return;
            let destination;
            try { destination = new URL(event.destination.url); } catch (error) { return; }
            if (destination.origin !== window.location.origin) return;
            if (BLOCKED_ROUTE_REGEX.test(destination.pathname)) return;
            if (openAppUrl(destination.toString(), null)) event.preventDefault();
        });
    }

    window.addEventListener("submit", function (event) {
        const form = event.target;
        if (!isRealCallActive() || event.defaultPrevented || !(form instanceof HTMLFormElement)) return;
        const submitter = event.submitter;
        const method = String(submitter && submitter.getAttribute("formmethod") || form.getAttribute("method") || "get");
        if (method.toLowerCase() === "dialog" || form.getAttribute("target")
            || submitter && submitter.getAttribute("formtarget")) return;
        const targetUrl = new URL(submitter && submitter.getAttribute("formaction")
            || form.getAttribute("action") || window.location.href, window.location.href);
        if (!normalizeAppOrigin(targetUrl) || BLOCKED_ROUTE_REGEX.test(targetUrl.pathname)) return;

        frame.name = frame.id;
        if (frame.contentWindow) frame.contentWindow.name = frame.id;
        form.target = frame.id;
        latestFrameContext = null;
        lastSentContext = "";
        activeTarget = routeTargetForPath(targetUrl.pathname);
        frameReady = false;
        frameLayer.classList.add("is-open");
        frameLayer.setAttribute("aria-hidden", "false");
        setCallPresentation("minimized");
        updateFloatingBar();
        notifyTestContextChanged();
    });

    window.addEventListener("beforeunload", function (event) {
        if (!isRealCallActive()) return;
        event.preventDefault();
        event.returnValue = "";
    });

    window.UnifiedAIHost = {
        startVoiceNavSession: function () {
            if (isRealCallActive() || simulatedSession) return false;
            voiceNavSession = true;
            updateFloatingBar();
            notifyTestContextChanged();
            return true;
        },
        endVoiceNavSession: endVoiceNavSession,
        isVoiceNavActive: function () { return voiceNavSession; },
        isRealCallActive: isRealCallActive,
        isCallActive: isCallActive,
        openModule: openModule,
        showChat: showChat,
        minimizeCall: minimizeCall,
        handleAction: handleAction,
        getCurrentContext: currentPageContext,
        openVideoPopup: function (detail) {
            const payload = Object.assign({
                action: "video.play",
                source: "external-api"
            }, detail || {});
            const opened = openHostVideoPopup(payload);
            if (!opened) {
                dispatchToModule("video_request", payload);
            }
            window.dispatchEvent(new CustomEvent("unified-ai:video-opened", { detail: payload }));
            return true;
        },
        closeVideoPopup: function () {
            closeHostVideoPopup();
            if (frameLayer.classList.contains("is-open") && activeTarget === "video_request") {
                sendActionToFrame({ action: "video.stop" });
            }
            return true;
        },
        confirmOrder: function (detail) {
            window.dispatchEvent(new CustomEvent("unified-ai:order-confirmed", { detail: Object.assign({ source: "page" }, detail || {}) }));
        },
        startLocalTestSession: function () {
            if (!isLocalTestMode || document.body.getAttribute("data-state") === "connecting"
                || document.body.getAttribute("data-state") === "connected") return false;
            simulatedSession = true;
            updateFloatingBar();
            notifyTestContextChanged();
            return true;
        },
        endLocalTestSession: function () {
            if (!isLocalTestMode) return false;
            simulatedSession = false;
            closeFrame();
            updateFloatingBar();
            notifyTestContextChanged();
            return true;
        },
        isLocalTestSessionActive: function () {
            return simulatedSession;
        },
        isLocalTestMode: isLocalTestMode
    };

    const bodyObserver = new MutationObserver(function () {
        const state = document.body.getAttribute("data-state");
        const live = state === "connecting" || state === "connected";
        if (live && !callWasLive) {
            lastSubmission = null;
            fallbackKind = null;
            videoPending = false;
            feedbackPending = false;
            feedbackRequested = false;
            callWasConnected = false;
            pendingSubmissions.clear();
            if (window.UnifiedAfterCall) window.UnifiedAfterCall.start(afterCallIds());
            noteFeedbackContext();
        }
        if (!live && callWasLive) {
            callWasLive = false;
            if (!openingChat) {
                endOnCurrentScreen();
                return;
            }
        }
        if (state === "connected") callWasConnected = true;
        if (live) {
            callWasLive = true;
            simulatedSession = false;
            openingChat = false;
            leavingCallScreen = false;
            suppressEndedUntil = 0;
            if (voiceNavSession) endVoiceNavSession();
        } else if (state === "ended") {
            if (leavingCallScreen) return;
            if (!openingChat && !isOnCallScreen()) {
                endOnCurrentScreen();
                return;
            }
        } else if (state === "idle") {
            if (callPresentation === "minimized" && !frameLayer.classList.contains("is-open")) {
                setCallPresentation("full");
            }
        }
        updateFloatingBar();
        notifyTestContextChanged();
    });
    bodyObserver.observe(document.body, { attributes: true, attributeFilter: ["data-state"] });
    const statusElement = document.getElementById("callStatus");
    if (statusElement) {
        new MutationObserver(updateFloatingBar).observe(statusElement, {
            characterData: true,
            childList: true,
            subtree: true
        });
    }
    const micElement = document.getElementById("micBtn");
    if (micElement) {
        new MutationObserver(updateFloatingBar).observe(micElement, {
            attributes: true,
            attributeFilter: ["class"]
        });
    }
    callWasLive = isRealCallActive();
    callWasConnected = document.body.getAttribute("data-state") === "connected";
    if (callWasLive && window.UnifiedAfterCall) window.UnifiedAfterCall.start(afterCallIds());
    window.addEventListener("pageshow", function (event) {
        if (event.persisted) leavingCallScreen = false;
    });
    updateFloatingBar();
    setInterval(watchSuccessPopups, SUCCESS_POPUP_POLL_MS);
    setInterval(pollVideoDuringCall, VIDEO_POLL_MS);
    setInterval(pollAfterCallData, AFTER_CALL_POLL_MS);

    if (window.BedContext && typeof window.BedContext.go === "function") {
        const originalGo = window.BedContext.go.bind(window.BedContext);
        window.BedContext.go = function (page, extra) {
            const normalized = String(page || "").replace(/^\/+/, "").toLowerCase();
            if (isCallActive()) {
                if (normalized === "home" || normalized === "home/index" || normalized === "ai" || normalized === "ai/chat") {
                    showHomePreservingCall();
                    return;
                }
                if (BLOCKED_ROUTE_REGEX.test("/" + normalized)) {
                    originalGo(page, extra);
                    return;
                }
                openAppPage(page, extra);
                return;
            }
            originalGo(page, extra);
        };
    }

    (function initFloatingBarAutoMinimizeAndAura() {
        const bar = document.getElementById("unifiedAiFloatingBar");
        if (!bar) return;

        const barTimerEl = document.getElementById("unifiedAiBarTimer");
        const callTimerEl = document.getElementById("sessionTimer");
        const COLLAPSE_DELAY_MS = 10000;
        const VIEWPORT_PAD = 12;

        let collapseTimer = null;
        let timerInterval = null;
        let elapsedSeconds = 0;
        let wasConnected = false;
        let wasHidden = bar.hidden;

        function isCallScreenVisible() {
            const state = document.body.getAttribute("data-state");
            const presentation = document.body.getAttribute("data-call-presentation");
            const isMinimized = presentation === "minimized" || presentation === "popup";
            return (state === "connecting" || state === "connected" || state === "ended") && !isMinimized;
        }

        function createAuraElement() {
            if (bar.querySelector(".uai-minimized-aura")) return;

            const svgNs = "http://www.w3.org/2000/svg";
            const aura = document.createElement("div");
            aura.className = "uai-minimized-aura";
            aura.setAttribute("aria-hidden", "true");

            const svg = document.createElementNS(svgNs, "svg");
            svg.setAttribute("viewBox", "0 0 118 118");

            const outerCircle = document.createElementNS(svgNs, "circle");
            outerCircle.setAttribute("class", "uai-aura-ring-outer");
            outerCircle.setAttribute("cx", "59");
            outerCircle.setAttribute("cy", "59");
            outerCircle.setAttribute("r", "55");
            outerCircle.setAttribute("fill", "none");
            outerCircle.setAttribute("stroke", "rgba(46, 224, 210, 0.35)");
            outerCircle.setAttribute("stroke-width", "1.25");

            const innerCircle = document.createElementNS(svgNs, "circle");
            innerCircle.setAttribute("class", "uai-aura-ring-inner");
            innerCircle.setAttribute("cx", "59");
            innerCircle.setAttribute("cy", "59");
            innerCircle.setAttribute("r", "36.5");
            innerCircle.setAttribute("fill", "none");
            innerCircle.setAttribute("stroke", "rgba(0, 240, 255, 0.3)");
            innerCircle.setAttribute("stroke-width", "1");

            const raysGroup = document.createElementNS(svgNs, "g");
            raysGroup.setAttribute("class", "uai-aura-rays");

            const cx = 59;
            const cy = 59;
            const innerR = 37;
            const rayCount = 40;
            const lengths = [6, 13, 4.5, 16, 7.5, 11.5, 4, 14.5, 6.5, 10];

            for (let i = 0; i < rayCount; i++) {
                const angle = (i * 360 / rayCount) * (Math.PI / 180);
                const len = lengths[i % lengths.length];
                const width = (i % 4 === 0) ? "2.2" : (i % 2 === 0 ? "1.6" : "1.25");
                const x1 = cx + Math.cos(angle) * innerR;
                const y1 = cy + Math.sin(angle) * innerR;
                const x2 = cx + Math.cos(angle) * (innerR + len);
                const y2 = cy + Math.sin(angle) * (innerR + len);

                const line = document.createElementNS(svgNs, "line");
                line.setAttribute("x1", x1.toFixed(2));
                line.setAttribute("y1", y1.toFixed(2));
                line.setAttribute("x2", x2.toFixed(2));
                line.setAttribute("y2", y2.toFixed(2));
                line.setAttribute("stroke-width", width);
                raysGroup.appendChild(line);
            }

            svg.appendChild(outerCircle);
            svg.appendChild(innerCircle);
            svg.appendChild(raysGroup);
            aura.appendChild(svg);
            bar.insertBefore(aura, bar.firstChild);
        }

        function getMaxExpandedWidth() {
            const rootStyle = getComputedStyle(document.documentElement);
            const cssMax = parseFloat(rootStyle.getPropertyValue("--uai-bar-max-width")) || 500;
            return Math.min(cssMax, Math.max(240, window.innerWidth - VIEWPORT_PAD * 2));
        }

        function clampBarCoords(left, top, targetWidth, targetHeight) {
            const rect = bar.getBoundingClientRect();
            const w = targetWidth || rect.width;
            const h = targetHeight || rect.height;
            const maxLeft = Math.max(VIEWPORT_PAD, window.innerWidth - w - VIEWPORT_PAD);
            const maxTop = Math.max(VIEWPORT_PAD, window.innerHeight - h - VIEWPORT_PAD);
            return {
                left: Math.min(Math.max(VIEWPORT_PAD, left), maxLeft),
                top: Math.min(Math.max(VIEWPORT_PAD, top), maxTop)
            };
        }

        function keepBarInsideViewport(targetWidth) {
            if (!bar.style.left || !bar.style.top) return;
            const rect = bar.getBoundingClientRect();
            const clamped = clampBarCoords(
                parseFloat(bar.style.left),
                parseFloat(bar.style.top),
                targetWidth || rect.width,
                rect.height
            );
            bar.style.left = clamped.left + "px";
            bar.style.top = clamped.top + "px";
        }

        function minimizeBar() {
            if (bar.hidden || isCallScreenVisible() || bar.classList.contains("is-dragging")) return;
            createAuraElement();
            const rect = bar.getBoundingClientRect();
            const minSize = window.innerWidth <= 480 ? 62 : 66;
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const clamped = clampBarCoords(centerX - minSize / 2, centerY - minSize / 2, minSize, minSize);
            bar.style.left = clamped.left + "px";
            bar.style.top = clamped.top + "px";
            bar.style.right = "auto";
            bar.style.bottom = "auto";
            bar.style.transform = "none";
            bar.classList.add("is-minimized");
        }

        function expandBar() {
            bar.style.transition = "";
            bar.classList.remove("is-minimized");
            if (!bar.style.left && !bar.style.top) {
                bar.style.right = "";
                bar.style.bottom = "";
                bar.style.transform = "";
                resetCollapseTimer();
                return;
            }
            const rect = bar.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const estExpandedWidth = getMaxExpandedWidth();
            const clamped = clampBarCoords(centerX - estExpandedWidth / 2, rect.top, estExpandedWidth, rect.height);
            bar.style.left = clamped.left + "px";
            bar.style.top = clamped.top + "px";
            bar.style.right = "auto";
            bar.style.bottom = "auto";
            bar.style.transform = "none";
            requestAnimationFrame(() => keepBarInsideViewport());
            resetCollapseTimer();
        }

        function syncSpeakingState() {
            if (!bar) return;
            const state = document.body.getAttribute("data-state");
            const callLayerEl = document.getElementById("callLayer");
            const layerStatus = String((callLayerEl && callLayerEl.getAttribute("data-status")) || "").toLowerCase();
            const statusText = String((document.getElementById("unifiedAiBarStatus") && document.getElementById("unifiedAiBarStatus").textContent)
                || (document.getElementById("callStatus") && document.getElementById("callStatus").textContent)
                || "").toLowerCase();
            const micEl = document.getElementById("micBtn");
            const isMuted = !!(micEl && micEl.classList.contains("muted"))
                || !!(barMicButton && barMicButton.classList.contains("is-muted"));

            const isActive = !bar.hidden && state === "connected";
            const isSpeaking = isActive
                && (document.body.classList.contains("uai-speaking")
                    || document.body.getAttribute("data-speaking") === "true"
                    || layerStatus === "speaking"
                    || /\bspeaking\b/.test(statusText));

            const vadSpeaking = !!(window.Dial50VAD && typeof window.Dial50VAD.getState === "function"
                && window.Dial50VAD.getState().isSpeaking);
            const isListening = isActive
                && !isSpeaking
                && !isMuted
                && (layerStatus === "listening" || /\blistening\b/.test(statusText));
            const isUserSpeaking = isActive
                && !isSpeaking
                && !isMuted
                && (vadSpeaking || document.body.classList.contains("uai-user-speaking"));

            bar.classList.toggle("is-speaking", isSpeaking);
            bar.classList.toggle("is-listening", isListening || isUserSpeaking);
            bar.classList.toggle("is-user-speaking", isUserSpeaking);
        }

        setInterval(syncSpeakingState, 200);

        function resetCollapseTimer() {
            clearTimeout(collapseTimer);
            if (!bar.hidden && !bar.classList.contains("is-minimized") && !isCallScreenVisible() && !bar.classList.contains("is-dragging")) {
                collapseTimer = setTimeout(minimizeBar, COLLAPSE_DELAY_MS);
            }
        }

        function formatDuration(totalSec) {
            const mins = Math.floor(totalSec / 60);
            const secs = totalSec % 60;
            return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
        }

        function parseCallTimerSeconds() {
            if (!callTimerEl) return null;
            const raw = String(callTimerEl.textContent || "").trim();
            const m = raw.match(/^(\d{1,2}):(\d{2})$/);
            if (!m) return null;
            const sec = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
            return Number.isFinite(sec) ? sec : null;
        }

        function syncTimerDisplay() {
            if (!barTimerEl) return;
            const state = document.body.getAttribute("data-state");
            if (state !== "connected") {
                barTimerEl.textContent = "";
                barTimerEl.hidden = true;
                return;
            }

            const callSec = parseCallTimerSeconds();
            if (callSec !== null && callSec >= 1 && callSec <= elapsedSeconds + 2) {
                elapsedSeconds = Math.max(elapsedSeconds, callSec);
            }

            if (elapsedSeconds < 1) {
                barTimerEl.textContent = "";
                barTimerEl.hidden = true;
                return;
            }

            const prevRect = bar.getBoundingClientRect();
            const prevCenterX = prevRect.left + prevRect.width / 2;
            const wasHiddenBadge = barTimerEl.hidden;

            barTimerEl.textContent = formatDuration(elapsedSeconds);
            barTimerEl.hidden = false;

            if (wasHiddenBadge && !bar.classList.contains("is-minimized") && !bar.classList.contains("is-dragging")) {
                requestAnimationFrame(() => {
                    const nextRect = bar.getBoundingClientRect();
                    const deltaX = prevCenterX - (nextRect.left + nextRect.width / 2);
                    if (Math.abs(deltaX) > 0.5) {
                        const currentLeft = parseFloat(bar.style.left);
                        if (Number.isFinite(currentLeft)) {
                            const clamped = clampBarCoords(
                                currentLeft + deltaX,
                                parseFloat(bar.style.top) || nextRect.top,
                                nextRect.width,
                                nextRect.height
                            );
                            bar.style.left = clamped.left + "px";
                            bar.style.top = clamped.top + "px";
                            bar.style.right = "auto";
                            bar.style.transform = "none";
                        }
                    }
                });
            }
        }

        function startBarTimer() {
            if (!barTimerEl) return;
            const state = document.body.getAttribute("data-state");
            if (state !== "connected") {
                stopBarTimer();
                return;
            }
            if (!wasConnected) {
                elapsedSeconds = 0;
                wasConnected = true;
            }
            syncTimerDisplay();
            if (timerInterval) return;

            timerInterval = setInterval(() => {
                const currentState = document.body.getAttribute("data-state");
                if (currentState !== "connected") {
                    stopBarTimer();
                    return;
                }
                elapsedSeconds++;
                syncTimerDisplay();
            }, 1000);
        }

        function stopBarTimer() {
            if (timerInterval) {
                clearInterval(timerInterval);
                timerInterval = null;
            }
            elapsedSeconds = 0;
            wasConnected = false;
            if (barTimerEl) {
                barTimerEl.textContent = "";
                barTimerEl.hidden = true;
            }
        }

        function evaluateTimerState() {
            const state = document.body.getAttribute("data-state");
            if (state === "connected") {
                startBarTimer();
            } else {
                stopBarTimer();
            }
            syncSpeakingState();
            resetCollapseTimer();
        }

        window.addEventListener("unified-ai:expand-bar", expandBar);
        bar.addEventListener("pointerdown", () => clearTimeout(collapseTimer), true);
        bar.addEventListener("pointerup", () => {
            requestAnimationFrame(() => keepBarInsideViewport());
            resetCollapseTimer();
        });
        bar.addEventListener("mouseenter", () => clearTimeout(collapseTimer));
        bar.addEventListener("mouseleave", resetCollapseTimer);
        bar.addEventListener("transitionend", (e) => {
            if (e.propertyName === "width" || e.propertyName === "max-width") {
                keepBarInsideViewport();
            }
        });
        window.addEventListener("resize", () => keepBarInsideViewport());

        new MutationObserver(() => {
            if (bar.hidden === wasHidden) return;
            wasHidden = bar.hidden;
            if (!bar.hidden) {
                expandBar();
            } else {
                clearTimeout(collapseTimer);
                bar.classList.remove("is-minimized");
                bar.classList.remove("is-dragging");
            }
        }).observe(bar, { attributes: true, attributeFilter: ["hidden"] });

        function attachBodyObserver() {
            if (!document.body) return;
            new MutationObserver((mutations) => {
                for (let i = 0; i < mutations.length; i++) {
                    const attr = mutations[i].attributeName;
                    if (attr === "data-state" || attr === "data-call-presentation") {
                        evaluateTimerState();
                    }
                }
            }).observe(document.body, { attributes: true });
        }

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", () => {
                attachBodyObserver();
                evaluateTimerState();
            }, { once: true });
        } else {
            attachBodyObserver();
            evaluateTimerState();
        }

        if (!bar.hidden) resetCollapseTimer();
    })();
})();