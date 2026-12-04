(function () {
    if (window.UnifiedAfterCall || window.self !== window.top) return;

    var STATE_KEY = "uaiAfterCall";
    var STATE_MAX_AGE_MS = 10 * 60 * 1000;
    var FAST_POLL_MS = 600;
    var SLOW_POLL_MS = 2000;
    var FAST_WINDOW_MS = 15000;
    var WAIT_EXPECTED_MS = 90000;
    var WAIT_DEFAULT_MS = 45000;
    var VIDEO_PAGE_HOLD_MS = 8000;
    var TALK_AGAIN_GRACE_MS = 12000;
    var REQUEST_TIMEOUT_MS = 8000;
    var FEEDBACK_PAGE = "DischargeFeedback";
    var LIBRARY_PAGE = "MyLibrary/Index";
    var FEEDBACK_PATH_REGEX = /\/dischargefeedback(\/|$)/i;
    var LIBRARY_PATH_REGEX = /\/mylibrary(\/|$)/i;

    var ID_KEYS = ["feedbackid", "id"];
    var TITLE_KEYS = ["category", "categoryname", "feedbackcategory", "department", "departmentname", "servicename", "service", "section", "topic", "area", "module", "questioncategory", "title", "question", "questiontext"];
    var TEXT_KEYS = ["patientfeedbacksummary", "feedbacksummary", "comment", "comments", "feedbackcomment", "feedbackcomments", "usercomment", "feedbacktext", "feedback", "remarks", "remark", "userresponse", "response", "reason", "description", "notes", "text", "message", "summary"];
    var MOOD_KEYS = ["sentiment", "mood", "satisfaction", "satisfactionlevel", "rating", "experience", "feedbacktype", "feedbackstatus", "status", "type", "answer"];
    var MOODS = {
        satisfied: { label: "Satisfied", icon: "fa-face-smile", strict: ["satisfied", "verysatisfied", "positive", "satisfactory"], loose: ["happy", "good", "excellent"] },
        neutral: { label: "Neutral", icon: "fa-face-meh", strict: ["neutral", "na", "notapplicable"], loose: ["average", "okay", "ok", "mixed"] },
        unsatisfied: { label: "Unsatisfied", icon: "fa-face-frown", strict: ["unsatisfied", "dissatisfied", "verydissatisfied", "veryunsatisfied", "notsatisfied", "negative"], loose: ["unhappy", "bad", "poor"] }
    };
    var MOOD_IMAGES = {
        satisfied: "/images/voice-agent/satisfaction.png",
        neutral: "/images/voice-agent/neutral.png",
        unsatisfied: "/images/voice-agent/Dissapointment.png"
    };
    var HIDDEN_ID_REGEX = /(^id$|_id$|Id$|ID$)/;
    var HIDDEN_DATE_REGEX = /(^date$|^time$|^timestamp$|Date$|Time$|Timestamp$|At$|On$|_date$|_time$|_at$|_on$)/;
    var HIDDEN_NAME_REGEX = /^(bed|bedno|bednumber|bedname|roombed|patientname|patientno|patientnumber|patientmobile|patientphone|tenant|hospital|session|device|token|mrn|uhid|success|createdby|updatedby|modifiedby|language|source)$/i;

    var memory = {};
    var watchTimer = null;
    var pageTimer = null;
    var watchRun = 0;
    var leaving = false;
    var duringCallBusy = false;
    var elements = null;
    var renderedFeedback = "";
    var renderedVideo = "";

    function storageGet(key) {
        try {
            var value = sessionStorage.getItem(key);
            return value === null ? memory[key] || null : value;
        } catch (e) {
            return memory[key] || null;
        }
    }

    function storageSet(key, value) {
        memory[key] = value;
        try { sessionStorage.setItem(key, value); } catch (e) { }
    }

    function storageRemove(key) {
        delete memory[key];
        try { sessionStorage.removeItem(key); } catch (e) { }
    }

    function isCallLive() {
        var state = document.body && document.body.getAttribute("data-state");
        return state === "connecting" || state === "connected";
    }

    function currentIds() {
        var context = window.BedContext && typeof window.BedContext.get === "function" ? window.BedContext.get() : {};
        var taskBed = window.BedContext && typeof window.BedContext.taskBedId === "function" ? window.BedContext.taskBedId() : "";
        return {
            bedId: String(context.bedId || taskBed || ""),
            bedNo: String(taskBed || context.bedId || "")
        };
    }

    function load() {
        try {
            var state = JSON.parse(storageGet(STATE_KEY) || "null");
            if (!state) return null;
            var bedId = currentIds().bedId;
            if (Date.now() - state.updatedAt > STATE_MAX_AGE_MS || bedId && state.bedId !== bedId) {
                storageRemove(STATE_KEY);
                return null;
            }
            return state;
        } catch (e) {
            return null;
        }
    }

    function save(state) {
        state.updatedAt = Date.now();
        storageSet(STATE_KEY, JSON.stringify(state));
    }

    function createState(info) {
        var ids = currentIds();
        return {
            bedId: String(info && info.bedId || ids.bedId),
            bedNo: String(info && info.bedNo || ids.bedNo),
            callId: Date.now() + Math.random(),
            phase: "call",
            updatedAt: Date.now(),
            endedAt: 0,
            waitMs: 0,
            baseline: { feedbackReady: false, feedback: [], videoReady: false, video: "" },
            requestFeedback: false,
            expectFeedback: false,
            likelyFeedback: false,
            expectVideo: false,
            videoArrived: false,
            feedback: null,
            placeholder: false,
            feedbackDone: false,
            hostedFeedback: false,
            hostedVideo: false,
            videos: [],
            closedVideos: [],
            page: null,
            pageAt: 0,
            talkAgainAt: 0
        };
    }

    function readSeenFeedback(bedId) {
        try { return JSON.parse(storageGet("uaiSeenFeedback_" + bedId) || "[]"); } catch (e) { return []; }
    }

    function writeSeenFeedback(bedId, entries) {
        var seen = readSeenFeedback(bedId).concat(entries.map(signature));
        storageSet("uaiSeenFeedback_" + bedId, JSON.stringify(seen.slice(-200)));
    }

    function readSeenVideo(bedNo) {
        return storageGet("lastPlayedVideoReqId_" + bedNo) || "";
    }

    function writeSeenVideo(bedNo, key) {
        storageSet("lastPlayedVideoReqId_" + bedNo, String(key || ""));
    }

    function isEmpty(value) {
        return value === null || value === undefined || String(value).trim() === "";
    }

    function normalizeName(value) {
        return String(value).toLowerCase().replace(/[^a-z]/g, "");
    }

    function humanize(key) {
        return String(key).replace(/[_-]+/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").trim();
    }

    function parseNested(value) {
        if (typeof value !== "string") return value;
        var text = value.trim();
        if (!/^[\[{]/.test(text)) return value;
        try { return JSON.parse(text); } catch (e) { return value; }
    }

    function isHiddenKey(key) {
        return HIDDEN_ID_REGEX.test(key) || HIDDEN_DATE_REGEX.test(key) || HIDDEN_NAME_REGEX.test(key);
    }

    function findMood(value, allowLoose) {
        var word = normalizeName(value);
        return Object.keys(MOODS).find(function (mood) {
            return MOODS[mood].strict.indexOf(word) !== -1 || allowLoose && MOODS[mood].loose.indexOf(word) !== -1;
        }) || "";
    }

    function takeFirst(values, names) {
        for (var i = 0; i < names.length; i++) {
            var index = values.findIndex(function (entry) { return entry.name === names[i]; });
            if (index !== -1) return values.splice(index, 1)[0].value;
        }
        return "";
    }

    function collectEntries(record, fallbackTitle, id, entries) {
        record = parseNested(record);
        if (isEmpty(record)) return;
        if (Array.isArray(record)) {
            record.forEach(function (item) { collectEntries(item, fallbackTitle, id, entries); });
            return;
        }
        if (typeof record !== "object") {
            entries.push({ id: id, title: fallbackTitle, mood: "", text: String(record).trim() });
            return;
        }

        var values = [];
        var children = [];
        var mood = "";

        Object.keys(record).forEach(function (key) {
            var value = parseNested(record[key]);
            if (isEmpty(value) || isHiddenKey(key)) return;
            if (typeof value === "object") {
                children.push({ title: Array.isArray(value) ? "" : humanize(key), value: value });
                return;
            }
            if (typeof value === "boolean") return;
            var name = normalizeName(key);
            if (!mood && TEXT_KEYS.indexOf(name) === -1 && TITLE_KEYS.indexOf(name) === -1) {
                mood = findMood(value, MOOD_KEYS.indexOf(name) !== -1);
                if (mood) return;
            }
            values.push({ name: name, value: String(value).trim() });
        });

        var title = takeFirst(values, TITLE_KEYS);
        var text = takeFirst(values, TEXT_KEYS);
        values = values.filter(function (entry) {
            return entry.name !== "feedbacksummary" && entry.name !== "patientfeedbacksummary";
        });

        if (children.length && !text) {
            children.forEach(function (child) { collectEntries(child.value, child.title || title || fallbackTitle, id, entries); });
            return;
        }

        var others = values.filter(function (entry) {
            return MOOD_KEYS.indexOf(entry.name) === -1 && /[^\d\s.,:\/-]/.test(entry.value);
        });
        if (!text && others.length) {
            others.sort(function (first, second) { return second.value.length - first.value.length; });
            text = others[0].value;
        }
        title = title || fallbackTitle;
        if (mood || text) entries.push({ id: id, title: title, mood: mood, text: text });
        children.forEach(function (child) { collectEntries(child.value, child.title, id, entries); });
    }

    function signature(entry) {
        return [entry.id, entry.title, entry.mood, entry.text].join("|");
    }

    function toEntries(result) {
        var data = result;
        if (!Array.isArray(result)) {
            if (!result || result.success === false) return [];
            data = result.data !== undefined ? result.data : result.Data !== undefined ? result.Data : result.result;
        }
        data = parseNested(data);
        if (!data || typeof data !== "object") return [];
        var entries = [];
        var known = {};
        (Array.isArray(data) ? data : [data]).forEach(function (row) {
            var id = "";
            if (row && typeof row === "object") {
                ID_KEYS.some(function (wanted) {
                    var key = Object.keys(row).find(function (name) { return normalizeName(name) === wanted; });
                    if (key && !isEmpty(row[key])) id = String(row[key]);
                    return !!id;
                });
            }
            collectEntries(row, "", id, entries);
        });
        return entries.filter(function (entry) {
            var key = signature(entry);
            if (known[key]) return false;
            known[key] = true;
            return true;
        });
    }

    function getJson(url) {
        var controller = window.AbortController ? new AbortController() : null;
        var timer = controller ? setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS) : null;
        return fetch(url, { cache: "no-store", signal: controller ? controller.signal : undefined })
            .then(function (response) { return response.ok ? response.json() : null; })
            .catch(function () { return null; })
            .then(function (result) {
                clearTimeout(timer);
                return result;
            });
    }

    function fetchFeedback(bedId) {
        if (!bedId) return Promise.resolve(null);
        return getJson("/AIFeedback/GetLatestFeedback?bedNo=" + encodeURIComponent(bedId))
            .then(function (result) { return result ? toEntries(result) : null; });
    }

    function fetchVideo(bedNo) {
        if (!bedNo) return Promise.resolve(null);
        return getJson("/Home/CheckLatestVideo?bedNo=" + encodeURIComponent(bedNo)).then(function (result) {
            if (!result) return null;
            if (!result.hasVideo || !result.videoLinks) return { key: "" };
            var links = Array.isArray(result.videoLinks) ? result.videoLinks.join(" ") : String(result.videoLinks);
            return { key: String(result.requestId || links), links: links, title: String(result.categoryName || "") };
        });
    }

    function applyFeedback(state, entries) {
        if (!entries || !entries.length) return;
        var seen = readSeenFeedback(state.bedId);
        var fresh = [];
        if (state.baseline.feedbackReady) {
            fresh = entries.filter(function (entry) {
                var key = signature(entry);
                return state.baseline.feedback.indexOf(key) === -1 && seen.indexOf(key) === -1;
            });
        } else if (state.expectFeedback || state.likelyFeedback) {
            fresh = entries.filter(function (entry) {
                return entry.id === entries[0].id && seen.indexOf(signature(entry)) === -1;
            });
        }
        if (!fresh.length) return;
        var ids = fresh.map(function (entry) { return entry.id; });
        state.feedback = entries.filter(function (entry) {
            return entry.id ? ids.indexOf(entry.id) !== -1 : fresh.indexOf(entry) !== -1;
        });
        state.placeholder = false;
    }

    function applyVideo(state, video) {
        if (!video || !video.key) return;
        var isNew = state.expectVideo || state.baseline.videoReady && video.key !== state.baseline.video;
        if (!isNew || video.key === readSeenVideo(state.bedNo) || state.closedVideos.indexOf(video.key) !== -1) return;
        state.videoArrived = true;
        if (!state.videos.some(function (item) { return item.key === video.key; })) state.videos.push(video);
    }

    function captureBaseline(callId) {
        var state = load();
        if (!state || state.callId !== callId) return;
        if (!state.baseline.feedbackReady) {
            fetchFeedback(state.bedId).then(function (entries) {
                var latest = load();
                if (!entries || !latest || latest.callId !== callId || latest.baseline.feedbackReady) return;
                latest.baseline.feedbackReady = true;
                latest.baseline.feedback = entries.map(signature);
                save(latest);
            });
        }
        if (!state.baseline.videoReady) {
            fetchVideo(state.bedNo).then(function (video) {
                var latest = load();
                if (!video || !latest || latest.callId !== callId || latest.baseline.videoReady) return;
                latest.baseline.videoReady = true;
                latest.baseline.video = video.key;
                save(latest);
            });
        }
    }

    function createElement(tag, className, text) {
        var element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function addStyles() {
        if (document.getElementById("uaiPopupStyle")) return;
        var style = createElement("style");
        style.id = "uaiPopupStyle";
        style.textContent = [
            ".uai-popup{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;text-align:left}",
            ".uai-popup *{box-sizing:border-box}",
            ".uai-popup[hidden],.uai-popup [hidden]{display:none!important}",
            "#uaiFeedbackPopup{background:rgba(15,23,42,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}",
            "#uaiFeedbackPopup .uai-card{position:relative;display:flex;flex-direction:column;width:100%;max-width:560px;max-height:100%;margin:0;padding:32px 30px 26px;border-radius:24px;background:#fff;box-shadow:0 20px 50px rgba(0,0,0,.25)}",
            "#uaiFeedbackPopup .uai-close{position:absolute;top:22px;right:22px;width:36px;height:36px;min-width:36px;margin:0;padding:0;display:flex;align-items:center;justify-content:center;border:none;border-radius:50%;background:#f1f5f9;color:#64748b;font-size:24px;font-weight:700;line-height:1;cursor:pointer}",
            "#uaiFeedbackPopup .uai-title{margin:0 44px 8px 4px;padding:0;font-size:24px;line-height:1.25;font-weight:800;color:#172033;text-align:left}",
            "#uaiFeedbackPopup .uai-sub{margin:0 4px 22px;padding:0;font-size:14px;line-height:1.45;color:#5f6b7c;text-align:left}",
            "#uaiFeedbackPopup .uai-items{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}",
            "#uaiFeedbackPopup .uai-item{margin:0;padding:20px;border:1px solid #eef2f8;border-radius:16px;background:#f6f9fd;overflow-wrap:anywhere}",
            "#uaiFeedbackPopup .uai-item+.uai-item{margin-top:24px}",
            "#uaiFeedbackPopup .uai-item-head{display:flex;align-items:center;justify-content:space-between;gap:12px}",
            "#uaiFeedbackPopup .uai-item-title{min-width:0;font-size:16px;font-weight:700;line-height:1.3;color:#111827}",
            "#uaiFeedbackPopup .uai-mood{display:inline-flex;align-items:center;flex-shrink:0;gap:10px;margin-left:auto;font-size:14px;font-weight:700}",
            "#uaiFeedbackPopup .uai-mood i{font-size:18px}",
            "#uaiFeedbackPopup .uai-mood.satisfied{color:#059669}",
            "#uaiFeedbackPopup .uai-mood.neutral{color:#d97706}",
            "#uaiFeedbackPopup .uai-mood.unsatisfied{color:#e11d48}",
            "#uaiFeedbackPopup .uai-text{margin:12px 0 0;padding:0;font-size:14px;line-height:1.5;color:#5b6779;white-space:pre-line;text-align:left}",
            "#uaiFeedbackPopup .uai-status{padding:26px 8px;text-align:center;font-size:14px;color:#64748b}",
            "#uaiFeedbackPopup .uai-actions{display:flex;flex-direction:column;align-items:center;gap:4px;margin-top:24px;flex-shrink:0}",
            "#uaiFeedbackPopup .uai-link{display:inline-flex;align-items:center;justify-content:center;gap:9px;width:100%;min-height:44px;margin:0;padding:8px 14px;border:none;border-radius:12px;background:transparent;color:#475569;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;box-shadow:none}",
            "#uaiFeedbackPopup .uai-link:hover{background:#f8fafc}",
            "#uaiVideoPopup{background:rgba(0,0,0,.82)}",
            "#uaiVideoPopup .uai-video-modal{display:flex;flex-direction:column;width:100%;max-width:560px;max-height:100%}",
            "#uaiVideoPopup .uai-video-list{flex:0 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:16px}",
            "#uaiVideoPopup .uai-video-frame{position:relative;width:100%;padding-bottom:56.25%;flex-shrink:0;border-radius:10px;overflow:hidden;background:#000;box-shadow:0 8px 24px rgba(0,0,0,.4)}",
            "#uaiVideoPopup .uai-video-frame>iframe,#uaiVideoPopup .uai-video-frame>video{position:absolute;top:0;left:0;width:100%;height:100%;border:none}",
            "#uaiVideoPopup .uai-video-back{width:100%;height:48px;margin:16px 0 0;padding:0;flex-shrink:0;display:flex;align-items:center;justify-content:center;gap:8px;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.3);border-radius:12px;font-family:inherit;font-size:15px;font-weight:700;color:#fff;cursor:pointer;box-shadow:none}",
            "#uaiFeedbackPopup .uai-mood{gap:6px}",
            "#uaiFeedbackPopup .uai-mood-icon{width:18px;height:18px;object-fit:contain;display:block}",
            "#uaiFeedbackPopup .uai-mood.satisfied{color:#16a34a}",
            "#uaiFeedbackPopup .uai-mood.neutral{color:#4b5563}",
            "#uaiFeedbackPopup .uai-mood.unsatisfied{color:#dc2626}",
            "#uaiFeedbackPopup .uai-mood.satisfied .uai-mood-icon{filter:invert(42%) sepia(85%) saturate(700%) hue-rotate(95deg) brightness(85%) contrast(105%)}",
            "#uaiFeedbackPopup .uai-mood.unsatisfied .uai-mood-icon{filter:invert(24%) sepia(91%) saturate(3500%) hue-rotate(350deg) brightness(90%) contrast(105%)}",
            "#uaiFeedbackPopup .uai-mood.neutral .uai-mood-icon{filter:brightness(0) saturate(100%) invert(34%) sepia(8%) saturate(500%) hue-rotate(180deg) brightness(90%) contrast(90%)}",
            "@media (max-width:480px){#uaiFeedbackPopup .uai-card{padding:24px 20px 16px;border-radius:20px}#uaiFeedbackPopup .uai-close{top:16px;right:16px}#uaiFeedbackPopup .uai-title{font-size:21px}#uaiFeedbackPopup .uai-item{padding:16px}#uaiFeedbackPopup .uai-item+.uai-item{margin-top:14px}}"
        ].join("");
        document.head.appendChild(style);
    }

    function ensureElements() {
        if (elements && document.body.contains(elements.feedback)) return elements;
        addStyles();

        var feedback = createElement("div", "uai-popup");
        feedback.id = "uaiFeedbackPopup";
        feedback.hidden = true;
        feedback.setAttribute("role", "dialog");
        feedback.setAttribute("aria-modal", "true");
        feedback.setAttribute("aria-label", "Here's what I heard");
        feedback.innerHTML =
            '<div class="uai-card">' +
                '<button type="button" class="uai-close" aria-label="Close">&times;</button>' +
                '<h2 class="uai-title">Here\'s what I heard</h2>' +
                '<p class="uai-sub">Please check it looks right before you send it.</p>' +
                '<div class="uai-items" aria-live="polite"></div>' +
                '<div class="uai-actions">' +
                    '<button type="button" class="uai-link uai-retry" hidden>Try again</button>' +
                    '<button type="button" class="uai-link uai-again">' +
                        '<img src="/images/voice-agent/refresh.png" alt="" width="14" height="14">' +
                        'Talk to Alice again' +
                    '</button>' +
                '</div>' +
            '</div>';

        var video = createElement("div", "uai-popup");
        video.id = "uaiVideoPopup";
        video.hidden = true;
        video.setAttribute("role", "dialog");
        video.setAttribute("aria-modal", "true");
        video.setAttribute("aria-label", "Video");
        video.innerHTML =
            '<div class="uai-video-modal">' +
                '<div class="uai-video-list"></div>' +
                '<button type="button" class="uai-video-back" aria-label="Back">← Back</button>' +
            '</div>';

        document.body.appendChild(feedback);
        document.body.appendChild(video);

        feedback.querySelector(".uai-close").addEventListener("click", closeFeedback);
        feedback.querySelector(".uai-again").addEventListener("click", talkAgain);
        feedback.querySelector(".uai-retry").addEventListener("click", retryFeedback);
        video.querySelector(".uai-video-back").addEventListener("click", closeVideo);

        renderedFeedback = "";
        renderedVideo = "";
        elements = { feedback: feedback, video: video };
        return elements;
    }

    function buildItem(entry) {
        var item = createElement("div", "uai-item");

        if (entry.title || entry.mood) {
            var head = createElement("div", "uai-item-head");

            if (entry.title) head.appendChild(createElement("span", "uai-item-title", entry.title));

            if (entry.mood) {
                var mood = createElement("span", "uai-mood " + entry.mood);
                var iconImg = MOOD_IMAGES[entry.mood];   
                if (iconImg) {
                    var img = createElement("img");
                    img.src = iconImg;
                    img.alt = "";
                    img.width = 18;
                    img.height = 18;
                    img.className = "uai-mood-icon";
                    mood.appendChild(img);
                }
                mood.appendChild(createElement("span", "", MOODS[entry.mood].label));
                head.appendChild(mood);
            }

            item.appendChild(head);
        }

        if (entry.text) {
            item.appendChild(createElement("p", "uai-text", '"' + entry.text.replace(/^["“]+|["”]+$/g, "") + '"'));
        }

        return item;
    }

    function showFeedback(state) {
        var popup = ensureElements().feedback;
        var timedOut = !state.feedback && Date.now() - state.endedAt >= state.waitMs;
        var content = state.feedback ? JSON.stringify(state.feedback) : timedOut ? "timeout" : "waiting";
        hideVideo();
        popup.hidden = false;
        popup.querySelector(".uai-retry").hidden = !timedOut;
        if (content === renderedFeedback) return;
        renderedFeedback = content;
        var items = state.feedback
            ? state.feedback.map(buildItem)
            : [createElement("div", "uai-status", timedOut ? "Your feedback is still being processed." : "Noting down your feedback...")];
        var container = popup.querySelector(".uai-items");
        container.textContent = "";
        items.forEach(function (item) { container.appendChild(item); });
    }

    function parseVideoLinks(raw) {
        var text = String(raw || "");
        var links = text.match(/https?:\/\/[^\s,|;"'<>]+/g) || text.split(/[\s,|;]+/);
        return links.filter(function (link, index) {
            if (!link || links.indexOf(link) !== index) return false;
            try {
                return /^https?:$/.test(new URL(link, window.location.origin).protocol);
            } catch (e) {
                return false;
            }
        });
    }

    function createPlayer(link, index) {
        var frame = createElement("div", "uai-video-frame");
        var youtube = link.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([A-Za-z0-9_-]{6,})/);
        var player;
        if (!youtube && /\.(mp4|webm|ogg|m4v|mov)(\?|#|$)/i.test(link)) {
            player = createElement("video");
            player.controls = true;
            player.autoplay = index === 0;
            player.preload = "auto";
            player.setAttribute("playsinline", "");
            player.src = link;
        } else {
            player = createElement("iframe");
            player.title = "Video";
            player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
            player.allowFullscreen = true;
            player.referrerPolicy = "strict-origin-when-cross-origin";
            player.src = youtube
                ? "https://www.youtube.com/embed/" + youtube[1] + "?rel=0&playsinline=1" + (index === 0 ? "&autoplay=1" : "")
                : link;
        }
        frame.appendChild(player);
        return frame;
    }

    function playFirstVideo(container) {
        var player = container.querySelector("video");
        if (!player) return;
        var attempt = player.play();
        if (!attempt) return;
        attempt.catch(function (error) {
            if (error.name !== "NotAllowedError") return;
            player.muted = true;
            player.play().catch(function () { });
        });
    }

    function showVideo(video) {
        var popup = ensureElements().video;
        hideFeedback();
        popup.hidden = false;
        if (renderedVideo === video.key) return;
        renderedVideo = video.key;
        var container = popup.querySelector(".uai-video-list");
        container.textContent = "";
        parseVideoLinks(video.links).forEach(function (link, index) { container.appendChild(createPlayer(link, index)); });
        playFirstVideo(container);
    }

    function hideFeedback() {
        if (elements) elements.feedback.hidden = true;
    }

    function hideVideo() {
        if (!elements) return;
        elements.video.hidden = true;
        elements.video.querySelector(".uai-video-list").textContent = "";
        renderedVideo = "";
    }

    function hideAll() {
        hideFeedback();
        hideVideo();
    }

    function isPopupOpen() {
        return !!elements && (!elements.feedback.hidden || !elements.video.hidden);
    }

    function stopWatching() {
        watchRun += 1;
        clearTimeout(watchTimer);
        clearTimeout(pageTimer);
    }

    function go(page) {
        leaving = true;
        stopWatching();
        if (window.BedContext && typeof window.BedContext.go === "function") window.BedContext.go(page);
        else window.location.assign("/" + page);
    }

    function isCurrentPage(page) {
        var normalize = function (path) {
            return String(path || "").split("?")[0].replace(/^\/+|\/+$/g, "").replace(/(^|\/)index$/i, "").toLowerCase();
        };
        return normalize(window.location.pathname) === normalize(page);
    }

    function advance() {
        if (leaving) return;
        clearTimeout(pageTimer);
        var state = load();
        if (!state || state.phase !== "after" || isCallLive()) {
            hideAll();
            return;
        }

        if (state.feedback || state.placeholder) {
            showFeedback(state);
            if (!state.hostedFeedback && !FEEDBACK_PATH_REGEX.test(window.location.pathname)) {
                state.hostedFeedback = true;
                save(state);
                go(FEEDBACK_PAGE);
            }
            return;
        }

        var seen = readSeenVideo(state.bedNo);
        var videos = state.videos.filter(function (video) {
            return video.key !== seen && parseVideoLinks(video.links).length;
        });
        if (videos.length !== state.videos.length) {
            state.videos = videos;
            save(state);
        }
        if (videos.length) {
            showVideo(videos[0]);
            if (!state.hostedVideo && !state.feedbackDone && !state.page && !LIBRARY_PATH_REGEX.test(window.location.pathname)) {
                state.hostedVideo = true;
                save(state);
                go(LIBRARY_PAGE);
            }
            return;
        }

        hideAll();
        if (!state.page) return;
        var readyAt = state.pageAt;
        if (state.expectVideo && !state.videoArrived) readyAt = Math.max(readyAt, state.endedAt + VIDEO_PAGE_HOLD_MS);
        if (Date.now() < readyAt) {
            pageTimer = setTimeout(advance, readyAt - Date.now());
            return;
        }
        var page = state.page;
        state.page = null;
        save(state);
        if (!isCurrentPage(page)) go(page);
    }

    function watch() {
        clearTimeout(watchTimer);
        var run = ++watchRun;

        function poll() {
            var state = load();
            if (run !== watchRun || leaving || !state || state.phase !== "after" || isCallLive()) return;
            if (Date.now() - state.endedAt >= state.waitMs) {
                advance();
                return;
            }
            var callId = state.callId;
            var pending = 2;

            function finish(apply, result) {
                var latest = load();
                if (run !== watchRun || leaving || !latest || latest.callId !== callId || latest.phase !== "after") return;
                apply(latest, result);
                save(latest);
                advance();
                pending -= 1;
                if (pending || run !== watchRun || leaving) return;
                var gap = Date.now() - latest.endedAt < FAST_WINDOW_MS ? FAST_POLL_MS : SLOW_POLL_MS;
                watchTimer = setTimeout(poll, gap);
            }

            fetchFeedback(state.bedId).then(function (entries) { finish(applyFeedback, entries); });
            fetchVideo(state.bedNo).then(function (video) { finish(applyVideo, video); });
        }

        poll();
    }

    function closeFeedback() {
        var state = load();
        if (state) {
            if (state.feedback) writeSeenFeedback(state.bedId, state.feedback);
            state.feedback = null;
            state.placeholder = false;
            state.expectFeedback = false;
            state.feedbackDone = true;
            save(state);
        }
        hideFeedback();
        advance();
    }

    function closeVideo() {
        var state = load();
        if (state && state.videos.length) {
            var video = state.videos.shift();
            state.closedVideos.push(video.key);
            writeSeenVideo(state.bedNo, video.key);
            save(state);
        }
        hideVideo();
        advance();
    }

    function retryFeedback() {
        var state = load();
        if (!state) return;
        state.endedAt = Date.now();
        state.waitMs = WAIT_DEFAULT_MS;
        state.expectFeedback = true;
        state.placeholder = true;
        save(state);
        advance();
        watch();
    }

    function talkAgain() {
        var state = load() || createState();
        if (state.feedback) writeSeenFeedback(state.bedId, state.feedback);
        var startedAt = Date.now();
        state.feedback = null;
        state.placeholder = false;
        state.feedbackDone = true;
        state.requestFeedback = true;
        state.phase = "call";
        state.talkAgainAt = startedAt;
        save(state);
        stopWatching();
        hideAll();
        if (typeof window.openAI === "function") window.openAI(true);
        setTimeout(function () {
            var latest = load();
            if (!latest || latest.talkAgainAt !== startedAt || latest.phase !== "call" || isCallLive()) return;
            latest.phase = "after";
            latest.endedAt = Date.now();
            latest.waitMs = 0;
            save(latest);
            advance();
        }, TALK_AGAIN_GRACE_MS);
    }

    function start(info) {
        var previous = load();
        var state = createState(info);
        leaving = false;
        stopWatching();
        hideAll();
        if (previous && previous.bedId === state.bedId) {
            state.videos = previous.videos;
            state.closedVideos = previous.closedVideos;
            state.page = previous.page;
            state.feedback = previous.feedback;
            state.requestFeedback = previous.requestFeedback;
        }
        save(state);
        captureBaseline(state.callId);
    }

    function pollDuringCall(options) {
        var state = load();
        if (!state || state.phase !== "call") {
            start(options);
            return;
        }
        if (!state.baseline.feedbackReady || !state.baseline.videoReady) {
            captureBaseline(state.callId);
        }
        if (duringCallBusy) return;
        duringCallBusy = true;
        var callId = state.callId;
        var skipVideo = options && options.skipVideo;
        Promise.all([
            state.baseline.feedbackReady ? fetchFeedback(state.bedId) : null,
            state.baseline.videoReady && !skipVideo ? fetchVideo(state.bedNo) : null
        ]).then(function (results) {
            duringCallBusy = false;
            var latest = load();
            if (!latest || latest.callId !== callId) return;
            applyFeedback(latest, results[0]);
            applyVideo(latest, results[1]);
            save(latest);
            if (latest.phase === "after") advance();
        });
    }

    function end(info) {
        var state = load() || createState(info);
        leaving = false;
        if (!info.connected && state.phase === "after") {
            advance();
            return isPopupOpen() || !!state.page;
        }
        state.phase = "after";
        state.endedAt = Date.now();
        state.talkAgainAt = 0;
        if (info.connected) {
            state.expectFeedback = !!(info.expectFeedback || state.requestFeedback);
            state.likelyFeedback = !!info.likelyFeedback;
            state.expectVideo = !!info.expectVideo;
            state.requestFeedback = false;
            state.waitMs = state.expectFeedback || state.likelyFeedback || state.expectVideo ? WAIT_EXPECTED_MS : WAIT_DEFAULT_MS;
            state.placeholder = state.expectFeedback && !state.feedback;
        } else {
            state.waitMs = 0;
            state.placeholder = false;
        }
        if (info.page) {
            state.page = info.page;
            state.pageAt = Date.now() + (info.pageDelay || 0);
        }
        save(state);
        advance();
        if (!leaving) watch();
        return leaving || isPopupOpen() || !!state.page;
    }

    function resume() {
        var state = load();
        if (!state || isCallLive()) return;
        if (/[?&]autoStartCall=1/.test(window.location.search)) return;
        if (state.phase === "call") {
            if (storageGet("autoStartCall") === "1") return;
            state.phase = "after";
            state.endedAt = Date.now();
            state.waitMs = WAIT_DEFAULT_MS;
            save(state);
        }
        advance();
        if (!leaving) watch();
    }

    function init() {
        new MutationObserver(function () {
            if (!isCallLive()) return;
            stopWatching();
            hideAll();
        }).observe(document.body, { attributes: true, attributeFilter: ["data-state"] });

        window.addEventListener("pageshow", function (event) {
            if (!event.persisted) return;
            leaving = false;
            hideAll();
            resume();
        });

        resume();
    }

    window.UnifiedAfterCall = {
        start: start,
        pollDuringCall: pollDuringCall,
        end: end
    };

    if (document.body && window.BedContext) init();
    else document.addEventListener("DOMContentLoaded", init, { once: true });
})();
