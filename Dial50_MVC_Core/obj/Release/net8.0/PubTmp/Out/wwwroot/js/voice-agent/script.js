var avatarParam = window.avatarParam ||
    new URLSearchParams(window.location.search).get("avatar");

window.avatarParam = avatarParam;

var REAL_AVATAR_MODE =
    window.REAL_AVATAR_MODE ||
    (avatarParam === "1");

window.REAL_AVATAR_MODE = REAL_AVATAR_MODE;

var AVATAR_IMAGE_SRC =
    window.AVATAR_IMAGE_SRC ||
    (REAL_AVATAR_MODE
        ? "assets/images/real-avatar-placeholder.jpg"
        : "/images/voice-agent/grace-avatar.jpg");

window.AVATAR_IMAGE_SRC = AVATAR_IMAGE_SRC;

function isEmbeddedInUnifiedHost() {
    try { return window.parent !== window && !!window.parent.UnifiedAIHost; } catch (e) { return false; }
}

function initializeAvatarUI() {
    if (document.body) {
        document.body.setAttribute(
            "data-avatar-mode",
            REAL_AVATAR_MODE ? "real" : "static"
        );
    }

    document.querySelectorAll(".avatar-img").forEach(function (img) {
        img.src = AVATAR_IMAGE_SRC;
    });
}

if (!isEmbeddedInUnifiedHost()) {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            initializeAvatarUI();
        });
    } else {
        initializeAvatarUI();
    }
}

if (!window.APP_CONFIG) {
    console.warn("window.APP_CONFIG is missing — check that config.js is loaded before script.js.");
}

var CFG = window.APP_CONFIG || {};

var DIAL50_SCRIPT_BASE = (function () {
    try {
        var currentSrc = document.currentScript && document.currentScript.src;
        return currentSrc ? currentSrc.replace(/[?#].*$/, "").replace(/[^\/]*$/, "") : "";
    } catch (error) {
        return "";
    }
})();

var SESSION_SECONDS = Number(CFG.SESSION_SECONDS) || 180;
var SAMPLE_RATE = 24000;
var MIC_FRAME_SAMPLES = 480;

var BACKEND_HTTP = CFG.BACKEND_HTTP || '';
var BACKEND_WS = CFG.BACKEND_WS || (BACKEND_HTTP ? BACKEND_HTTP.replace(/^http/i, "ws") : '');
var PROFILE_API_URL = CFG.PROFILE_API_URL || '';

var MAX_APP_MESSAGE_CHARS = Number(CFG.MAX_APP_MESSAGE_CHARS) || 16000;

var APP_MESSAGE_DELAY_MS = CFG.APP_MESSAGE_DELAY_MS !== undefined ? Number(CFG.APP_MESSAGE_DELAY_MS) : 800;

var MAX_WS_BUFFERED_BYTES = 256 * 1024;
var MAX_MIC_BACKLOG_BYTES = 192 * 1024;
var MAX_SILENCE_BACKLOG_BYTES = 48 * 1024;

var CLIENT_HEARTBEAT_MS = Number(CFG.CLIENT_HEARTBEAT_MS) || 0;

if (!BACKEND_HTTP || !BACKEND_WS) {
    console.error("APP_CONFIG.BACKEND_HTTP / BACKEND_WS are not set — calls will fail.");
}

var REGION_DIALECT = {
    US: "United States",
    GB: "United Kingdom",
    IN: "India",
    SA: "Saudi Arabia",
    AE: "UAE"
};

var widgetParams = new URLSearchParams(window.location.search);

function getWidgetUserId() {
    if (window.BedContext) {
        var b = window.BedContext.get();
        if (b && b.bedId) return b.bedId;
    }
    return sessionStorage.getItem('realBedId')
        || sessionStorage.getItem('RoomBed')
        || widgetParams.get("userId");
}

var body = null;
var countdownTimer = null;
var timeLeft = SESSION_SECONDS;

var idleBtn = null;
var endChatBtn = null;
var micBtn = null;
var speakerBtn = null;
var timerEl = null;
var homeBtn = null;
var assistantBackBtn = null;
var endedMicBtn = null;

function initializeAvatarElements() {
    body = document.body;

    idleBtn = document.getElementById("idleBtn");
    endChatBtn = document.getElementById("endChatBtn");
    micBtn = document.getElementById("micBtn");
    speakerBtn = document.getElementById("speakerBtn");
    timerEl = document.getElementById("sessionTimer");
    homeBtn = document.getElementById("homeBtn");
    assistantBackBtn = document.getElementById("assistantBackBtn");
    endedMicBtn = document.getElementById("endedMicBtn");
    resetCallTimer();
}

function setState(state) {
    if (!body) {
        body = document.body;
    }

    if (!body) {
        console.error("Dial50: document.body is not available.");
        return;
    }

    body.setAttribute("data-state", state);
}

function formatTime(s) {
    var m = Math.floor(s / 60);
    return String(m).padStart(2, "0") + ":" + (s % 60).toString().padStart(2, "0");
}

var elapsedSeconds = 0;

function setSessionTimerVisibility(visible) {
    if (!timerEl) timerEl = document.getElementById("sessionTimer");
    if (!timerEl) return;
    timerEl.hidden = !visible;
    timerEl.style.display = visible ? "" : "none";
}

function resetCallTimer() {
    clearInterval(countdownTimer);
    countdownTimer = null;
    elapsedSeconds = 0;
    timeLeft = SESSION_SECONDS;
    if (timerEl) timerEl.textContent = "";
    setSessionTimerVisibility(false);
}

function renderTimer() {
    if (!timerEl) timerEl = document.getElementById("sessionTimer");
    if (!timerEl) return;
    var isConnected = !body || body.getAttribute("data-state") === "connected";
    if (!isConnected || elapsedSeconds < 1) {
        timerEl.textContent = "";
        setSessionTimerVisibility(false);
        return;
    }
    setSessionTimerVisibility(true);
    timerEl.textContent = formatTime(elapsedSeconds);
}

function goConnected() {
    resetCallTimer();
    setState("connected");
    setCallStatus("connecting");
    clearTimeout(statusTransitionTimer);
    statusTransitionTimer = setTimeout(function () {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        setCallStatus("connected");
        if (!countdownTimer) startCountdown();
        statusTransitionTimer = setTimeout(function () {
            if (ws && ws.readyState === WebSocket.OPEN) setCallStatus("listening");
        }, 700);
    }, 700);
}

function startCountdown() {
    clearInterval(countdownTimer);
    renderTimer();
    countdownTimer = setInterval(function () {
        if (body && body.getAttribute("data-state") !== "connected") {
            renderTimer();
            return;
        }
        elapsedSeconds += 1;
        renderTimer();
    }, 1000);
}

async function fetchProfileLanguage(id) {
    if (!id || !PROFILE_API_URL) return null;
    try {
        var headers = { "Content-Type": "application/json" };
        var tenantId = window.BedContext && typeof window.BedContext.getTenantId === "function"
            ? window.BedContext.getTenantId()
            : null;
        if (tenantId) headers["X-Tenant-ID"] = tenantId;

        var res = await fetch(PROFILE_API_URL, {
            method: "POST",
            headers: headers,
            body: JSON.stringify({ userId: String(id), Status: "GET" })
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        var result = await res.json();
        if (!result.status || !result.data || !result.data.Language) return null;
        return result.data.Language;
    } catch (err) {
        console.warn("GetProfileOld failed — using region default language:", err.message);
        return null;
    }
}

var REGION_LANGUAGE_URL = "/data/region-language.json";
var FALLBACK_COUNTRY_CODE = "IN";

var currentLanguage = null;
var currentRegionCode = null;

function selectLanguage(lang) {
    if (lang) currentLanguage = lang;
}

async function loadRegionLanguages() {
    var data;
    try {
        var res = await fetch(REGION_LANGUAGE_URL);
        if (!res.ok) throw new Error("HTTP " + res.status);
        data = await res.json();
    } catch (err) {
        console.warn("Could not load " + REGION_LANGUAGE_URL + " — defaulting to English only:", err.message);
        data = {
            regions: [{
                countryCode: "US",
                defaultLanguage: "en-US",
                languages: [{ code: "en-US", name: "English" }]
            }]
        };
    }

    var regionParam = (widgetParams.get("region") || "").toUpperCase();
    var region =
        data.regions.find(function (r) { return r.countryCode === regionParam; }) ||
        data.regions.find(function (r) { return r.countryCode === FALLBACK_COUNTRY_CODE; }) ||
        data.regions[0];

    currentRegionCode = region.countryCode;

    var preferredLanguageName = await fetchProfileLanguage(getWidgetUserId());

    var defaultLang = null;
    if (preferredLanguageName) {
        defaultLang = region.languages.find(function (l) {
            return l.name.toUpperCase() === preferredLanguageName.toUpperCase();
        });
    }
    if (!defaultLang) {
        defaultLang =
            region.languages.find(function (l) { return l.code === region.defaultLanguage; }) ||
            region.languages[0];
    }
    selectLanguage(defaultLang);
}

var languageReady = isEmbeddedInUnifiedHost()
    ? Promise.resolve()
    : loadRegionLanguages().catch(function (err) {
        console.warn("Language setup failed:", err);
    });

async function fetchToken() {
    var widgetUserId = getWidgetUserId();
    if (!widgetUserId) {
        console.error("No bed id available — cannot start a call.");
        return null;
    }
    if (!BACKEND_HTTP) return null;

    var voice = widgetParams.get("voice") || CFG.VOICE;
    var speedParam = widgetParams.get("speed");
    var speed = speedParam !== null ? parseFloat(speedParam) : CFG.SPEED;
    var dialect = widgetParams.get("dialect") || CFG.DIALECT || REGION_DIALECT[currentRegionCode];

    var payload = { user_id: widgetUserId };
    if (CFG.SEND_SESSION_ID && window.UnifiedAIBridge) {
        payload.session_id = window.UnifiedAIBridge.sessionId;
        payload.device_id = window.UnifiedAIBridge.deviceId;
    }
    if (currentLanguage) payload.language = currentLanguage.name;
    if (dialect) payload.dialect = dialect;
    if (voice) payload.voice = voice;
    if (speed !== undefined && speed !== null && !isNaN(speed)) payload.speed = speed;

    try {
        var headers = { "Content-Type": "application/json" };
        var tenantId = window.BedContext && typeof window.BedContext.getTenantId === "function"
            ? window.BedContext.getTenantId()
            : null;
        if (tenantId) headers["X-Tenant-ID"] = tenantId;

        var res = await fetch(BACKEND_HTTP + "/token", {
            method: "POST",
            headers: headers,
            body: JSON.stringify(payload)
        });
        if (!res.ok) {
            console.error("/token returned " + res.status);
            return null;
        }
        var data = await res.json();
        return data.access_token || null;
    } catch (err) {
        console.error("/token unreachable:", err.message);
        return null;
    }
}

var ws = null;
var pendingVoiceMessages = [];
var audioContext = null;
var mediaStream = null;
var micSource = null;
var micNode = null;
var micSink = null;
var highPassNode = null;
var micMuted = false;
var speakerMuted = false;
var speakerGainNode = null;
var serverEnding = false;
var userEndedCall = false;
var callSessionActive = false;
var callSessionGeneration = 0;
var connectionInProgress = false;
var AUTH_CLOSE_CODES = [1008, 4001, 4003, 4401, 4403];
var callHasConnected = false;
var lastEndClickAt = 0;
var END_CLICK_WINDOW_MS = 1500;
var END_CONTROL_SELECTOR = "#endChatBtn, #unifiedAiBarEndButton, #unifiedAiBarChatButton, #assistantBackBtn";
var AUTOMATIC_END_STATUSES = ["microphone-required", "connection-failed", "token-unavailable", "disconnected", "remote-ended"];
var FAREWELL_WINDOW_MS = 60000;
var FAREWELL_REGEX = /(^|[^\p{L}\p{M}])(bye|byee|bye-bye|goodbye|good\s+bye|alvida|अलविदा|बाय|பை\s+பை|பாய்|مع السلامة|وداعا)($|[^\p{L}\p{M}])/iu;
var FAREWELL_REASON_REGEX = /bye|farewell|user[\s_-]*(ended|requested|hang)/i;
var farewellHeardAt = { user: 0, assistant: 0 };
var spokenText = { user: "", assistant: "" };
var FAREWELL_END_DELAY_MS = 2500;
var FAREWELL_INTERRUPT_DELAY_MS = 6000;
var farewellEndTimer = null;

function cancelFarewellEnd() {
    clearTimeout(farewellEndTimer);
    farewellEndTimer = null;
}

function scheduleFarewellEnd(delayMs) {
    cancelFarewellEnd();
    var generation = callSessionGeneration;
    farewellEndTimer = setTimeout(function () {
        if (generation !== callSessionGeneration || !callSessionActive) return;
        if (audioContext && nextPlayTime > audioContext.currentTime) {
            scheduleFarewellEnd((nextPlayTime - audioContext.currentTime) * 1000 + FAREWELL_END_DELAY_MS);
            return;
        }
        endChat("remote-ended");
    }, delayMs);
}

function resetFarewell() {
    cancelFarewellEnd();
    farewellHeardAt = { user: 0, assistant: 0 };
    spokenText = { user: "", assistant: "" };
}

function trackFarewell(msg, kind) {
    var text = [msg.text, msg.transcript, msg.delta, msg.content].find(function (value) {
        return typeof value === "string";
    }) || "";
    var role = String(msg.role || msg.speaker || msg.source || "").toLowerCase();
    if (role === "agent" || role === "ai" || role === "bot" || role === "model") role = "assistant";
    if (role !== "user" && role !== "assistant") role = kind === "full" ? "user" : "assistant";

    if (kind === "delta") {
        spokenText[role] = (spokenText[role] + text).slice(-200);
        text = spokenText[role];
    } else {
        text = text || spokenText[role];
        spokenText[role] = "";
    }
    if (!text.trim()) return;

    if (FAREWELL_REGEX.test(text)) {
        farewellHeardAt[role] = Date.now();
    } else if (kind !== "delta") {
        farewellHeardAt[role] = 0;
        if (role === "user") {
            farewellHeardAt.assistant = 0;
            cancelFarewellEnd();
        }
    }

    if (role === "assistant") {
        if (FAREWELL_REGEX.test(text.slice(-80))) scheduleFarewellEnd(FAREWELL_END_DELAY_MS);
        else cancelFarewellEnd();
    }
}

function isGoodbyeEnding(reason) {
    var now = Date.now();
    return FAREWELL_REASON_REGEX.test(String(reason || ""))
        || Object.keys(farewellHeardAt).some(function (role) {
            return farewellHeardAt[role] > 0 && now - farewellHeardAt[role] < FAREWELL_WINDOW_MS;
        });
}

window.addEventListener("click", function (event) {
    if (event.isTrusted && event.target instanceof Element && event.target.closest(END_CONTROL_SELECTOR)) {
        lastEndClickAt = Date.now();
    }
}, true);

var connectionTimeoutTimer = null;
var statusTransitionTimer = null;
var serverEndTimer = null;
var queueFlushTimer = null;
var heartbeatTimer = null;

var nextPlayTime = 0;
var activeSources = [];
var drainTimer = null;

var callOwnerRelease = null;
var callOwnerPending = false;

function claimCallOwnership() {
    if (isEmbeddedInUnifiedHost()) return Promise.resolve(false);
    if (callOwnerRelease) return Promise.resolve(true);
    if (!navigator.locks || !navigator.locks.request) return Promise.resolve(true);
    return new Promise(function (resolve) {
        navigator.locks.request("dial50-voice-call", { ifAvailable: true }, function (lock) {
            if (!lock) { resolve(false); return; }
            return new Promise(function (release) { callOwnerRelease = release; resolve(true); });
        }).catch(function () { resolve(true); });
    });
}

function releaseCallOwnership() {
    if (!callOwnerRelease) return;
    var release = callOwnerRelease;
    callOwnerRelease = null;
    release();
}

var vadCfg = (CFG && CFG.VAD) || {};

var Dial50VoiceGate = (function () {
    "use strict";

    var MODEL_RATE = 16000;
    var CHUNK = 512;
    var CHUNK_MS = CHUNK / MODEL_RATE * 1000;
    var SLOTS = 64;
    var MAX_INFLIGHT = 8;
    var HEALTH_WINDOW_CHUNKS = 156;

    function engineModule() {
        var CONTEXT = 64;
        var CHUNK_SIZE = 512;
        var _p = 0;

        function varint(b, p) {
            var r = 0, m = 1, x;
            do { x = b[p++]; r += (x & 127) * m; m *= 128; } while (x & 128);
            _p = p;
            return r;
        }

        function walk(b, s, e, fn) {
            var p = s, key, f, w, v, l;
            while (p < e) {
                key = varint(b, p); p = _p;
                f = Math.floor(key / 8); w = key % 8;
                if (w === 0) { v = varint(b, p); p = _p; fn(f, w, v, v); }
                else if (w === 2) { l = varint(b, p); p = _p; fn(f, w, p, p + l); p += l; }
                else if (w === 1) { fn(f, w, p, p + 8); p += 8; }
                else if (w === 5) { fn(f, w, p, p + 4); p += 4; }
                else throw new Error("Not an ONNX protobuf file");
            }
        }

        function str(b, s, e) {
            var out = "";
            for (var i = s; i < e; i++) out += String.fromCharCode(b[i]);
            return out;
        }

        function extractWeights(buffer) {
            var b = new Uint8Array(buffer);
            var graph = null;
            walk(b, 0, b.length, function (f, w, s, e) { if (f === 7 && w === 2) graph = [s, e]; });
            if (!graph) throw new Error("ONNX graph not found");

            var thenGraph = null;
            walk(b, graph[0], graph[1], function (f, w, s, e) {
                if (f !== 1 || w !== 2 || thenGraph) return;
                var op = "", attrs = [];
                walk(b, s, e, function (nf, nw, ns, ne) {
                    if (nf === 4 && nw === 2) op = str(b, ns, ne);
                    else if (nf === 5 && nw === 2) attrs.push([ns, ne]);
                });
                if (op !== "If") return;
                attrs.forEach(function (a) {
                    var name = "", g = null;
                    walk(b, a[0], a[1], function (af, aw, astart, aend) {
                        if (af === 1 && aw === 2) name = str(b, astart, aend);
                        else if (af === 6 && aw === 2) g = [astart, aend];
                    });
                    if (name === "then_branch" && g) thenGraph = g;
                });
            });
            if (!thenGraph) throw new Error("Silero 16 kHz branch not found");

            var weights = {};
            walk(b, thenGraph[0], thenGraph[1], function (f, w, s, e) {
                if (f !== 1 || w !== 2) return;
                var op = "", outName = "", tensor = null;
                walk(b, s, e, function (nf, nw, ns, ne) {
                    if (nf === 2 && nw === 2 && !outName) outName = str(b, ns, ne);
                    else if (nf === 4 && nw === 2) op = str(b, ns, ne);
                    else if (nf === 5 && nw === 2) {
                        walk(b, ns, ne, function (af, aw, astart, aend) {
                            if (af === 5 && aw === 2) tensor = [astart, aend];
                        });
                    }
                });
                if (op !== "Constant" || !tensor) return;
                var dataType = 0, raw = null;
                walk(b, tensor[0], tensor[1], function (tf, tw, ts, te) {
                    if (tf === 2 && tw === 0) dataType = ts;
                    else if ((tf === 9 || tf === 4) && tw === 2) raw = [ts, te];
                });
                if (dataType !== 1 || !raw || (raw[1] - raw[0]) % 4) return;
                var key = outName, at = key.indexOf("__Inline_0__");
                if (at >= 0) key = key.slice(at + 12);
                weights[key] = new Float32Array(b.slice(raw[0], raw[1]).buffer);
            });
            return weights;
        }

        function SileroEngine(w) {
            var need = {
                "stft.forward_basis_buffer": 258 * 256,
                "encoder.0.reparam_conv.weight": 128 * 129 * 3, "encoder.0.reparam_conv.bias": 128,
                "encoder.1.reparam_conv.weight": 64 * 128 * 3, "encoder.1.reparam_conv.bias": 64,
                "encoder.2.reparam_conv.weight": 64 * 64 * 3, "encoder.2.reparam_conv.bias": 64,
                "encoder.3.reparam_conv.weight": 128 * 64 * 3, "encoder.3.reparam_conv.bias": 128,
                "decoder.rnn.weight_ih": 512 * 128, "decoder.rnn.weight_hh": 512 * 128,
                "decoder.rnn.bias_ih": 512, "decoder.rnn.bias_hh": 512,
                "decoder.decoder.2.weight": 128, "decoder.decoder.2.bias": 1
            };
            Object.keys(need).forEach(function (k) {
                if (!w[k] || w[k].length !== need[k]) throw new Error("Unexpected Silero model layout: " + k);
            });
            this.basis = w["stft.forward_basis_buffer"];
            this.ew = [0, 1, 2, 3].map(function (i) { return w["encoder." + i + ".reparam_conv.weight"]; });
            this.eb = [0, 1, 2, 3].map(function (i) { return w["encoder." + i + ".reparam_conv.bias"]; });
            this.wih = w["decoder.rnn.weight_ih"];
            this.whh = w["decoder.rnn.weight_hh"];
            this.bih = w["decoder.rnn.bias_ih"];
            this.bhh = w["decoder.rnn.bias_hh"];
            this.dw = w["decoder.decoder.2.weight"];
            this.db = w["decoder.decoder.2.bias"][0];
            this.x = new Float32Array(CONTEXT + CHUNK_SIZE + CONTEXT);
            this.mag = new Float32Array(129 * 4);
            this.a0 = new Float32Array(128 * 4);
            this.a1 = new Float32Array(64 * 2);
            this.a2 = new Float32Array(64);
            this.a3 = new Float32Array(128);
            this.gates = new Float32Array(512);
            this.h = new Float32Array(128);
            this.c = new Float32Array(128);
            this.context = new Float32Array(CONTEXT);
        }

        SileroEngine.prototype.reset = function () {
            this.h.fill(0);
            this.c.fill(0);
            this.context.fill(0);
        };

        function conv1dRelu(inp, cin, t, w, bias, cout, stride, out) {
            var tout = Math.floor((t + 2 - 3) / stride) + 1;
            for (var co = 0; co < cout; co++) {
                for (var to = 0; to < tout; to++) {
                    var acc = bias[co];
                    for (var ci = 0; ci < cin; ci++) {
                        var wb = (co * cin + ci) * 3, ib = ci * t;
                        for (var k = 0; k < 3; k++) {
                            var idx = to * stride + k - 1;
                            if (idx >= 0 && idx < t) acc += w[wb + k] * inp[ib + idx];
                        }
                    }
                    out[co * tout + to] = acc > 0 ? acc : 0;
                }
            }
        }

        function sigmoid(v) { return 1 / (1 + Math.exp(-v)); }

        SileroEngine.prototype.process = function (chunk) {
            var x = this.x, i, j, t, c, k;
            x.set(this.context, 0);
            x.set(chunk, CONTEXT);
            for (j = 0; j < CONTEXT; j++) x[CONTEXT + CHUNK_SIZE + j] = x[CONTEXT + CHUNK_SIZE - 2 - j];
            this.context.set(x.subarray(CHUNK_SIZE, CHUNK_SIZE + CONTEXT));

            var basis = this.basis, mag = this.mag;
            for (t = 0; t < 4; t++) {
                var base = t * 128;
                for (c = 0; c < 129; c++) {
                    var rr = c * 256, ri = (c + 129) * 256, re = 0, im = 0;
                    for (k = 0; k < 256; k++) {
                        var s = x[base + k];
                        re += basis[rr + k] * s;
                        im += basis[ri + k] * s;
                    }
                    mag[c * 4 + t] = Math.sqrt(re * re + im * im);
                }
            }

            conv1dRelu(mag, 129, 4, this.ew[0], this.eb[0], 128, 1, this.a0);
            conv1dRelu(this.a0, 128, 4, this.ew[1], this.eb[1], 64, 2, this.a1);
            conv1dRelu(this.a1, 64, 2, this.ew[2], this.eb[2], 64, 2, this.a2);
            conv1dRelu(this.a2, 64, 1, this.ew[3], this.eb[3], 128, 1, this.a3);

            var f = this.a3, h = this.h, cc = this.c, g = this.gates;
            for (i = 0; i < 512; i++) {
                var acc = this.bih[i] + this.bhh[i];
                var o1 = i * 128;
                for (k = 0; k < 128; k++) acc += this.wih[o1 + k] * f[k] + this.whh[o1 + k] * h[k];
                g[i] = acc;
            }
            var out = this.db;
            for (k = 0; k < 128; k++) {
                var ig = sigmoid(g[k]), fg = sigmoid(g[128 + k]), gg = Math.tanh(g[256 + k]), og = sigmoid(g[384 + k]);
                var cn = fg * cc[k] + ig * gg;
                cc[k] = cn;
                var hn = og * Math.tanh(cn);
                h[k] = hn;
                if (hn > 0) out += this.dw[k] * hn;
            }
            return sigmoid(out);
        };

        return { extractWeights: extractWeights, SileroEngine: SileroEngine };
    }

    var E = engineModule();

    function workerSource() {
        return "var E=(" + engineModule.toString() + ")();var engine=null;" +
            "onmessage=function(ev){var d=ev.data;try{" +
            "if(d.t===0){engine=new E.SileroEngine(E.extractWeights(d.m));postMessage({t:0});}" +
            "else if(d.t===1){postMessage({t:1,i:d.i,p:engine.process(d.s)});}" +
            "else if(d.t===2){engine.reset();}" +
            "}catch(err){postMessage({t:9,m:String(err&&err.message||err)});}};";
    }

    function now() {
        return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    }

    function num(v, d) { return typeof v === "number" && isFinite(v) ? v : d; }

    var modelBuffer = null;
    var modelPromise = null;

    function fetchModel(urls) {
        if (modelBuffer) return Promise.resolve(modelBuffer);
        if (modelPromise) return modelPromise;
        var list = (urls || []).filter(Boolean);
        modelPromise = (function next(i, lastError) {
            if (i >= list.length) {
                return Promise.reject(new Error("Silero model not found. Tried: " + list.join(", ") + (lastError ? " (" + lastError + ")" : "")));
            }
            return fetch(list[i], { cache: "force-cache" })
                .then(function (res) {
                    if (!res.ok) throw new Error("HTTP " + res.status);
                    return res.arrayBuffer();
                })
                .then(function (buf) {
                    E.extractWeights(buf);
                    modelBuffer = buf;
                    return buf;
                })
                .catch(function (err) { return next(i + 1, err && err.message ? err.message : String(err)); });
        })(0, "");
        modelPromise.catch(function () { modelPromise = null; });
        return modelPromise;
    }

    function InlineBackend(engine, onCost) {
        this.kind = "inline";
        this.engine = engine;
        this.onProb = null;
        this.onCost = onCost;
    }
    InlineBackend.prototype.post = function (id, chunk) {
        var t0 = now();
        var p = this.engine.process(chunk);
        this.onCost(now() - t0);
        this.onProb(id, p);
    };
    InlineBackend.prototype.reset = function () { this.engine.reset(); };
    InlineBackend.prototype.dispose = function () { };

    function WorkerBackend(worker) {
        this.kind = "worker";
        this.worker = worker;
        this.onProb = null;
        this.onFail = null;
        var self = this;
        worker.onmessage = function (ev) {
            var d = ev.data;
            if (d.t === 1) { if (self.onProb) self.onProb(d.i, d.p); }
            else if (d.t === 9 && self.onFail) self.onFail(d.m);
        };
        worker.onerror = function (ev) { if (self.onFail) self.onFail(ev && ev.message ? ev.message : "worker error"); };
    }
    WorkerBackend.prototype.post = function (id, chunk) {
        var copy = new Float32Array(chunk);
        this.worker.postMessage({ t: 1, i: id, s: copy }, [copy.buffer]);
    };
    WorkerBackend.prototype.reset = function () { this.worker.postMessage({ t: 2 }); };
    WorkerBackend.prototype.dispose = function () { try { this.worker.terminate(); } catch (e) { } };

    function startWorker(buffer, timeoutMs) {
        return new Promise(function (resolve, reject) {
            var worker = null, url = null, done = false, timer = null;
            function fail(err) {
                if (done) return;
                done = true;
                clearTimeout(timer);
                try { if (worker) worker.terminate(); } catch (e) { }
                if (url) { try { URL.revokeObjectURL(url); } catch (e) { } }
                reject(err);
            }
            try {
                if (typeof Worker === "undefined" || typeof Blob === "undefined" || !URL || !URL.createObjectURL) throw new Error("Web Worker unavailable");
                url = URL.createObjectURL(new Blob([workerSource()], { type: "text/javascript" }));
                worker = new Worker(url);
            } catch (err) { fail(err); return; }
            timer = setTimeout(function () { fail(new Error("Worker start timed out")); }, timeoutMs);
            worker.onerror = function (ev) { fail(new Error(ev && ev.message ? ev.message : "worker error")); };
            worker.onmessage = function (ev) {
                var d = ev.data;
                if (done) return;
                if (d.t === 0) {
                    done = true;
                    clearTimeout(timer);
                    try { URL.revokeObjectURL(url); } catch (e) { }
                    resolve(new WorkerBackend(worker));
                } else if (d.t === 9) {
                    fail(new Error(d.m));
                }
            };
            try { worker.postMessage({ t: 0, m: buffer.slice(0) }); } catch (err2) { fail(err2); }
        });
    }

    var NFFT = 512;
    var WIN = 480;
    var HOP = 240;
    var BINS = NFFT / 2 + 1;

    function fft(re, im, inverse) {
        var n = re.length, i, j, k, len, t;
        for (i = 1, j = 0; i < n; i++) {
            var bit = n >> 1;
            for (; j & bit; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) {
                t = re[i]; re[i] = re[j]; re[j] = t;
                t = im[i]; im[i] = im[j]; im[j] = t;
            }
        }
        for (len = 2; len <= n; len <<= 1) {
            var ang = (inverse ? 2 : -2) * Math.PI / len;
            var wr = Math.cos(ang), wi = Math.sin(ang);
            for (i = 0; i < n; i += len) {
                var cr = 1, ci = 0;
                for (k = 0; k < len / 2; k++) {
                    var p = i + k, q = p + len / 2;
                    var xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
                    re[q] = re[p] - xr; im[q] = im[p] - xi;
                    re[p] += xr; im[p] += xi;
                    t = cr * wr - ci * wi;
                    ci = cr * wi + ci * wr;
                    cr = t;
                }
            }
        }
    }

    function Denoiser(floor) {
        this.floor = floor;
        this.window = new Float32Array(WIN);
        for (var i = 0; i < WIN; i++) this.window[i] = Math.sin(Math.PI * (i + 0.5) / WIN);
        this.re = new Float64Array(NFFT);
        this.im = new Float64Array(NFFT);
        this.prevIn = new Float32Array(HOP);
        this.tail = new Float32Array(HOP);
        this.noise = new Float32Array(BINS);
        this.smooth = new Float32Array(BINS);
        this.clean = new Float32Array(BINS);
        this.reset();
    }

    Denoiser.prototype.reset = function () {
        this.prevIn.fill(0);
        this.tail.fill(0);
        this.noise.fill(0);
        this.smooth.fill(0);
        this.clean.fill(0);
        this.frames = 0;
    };

    Denoiser.prototype.block = function (src, offset, out) {
        var re = this.re, im = this.im, w = this.window, i, k;
        re.fill(0);
        im.fill(0);
        for (i = 0; i < HOP; i++) {
            re[i] = this.prevIn[i] * w[i];
            var x = src[offset + i];
            re[HOP + i] = x * w[HOP + i];
            this.prevIn[i] = x;
        }
        fft(re, im, false);
        this.frames++;
        for (k = 0; k < BINS; k++) {
            var power = re[k] * re[k] + im[k] * im[k];
            this.smooth[k] = this.frames === 1 ? power : 0.8 * this.smooth[k] + 0.2 * power;
            if (this.frames <= 10) this.noise[k] = this.smooth[k];
            else if (this.smooth[k] < this.noise[k]) this.noise[k] = this.smooth[k];
            else this.noise[k] *= 1.004;
            var n = this.noise[k] * 1.6 + 1e-3;
            var snr = 0.96 * this.clean[k] / n + 0.04 * Math.max(0, power / n - 1);
            var g = Math.max(this.floor, snr / (1 + snr));
            this.clean[k] = g * g * power;
            re[k] *= g;
            im[k] *= g;
            if (k > 0 && k < NFFT / 2) {
                re[NFFT - k] = re[k];
                im[NFFT - k] = -im[k];
            }
        }
        fft(re, im, true);
        for (i = 0; i < HOP; i++) {
            var v = this.tail[i] + re[i] / NFFT * w[i];
            out[offset + i] = v > 32767 ? 32767 : v < -32768 ? -32768 : v;
            this.tail[i] = re[HOP + i] / NFFT * w[HOP + i];
        }
    };

    Denoiser.prototype.run = function (buffer) {
        var src = new Int16Array(buffer, 0, buffer.byteLength >> 1);
        if (src.length % HOP) return buffer;
        var out = new Int16Array(src.length);
        for (var o = 0; o < src.length; o += HOP) this.block(src, o, out);
        return out.buffer;
    };

    function Gate(opts) {
        var o = opts || {};
        this.inRate = num(o.sampleRate, 24000);
        this.frameSamples = num(o.frameSamples, 480);
        this.frameMs = this.frameSamples / this.inRate * 1000;
        this.enabled = o.enabled !== false;
        this.useWorker = o.useWorker !== false;
        this.cfg = {
            onThreshold: num(o.sileroOnThreshold, 0.6),
            offThreshold: num(o.sileroOffThreshold, 0.35),
            playbackOnThreshold: num(o.playbackOnThreshold, 0.85),
            minSpeechMs: num(o.minSpeechMs, 96),
            playbackMinSpeechMs: num(o.playbackMinSpeechMs, 256),
            hangoverMs: num(o.hangoverMs, 850),
            preRollMs: num(o.preRollMs, 500),
            noiseMarginDb: num(o.noiseMarginDb, 10),
            playbackMarginDb: num(o.playbackMarginDb, 20),
            sustainMarginDb: num(o.sustainMarginDb, 5),
            absoluteMinDb: num(o.absoluteMinDb, -78),
            profileRangeDb: num(o.profileRangeDb, 11),
            playbackProfileRangeDb: num(o.playbackProfileRangeDb, 11),
            playbackTailMs: num(o.playbackTailMs, 600),
            interruptGraceMs: num(o.interruptGraceMs, 1500),
            failOpenMs: num(o.failOpenMs, 6000),
            makeupTargetDb: num(o.makeupTargetDb, -24),
            makeupMaxDb: num(o.makeupMaxDb, 30),
            inlineBudgetMs: num(o.inlineBudgetMs, CHUNK_MS * 0.45),
            sendSilence: o.sendSilenceWhenGated !== false,
            makeupGain: o.makeupGain !== false,
            ambientMarginDb: num(o.ambientMarginDb, 9),
            strongRangeDb: num(o.strongRangeDb, 6),
            ambientStrongDb: num(o.ambientStrongDb, 10),
            strongWaitMs: num(o.strongWaitMs, 2200),
            maxTurnMs: num(o.maxTurnMs, 18000),
            forcedPauseMs: num(o.forcedPauseMs, 2000),
            noisyGapDb: num(o.noisyGapDb, 24),
            noisyRangeDb: num(o.noisyRangeDb, 8),
            relaxAfterMs: num(o.relaxAfterMs, 8000),
            relaxMaxDb: num(o.relaxMaxDb, 6),
            modelTargetDb: num(o.modelTargetDb, -26),
            modelMaxGainDb: num(o.modelMaxGainDb, 36),
            noiseFilter: o.noiseFilter !== false,
            noiseFilterFloor: num(o.noiseFilterFloor, 0.3)
        };
        this.modelUrls = o.modelUrls || [];
        this.onSpeechStart = null;
        this.onSpeechEnd = null;
        this.onHealth = null;
        this.backend = null;
        this.status = this.enabled ? "loading" : "off";
        this.statusReason = "";
        this.silenceFrame = new ArrayBuffer(this.frameSamples * 2);
        this.ratio = this.inRate / MODEL_RATE;
        this.outList = [];
        this.lastOutSeqs = [];
        this.slots = [];
        for (var i = 0; i < SLOTS; i++) this.slots.push({ id: -1, rmsDb: -90, levelDb: -90 });
        this.acc = new Float32Array(CHUNK);
        this.modelChunk = new Float32Array(CHUNK);
        this.levels = new Float32Array(HEALTH_WINDOW_CHUNKS);
        this.denoiser = this.cfg.noiseFilter ? new Denoiser(this.cfg.noiseFilterFloor) : null;
        this.preloadPromise = null;
        this.nextId = 0;
        this.buildResampler();
        this.reset();
    }

    Gate.prototype.buildResampler = function () {
        var L = 12, phases = 64;
        this.L = L;
        this.phases = phases;
        this.table = null;
        if (this.ratio === 1) return;
        var fc = Math.min(0.5, 0.45 * MODEL_RATE / this.inRate);
        var table = new Float32Array((phases + 1) * 2 * L);
        for (var ph = 0; ph <= phases; ph++) {
            var frac = ph / phases, sum = 0, base = ph * 2 * L, j;
            for (j = -L + 1; j <= L; j++) {
                var d = frac - j, v;
                if (Math.abs(d) < 1e-9) v = 2 * fc;
                else v = Math.sin(2 * Math.PI * fc * d) / (Math.PI * d);
                v *= 0.5 * (1 + Math.cos(Math.PI * d / (L + 0.5)));
                table[base + j + L - 1] = v;
                sum += v;
            }
            for (j = 0; j < 2 * L; j++) table[base + j] /= sum;
        }
        this.table = table;
    };

    Gate.prototype.reset = function () {
        this.rbuf = new Float32Array(4096);
        this.rlen = this.L;
        this.rpos = this.L;
        this.accLen = 0;
        this.preRollFrames = Math.max(1, Math.ceil(this.cfg.preRollMs / this.frameMs));
        this.ringSize = this.preRollFrames + 1;
        this.ringBuf = new Array(this.ringSize);
        this.ringSeq = new Array(this.ringSize);
        this.ringCount = 0;
        this.ringPos = 0;
        this.seq = 0;
        this.lastSentSeq = -1;
        this.open = false;
        this.run = 0;
        this.sinceVoiceMs = 0;
        this.sinceCloseMs = 1e9;
        this.sinceOpenMs = 1e9;
        this.noiseDb = -60;
        this.noiseSeeded = false;
        this.r0 = -90; this.r1 = -90; this.r2 = -90;
        this.profileDb = 0;
        this.profileCount = 0;
        this.gain = 1;
        this.playback = false;
        this.playbackHold = 0;
        this.prob = 0;
        this.rmsDb = -90;
        this.elapsedMs = 0;
        this.passThrough = false;
        this.minValidId = this.nextId;
        this.inflight = 0;
        this.shed = false;
        this.needsReset = false;
        this.costEma = 0;
        this.costSamples = 0;
        this.slowRun = 0;
        this.healthChunks = 0;
        this.healthMax = -120;
        this.micHealth = "unknown";
        this.levelCount = 0;
        this.levelPos = 0;
        this.ambientDb = -90;
        this.peakDb = -90;
        this.turnPeakDb = -90;
        this.turnMs = 0;
        this.sinceStrongMs = 0;
        this.relaxedDb = 0;
        this.anchorDb = -120;
        this.blockMs = 0;
        if (this.denoiser) this.denoiser.reset();
        if (this.backend) this.backend.reset();
    };

    Gate.prototype.attachBackend = function (backend) {
        var self = this;
        this.backend = backend;
        backend.onProb = function (id, p) { self.onProb(id, p); };
        if (backend.kind === "worker") {
            backend.onFail = function (message) {
                self.statusReason = "Voice worker failed: " + message;
                try { backend.dispose(); } catch (e) { }
                if (self.backend === backend) { self.backend = null; self.inflight = 0; }
                self.startInlineFallback();
            };
        }
        this.status = "silero";
        this.statusReason = "";
        this.inflight = 0;
        this.minValidId = this.nextId;
        backend.reset();
    };

    Gate.prototype.useEngine = function (engine) {
        var self = this;
        this.attachBackend(new InlineBackend(engine, function (ms) { self.trackCost(ms); }));
    };

    Gate.prototype.startInlineFallback = function () {
        if (!modelBuffer) { this.status = "unavailable"; return; }
        try {
            this.useEngine(new E.SileroEngine(E.extractWeights(modelBuffer)));
        } catch (err) {
            this.status = "unavailable";
            this.statusReason = err && err.message ? err.message : String(err);
        }
    };

    Gate.prototype.trackCost = function (ms) {
        this.costSamples++;
        this.costEma = this.costSamples === 1 ? ms : this.costEma + 0.1 * (ms - this.costEma);
        if (this.costSamples > 12 && this.costEma > this.cfg.inlineBudgetMs) this.slowRun++;
        else this.slowRun = 0;
        if (this.slowRun >= 20 && this.backend && this.backend.kind === "inline") {
            this.statusReason = "Device too slow for the voice model (" + this.costEma.toFixed(1) + " ms per 32 ms) - using the light detector.";
            try { console.warn("[Dial50 VAD] " + this.statusReason); } catch (e) { }
            this.backend = null;
            this.status = "light";
            this.inflight = 0;
        }
    };

    Gate.prototype.preload = function () {
        var self = this;
        if (!this.enabled) return Promise.resolve(false);
        if (this.backend) return Promise.resolve(true);
        if (this.preloadPromise) return this.preloadPromise;
        this.preloadPromise = fetchModel(this.modelUrls).then(function (buffer) {
            if (!self.useWorker) throw new Error("worker disabled");
            return startWorker(buffer, 8000);
        }).then(function (backend) {
            self.attachBackend(backend);
            modelBuffer = null;
            return true;
        }, function (err) {
            if (modelBuffer) {
                self.startInlineFallback();
                if (self.backend) {
                    modelBuffer = null;
                    return true;
                }
            }
            self.status = "unavailable";
            self.statusReason = err && err.message ? err.message : String(err);
            try { console.error("[Dial50 VAD] " + self.statusReason + " - voice is passed through unfiltered until the model file is reachable."); } catch (e) { }
            return false;
        }).then(function (ok) {
            self.preloadPromise = null;
            return ok;
        });
        return this.preloadPromise;
    };

    Gate.prototype.dispose = function () {
        if (this.backend) this.backend.dispose();
        this.backend = null;
    };

    Gate.prototype.currentStatus = function () {
        if (!this.enabled) return "off";
        if (this.backend) return "silero";
        if (this.status === "unavailable") return "off";
        if (this.status === "light") return "light";
        return this.passThrough ? "off" : "fallback";
    };

    Gate.prototype.fallbackProb = function (chunk, levelDb) {
        var zc = 0;
        for (var i = 1; i < chunk.length; i++) if ((chunk[i - 1] < 0) !== (chunk[i] < 0)) zc++;
        var zcr = zc / chunk.length;
        var margin = levelDb - this.noiseDb;
        if (margin >= this.cfg.noiseMarginDb + 6 && zcr > 0.015 && zcr < 0.4) return 0.8;
        if (margin >= this.cfg.noiseMarginDb + 2 && zcr > 0.015 && zcr < 0.4) return 0.62;
        return 0.1;
    };

    Gate.prototype.pushSample = function (y) {
        this.acc[this.accLen++] = y;
        if (this.accLen === CHUNK) {
            this.accLen = 0;
            this.analyze(this.acc);
        }
    };

    Gate.prototype.analyze = function (chunk) {
        var sum = 0, i;
        for (i = 0; i < CHUNK; i++) sum += chunk[i] * chunk[i];
        var rmsDb = 20 * Math.log10(Math.sqrt(sum / CHUNK) + 1e-9);
        this.r0 = this.r1; this.r1 = this.r2; this.r2 = rmsDb;
        var levelDb = Math.max(this.r0, this.r1, this.r2);

        this.healthChunks++;
        if (rmsDb > this.healthMax) this.healthMax = rmsDb;
        if (this.healthChunks >= HEALTH_WINDOW_CHUNKS) {
            var h = this.healthMax < -85 ? "silent" : this.healthMax < -62 ? "very-quiet" : "ok";
            this.healthChunks = 0;
            this.healthMax = -120;
            if (h !== this.micHealth) {
                this.micHealth = h;
                if (typeof this.onHealth === "function") this.onHealth(h);
            }
        }

        var id = this.nextId++;
        var slot = this.slots[id % SLOTS];
        slot.id = id; slot.rmsDb = rmsDb; slot.levelDb = levelDb;

        this.levels[this.levelPos] = Math.max(-90, rmsDb);
        this.levelPos = (this.levelPos + 1) % this.levels.length;
        if (this.levelCount < this.levels.length) this.levelCount++;
        if (this.levelCount >= 48 && id % 8 === 0) {
            var sorted = Array.prototype.slice.call(this.levels, 0, this.levelCount).sort(function (x, y) { return x - y; });
            this.ambientDb = sorted[Math.floor(sorted.length * 0.15)];
        }

        this.peakDb = Math.max(rmsDb, this.peakDb - 0.1);
        var boostDb = this.peakDb > -80 ? Math.max(0, Math.min(this.cfg.modelMaxGainDb, this.cfg.modelTargetDb - this.peakDb)) : 0;
        var boost = Math.pow(10, boostDb / 20);
        for (i = 0; i < CHUNK; i++) this.modelChunk[i] = Math.max(-1, Math.min(1, chunk[i] * boost));

        var be = this.backend;
        if (be && !this.shed && this.inflight >= MAX_INFLIGHT) {
            this.shed = true;
            try { console.warn("[Dial50 VAD] voice model is falling behind - temporarily using the light detector."); } catch (e) { }
        }
        if (be && this.shed && this.inflight === 0) {
            this.shed = false;
            this.needsReset = true;
        }
        if (be && !this.shed) {
            if (this.needsReset) { be.reset(); this.needsReset = false; }
            this.inflight++;
            be.post(id, this.modelChunk);
        } else {
            this.decide(slot, this.fallbackProb(chunk, levelDb));
        }
    };

    Gate.prototype.onProb = function (id, prob) {
        if (id < this.minValidId) return;
        if (this.inflight > 0) this.inflight--;
        var slot = this.slots[id % SLOTS];
        if (slot.id !== id) return;
        this.decide(slot, prob);
    };

    Gate.prototype.decide = function (slot, prob) {
        var cfg = this.cfg;
        var rmsDb = slot.rmsDb, levelDb = slot.levelDb;
        this.rmsDb = rmsDb;
        this.prob = prob;

        if (!this.open && prob < 0.3) {
            if (!this.noiseSeeded) { this.noiseDb = rmsDb; this.noiseSeeded = true; }
            else this.noiseDb += (rmsDb < this.noiseDb ? 0.25 : 0.03) * (rmsDb - this.noiseDb);
            this.noiseDb = Math.max(-85, Math.min(-30, this.noiseDb));
        }

        var playback = this.playback;
        var resuming = playback && this.sinceCloseMs <= 3000;
        var strict = playback && !resuming;
        var onThr = strict ? cfg.playbackOnThreshold : cfg.onThreshold;
        var profileValid = this.profileCount >= 8;
        var margin = strict && !profileValid ? cfg.playbackMarginDb : cfg.noiseMarginDb;
        var floorDb = Math.max(cfg.absoluteMinDb, this.noiseDb + margin, this.ambientDb + cfg.ambientMarginDb);
        if (profileValid) floorDb = Math.min(floorDb, Math.max(cfg.absoluteMinDb, this.profileDb - 6));
        var range = strict ? cfg.playbackProfileRangeDb : cfg.profileRangeDb;
        var nearOk = !profileValid || levelDb >= this.profileDb - range;
        var candidate = prob >= onThr && levelDb >= floorDb && nearOk;

        this.elapsedMs += CHUNK_MS;
        this.sinceCloseMs += CHUNK_MS;
        this.sinceOpenMs += CHUNK_MS;

        if (!this.open) {
            if (candidate) this.run++; else this.run = Math.max(0, this.run - 1);
            var need = Math.ceil((strict ? cfg.playbackMinSpeechMs : cfg.minSpeechMs) / CHUNK_MS);
            if (this.blockMs > 0) this.blockMs -= CHUNK_MS;
            if (candidate && this.run >= need && this.blockMs <= 0) {
                this.open = true;
                this.run = 0;
                this.sinceVoiceMs = 0;
                this.sinceOpenMs = 0;
                this.sinceStrongMs = 0;
                this.turnMs = 0;
                this.turnPeakDb = levelDb;
                if (typeof this.onSpeechStart === "function") this.onSpeechStart(rmsDb);
            } else if (!playback && profileValid && this.sinceCloseMs > cfg.relaxAfterMs && this.relaxedDb < cfg.relaxMaxDb) {
                var step = CHUNK_MS / 1000;
                this.profileDb -= step;
                this.anchorDb -= step;
                this.relaxedDb += step;
            }
        } else {
            this.turnMs += CHUNK_MS;
            this.turnPeakDb = Math.max(levelDb, this.turnPeakDb - 0.05);
            var reference = profileValid ? this.profileDb : this.turnPeakDb;
            var sustainFloor = Math.max(cfg.absoluteMinDb - 4, this.noiseDb + cfg.sustainMarginDb, Math.min(this.ambientDb + 4, reference - 8));
            var noisy = reference - this.ambientDb < cfg.noisyGapDb;
            var keepRange = noisy ? cfg.noisyRangeDb : cfg.profileRangeDb;
            var voiced = prob >= cfg.offThreshold && levelDb >= sustainFloor && levelDb >= reference - keepRange;
            var strongDb = Math.max(reference - cfg.strongRangeDb, Math.min(this.ambientDb + cfg.ambientStrongDb, reference - 2));
            if (voiced && prob >= 0.5 && levelDb >= strongDb) this.sinceStrongMs = 0;
            else this.sinceStrongMs += CHUNK_MS;
            if (voiced) this.sinceVoiceMs = 0;
            else this.sinceVoiceMs += CHUNK_MS;
            if (prob >= 0.8 && levelDb >= floorDb) {
                if (this.profileCount === 0) {
                    this.profileDb = levelDb;
                    this.profileCount++;
                } else if (this.profileCount < 8 || levelDb >= this.profileDb - 5) {
                    var rate = this.profileCount < 20 ? 0.15 : levelDb > this.profileDb ? 0.08 : 0.02;
                    this.profileDb += rate * (levelDb - this.profileDb);
                    this.profileCount++;
                    this.relaxedDb = 0;
                }
                this.anchorDb = Math.max(this.profileDb, this.anchorDb - 0.002);
                this.profileDb = Math.max(this.profileDb, this.anchorDb - cfg.relaxMaxDb);
            }
            var tooLong = this.turnMs >= cfg.maxTurnMs;
            if (tooLong) this.blockMs = cfg.forcedPauseMs;
            if (tooLong || this.sinceVoiceMs >= cfg.hangoverMs || this.sinceStrongMs >= cfg.strongWaitMs) {
                this.open = false;
                this.sinceCloseMs = 0;
                this.r0 = -90; this.r1 = -90; this.r2 = -90;
                if (typeof this.onSpeechEnd === "function") this.onSpeechEnd(rmsDb);
            }
        }

        if (cfg.makeupGain && (this.open || this.profileCount >= 8)) {
            var speechDb = this.profileCount >= 8 ? this.profileDb : this.turnPeakDb;
            var gainDb = Math.min(cfg.makeupMaxDb, cfg.makeupTargetDb - speechDb, -42 - this.ambientDb);
            var wanted = Math.pow(10, Math.max(0, gainDb) / 20);
            this.gain += (wanted < this.gain ? 0.3 : 0.15) * (wanted - this.gain);
        }
    };

    Gate.prototype.applyGain = function (buffer) {
        if (this.gain < 1.05) return buffer;
        var src = new Int16Array(buffer, 0, buffer.byteLength >> 1);
        var out = new Int16Array(src.length), g = this.gain;
        for (var i = 0; i < src.length; i++) {
            var v = src[i] * g;
            var m = v < 0 ? -v : v;
            if (m > 24576) {
                m = 24576 + 8191 * Math.tanh((m - 24576) / 8191);
                v = v < 0 ? -m : m;
            }
            out[i] = v;
        }
        return out.buffer;
    };

    Gate.prototype.process = function (buffer, playbackActive) {
        var out = this.outList;
        out.length = 0;
        this.lastOutSeqs.length = 0;
        if (!this.enabled || !buffer) { if (buffer) out.push(buffer); return out; }

        if (!this.backend) {
            if (this.status === "unavailable") { out.push(buffer); return out; }
            if (this.status === "loading" && this.elapsedMs >= this.cfg.failOpenMs) this.passThrough = true;
            if (this.passThrough) { this.elapsedMs += this.frameMs; out.push(buffer); return out; }
        } else {
            this.passThrough = false;
        }

        var pcm = new Int16Array(buffer, 0, buffer.byteLength >> 1);
        if (playbackActive) this.playbackHold = this.cfg.playbackTailMs;
        else if (this.playbackHold > 0) this.playbackHold -= this.frameMs;
        this.playback = !!playbackActive || this.playbackHold > 0;

        this.resampleInto(pcm);

        var seq = this.seq++;
        this.ringBuf[this.ringPos] = this.denoiser ? this.denoiser.run(buffer) : buffer;
        this.ringSeq[this.ringPos] = seq;
        this.ringPos = (this.ringPos + 1) % this.ringSize;
        if (this.ringCount < this.ringSize) this.ringCount++;

        if (this.open) {
            var start = (this.ringPos - this.ringCount + this.ringSize * 2) % this.ringSize;
            for (var r = 0; r < this.ringCount; r++) {
                var idx = (start + r) % this.ringSize;
                if (this.ringSeq[idx] > this.lastSentSeq) {
                    out.push(this.applyGain(this.ringBuf[idx]));
                    this.lastOutSeqs.push(this.ringSeq[idx]);
                }
            }
            this.lastSentSeq = seq;
        } else if (this.cfg.sendSilence) {
            out.push(this.silenceFrame);
        }
        return out;
    };

    Gate.prototype.resampleInto = function (pcm) {
        var n = pcm.length, i;
        if (this.rlen + n > this.rbuf.length) {
            var bigger = new Float32Array(Math.max(this.rbuf.length * 2, this.rlen + n));
            bigger.set(this.rbuf.subarray(0, this.rlen));
            this.rbuf = bigger;
        }
        var rb = this.rbuf;
        for (i = 0; i < n; i++) rb[this.rlen + i] = pcm[i] / 32768;
        this.rlen += n;

        var L = this.L, ratio = this.ratio, table = this.table, phases = this.phases;
        while (this.rpos + L < this.rlen) {
            var y;
            if (ratio === 1) {
                y = rb[Math.floor(this.rpos)];
            } else {
                var n0 = Math.floor(this.rpos), frac = this.rpos - n0;
                var ph = Math.round(frac * phases);
                if (ph === phases) { ph = 0; n0 += 1; }
                var tb = ph * 2 * L, s0 = n0 - L + 1;
                y = 0;
                for (var j = 0; j < 2 * L; j++) y += table[tb + j] * rb[s0 + j];
            }
            this.rpos += ratio;
            this.pushSample(y);
        }
        var drop = Math.floor(this.rpos) - L;
        if (drop > 0) {
            rb.copyWithin(0, drop, this.rlen);
            this.rlen -= drop;
            this.rpos -= drop;
        }
    };

    Gate.prototype.isOpen = function () { return this.open; };

    Gate.prototype.acceptServerInterrupt = function () {
        if (!this.enabled || this.currentStatus() === "off") return true;
        if (this.open) return true;
        return this.sinceCloseMs <= this.cfg.interruptGraceMs;
    };

    Gate.prototype.getState = function () {
        return {
            isSpeaking: this.open,
            lastRms: Math.pow(10, this.rmsDb / 20),
            threshold: this.cfg.onThreshold,
            probability: this.prob,
            levelDb: this.rmsDb,
            noiseFloorDb: this.noiseDb,
            speakerLevelDb: this.profileCount >= 8 ? this.profileDb : null,
            status: this.currentStatus(),
            engine: this.backend ? this.backend.kind : "none",
            micHealth: this.micHealth,
            inflight: this.inflight,
            reason: this.statusReason
        };
    };

    return {
        create: function (opts) { return new Gate(opts); },
        extractWeights: E.extractWeights,
        SileroEngine: E.SileroEngine,
        CHUNK: CHUNK
    };
})();

function vadModelUrls() {
    var list = [];
    function add(url) { if (url && list.indexOf(url) === -1) list.push(url); }
    if (typeof vadCfg.modelUrl === "string") add(vadCfg.modelUrl);
    add("/models/silero-vad.onnx");
    if (DIAL50_SCRIPT_BASE) add(DIAL50_SCRIPT_BASE + "silero-vad.onnx");
    ["/silero-vad.onnx", "/lib/silero-vad.onnx", "/js/silero-vad.onnx",
        "/assets/silero-vad.onnx", "/voice-agent/silero-vad.onnx"].forEach(add);
    return list;
}

var voiceGate = Dial50VoiceGate.create(Object.assign({}, vadCfg, {
    sampleRate: SAMPLE_RATE,
    frameSamples: MIC_FRAME_SAMPLES,
    modelUrls: vadModelUrls()
}));
var localVad = voiceGate;
var localBargeIn = vadCfg.localBargeIn === true;
var guardServerInterrupts = vadCfg.guardServerInterrupts !== false;

function publishVadStatus() {
    try {
        document.documentElement.setAttribute("data-vad-status", voiceGate.currentStatus());
        document.documentElement.setAttribute("data-mic-health", voiceGate.micHealth);
    } catch (error) { }
}

voiceGate.onHealth = function (health) {
    publishVadStatus();
    if (health === "silent") console.warn("[Dial50 VAD] The microphone is delivering silence. Check the device microphone / browser permission.");
    else if (health === "very-quiet") console.warn("[Dial50 VAD] The microphone signal is very quiet; the gate is boosting it.");
};

voiceGate.onSpeechStart = function (rms) { onLocalSpeechStart(rms); };
voiceGate.onSpeechEnd = function (rms) { onLocalSpeechEnd(rms); };

if (voiceGate.enabled && vadCfg.preload !== false && !isEmbeddedInUnifiedHost()) {
    setTimeout(function () { voiceGate.preload().then(publishVadStatus); }, 800);
}
publishVadStatus();

function isPlaybackActive() {
    return !!(audioContext && activeSources.length > 0 && audioContext.currentTime < nextPlayTime);
}

function gateMicFrame(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 2) return buffer ? [buffer] : [];
    return voiceGate.process(buffer, isPlaybackActive());
}

function processLocalVADFrame(buffer) {
    return gateMicFrame(buffer);
}

function shouldHonorServerInterrupt(msg) {
    if (!guardServerInterrupts) return true;
    if (msg.type === "interrupt") {
        var reason = String(msg.reason || msg.cause || msg.source || "");
        if (reason && !/speech|user|barge|vad|voice/i.test(reason)) return true;
    }
    return voiceGate.acceptServerInterrupt();
}

function onLocalSpeechStart(rms) {
    if (localBargeIn) flushPlayback();
    var layer = document.getElementById("callLayer");
    if (layer) {
        var status = layer.getAttribute("data-status");
        if (status === "speaking" || status === "thinking") setCallStatus("listening");
    }
}

function onLocalSpeechEnd() {
    var layer = document.getElementById("callLayer");
    if (layer && layer.getAttribute("data-status") === "listening") setCallStatus("thinking");
}

var MIC_WORKLET_SOURCE = `
class MicProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super();
        const o = options.processorOptions;
        this.ratio = o.inputRate / o.targetRate;
        this.frameSize = o.frameSize;
        this.buf = new Int16Array(this.frameSize);
        this.n = 0;
        this.pos = 0;
        this.prev = 0;
        this.muted = false;
        this.port.onmessage = (e) => {
            if (e.data && "muted" in e.data) this.muted = e.data.muted;
        };
    }
    push(x) {
        let v = 0;
        if (!this.muted) {
            const s = Math.max(-1, Math.min(1, x));
            v = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }
        this.buf[this.n++] = v;
        if (this.n === this.frameSize) {
            const out = this.buf.buffer;
            this.port.postMessage(out, [out]);
            this.buf = new Int16Array(this.frameSize);
            this.n = 0;
        }
    }
    process(inputs) {
        const ch = inputs[0] && inputs[0][0];
        if (!ch || ch.length === 0) return true;
        let pos = this.pos;
        while (pos < ch.length - 1) {
            const i = Math.floor(pos);
            const frac = pos - i;
            const a = i < 0 ? this.prev : ch[i];
            const b = ch[i + 1];
            this.push(a + (b - a) * frac);
            pos += this.ratio;
        }
        this.pos = pos - ch.length;
        this.prev = ch[ch.length - 1];
        return true;
    }
}
registerProcessor("mic-processor", MicProcessor);
`;

function playPCM16(buffer) {
    if (!audioContext) return;
    var int16Array = new Int16Array(buffer);
    var float32Array = new Float32Array(int16Array.length);
    for (var i = 0; i < int16Array.length; i++) {
        float32Array[i] = int16Array[i] / 32768.0;
    }
    var audioBuffer = audioContext.createBuffer(1, float32Array.length, SAMPLE_RATE);
    audioBuffer.getChannelData(0).set(float32Array);

    var source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(speakerGainNode);

    var currentTime = audioContext.currentTime;
    if (nextPlayTime < currentTime) nextPlayTime = currentTime;
    source.start(nextPlayTime);
    nextPlayTime += audioBuffer.duration;

    activeSources.push(source);
    source.onended = function () {
        activeSources = activeSources.filter(function (s) { return s !== source; });
        scheduleDrainCheck();
    };
}

function scheduleDrainCheck() {
    clearTimeout(drainTimer);
    drainTimer = setTimeout(function () {
        if (activeSources.length === 0 && audioContext &&
            audioContext.currentTime >= nextPlayTime - 0.02) {
            setCallStatus("listening");
        }
    }, 200);
}

function toggleSpeaker() {
    speakerMuted = !speakerMuted;
    if (speakerGainNode) speakerGainNode.gain.value = speakerMuted ? 0 : 1;
    if (speakerBtn) {
        speakerBtn.classList.toggle("muted", speakerMuted);
        speakerBtn.setAttribute("aria-label", speakerMuted ? "Turn speaker on" : "Mute speaker");
    }
}

function flushPlayback() {
    clearTimeout(drainTimer);
    activeSources.forEach(function (s) { try { s.stop(); } catch (e) { } });
    activeSources = [];
    nextPlayTime = audioContext ? audioContext.currentTime : 0;
}

function createAudioContext() {
    var Ctor = window.AudioContext || window.webkitAudioContext;
    try {
        return new Ctor({ sampleRate: SAMPLE_RATE });
    } catch (error) {
        return new Ctor();
    }
}

async function openMicrophoneStream() {
    var echo = vadCfg.echoCancellation !== false;
    var suppress = vadCfg.noiseSuppression !== false;
    var attempts = [
        { channelCount: 1, sampleRate: SAMPLE_RATE, echoCancellation: echo, noiseSuppression: suppress, autoGainControl: false, voiceIsolation: true },
        { channelCount: 1, echoCancellation: echo, noiseSuppression: suppress, autoGainControl: false },
        { echoCancellation: echo, noiseSuppression: suppress },
        true
    ];
    var lastError = null;
    for (var i = 0; i < attempts.length; i++) {
        try {
            return await navigator.mediaDevices.getUserMedia({ audio: attempts[i] });
        } catch (error) {
            lastError = error;
            var name = error && error.name;
            if (name === "NotAllowedError" || name === "SecurityError" || name === "AbortError") break;
            console.warn("Microphone request " + (i + 1) + " failed (" + (name || error) + "), trying simpler settings.");
        }
    }
    throw lastError;
}

function createScriptMicTap(context) {
    var node = context.createScriptProcessor(2048, 1, 1);
    var ratio = context.sampleRate / SAMPLE_RATE;
    var frame = new Int16Array(MIC_FRAME_SAMPLES);
    var count = 0;
    var pos = 0;
    var prev = 0;
    var muted = false;
    node.port = {
        onmessage: null,
        postMessage: function (message) {
            if (message && "muted" in message) muted = !!message.muted;
        }
    };
    node.onaudioprocess = function (event) {
        var input = event.inputBuffer.getChannelData(0);
        if (!input || !input.length) return;
        while (pos < input.length - 1) {
            var i = Math.floor(pos);
            var frac = pos - i;
            var a = i < 0 ? prev : input[i];
            var b = input[i + 1];
            var value = 0;
            if (!muted) {
                var s = Math.max(-1, Math.min(1, a + (b - a) * frac));
                value = s < 0 ? s * 0x8000 : s * 0x7FFF;
            }
            frame[count++] = value;
            if (count === frame.length) {
                var out = frame.buffer;
                frame = new Int16Array(MIC_FRAME_SAMPLES);
                count = 0;
                if (node.port.onmessage) node.port.onmessage({ data: out });
            }
            pos += ratio;
        }
        pos -= input.length;
        prev = input[input.length - 1];
    };
    return node;
}

function watchAudioContext(context) {
    context.onstatechange = function () {
        if (context !== audioContext || !callSessionActive) return;
        if (context.state === "suspended" || context.state === "interrupted") {
            context.resume().catch(function () { });
        }
    };
}

async function loadMicWorklet(context) {
    var blobUrl = URL.createObjectURL(new Blob([MIC_WORKLET_SOURCE], { type: "application/javascript" }));
    try {
        await context.audioWorklet.addModule(blobUrl);
        return true;
    } catch (error) {
        console.warn("AudioWorklet could not start, using the compatibility microphone path:", error && error.message ? error.message : error);
        return false;
    } finally {
        URL.revokeObjectURL(blobUrl);
    }
}

var micRecoveryTimer = null;

function watchMicrophoneTracks(stream) {
    stream.getAudioTracks().forEach(function (track) {
        track.onended = function () {
            if (stream !== mediaStream || !callSessionActive) return;
            clearTimeout(micRecoveryTimer);
            micRecoveryTimer = setTimeout(function () {
                if (stream !== mediaStream || !callSessionActive) return;
                var generation = callSessionGeneration;
                startMicrophone().then(function () {
                    if (generation !== callSessionGeneration || !callSessionActive) stopMicrophone();
                }).catch(function (error) {
                    console.warn("Microphone could not be restarted:", error && error.message ? error.message : error);
                    if (generation === callSessionGeneration && callSessionActive) endChat("microphone-required");
                });
            }, 600);
        };
    });
}

async function startMicrophone() {
    var hasLiveMicrophone = mediaStream && mediaStream.getAudioTracks().some(function (track) {
        return track.readyState === "live" && track.enabled;
    });
    if (audioContext && audioContext.state !== "closed" && hasLiveMicrophone && micNode) {
        if (audioContext.state === "suspended") await audioContext.resume();
        return;
    }

    flushPlayback();
    stopMicrophone();
    audioContext = createAudioContext();
    if (audioContext.state === "suspended") await audioContext.resume();

    var ctxRef = audioContext;
    watchAudioContext(ctxRef);

    speakerGainNode = audioContext.createGain();
    speakerGainNode.gain.value = speakerMuted ? 0 : 1;
    speakerGainNode.connect(audioContext.destination);
    nextPlayTime = audioContext.currentTime;

    mediaStream = await openMicrophoneStream();

    if (audioContext.sampleRate !== SAMPLE_RATE) {
        console.warn("AudioContext runs at " + audioContext.sampleRate + " Hz — resampling mic to " + SAMPLE_RATE + " Hz.");
    }

    var useWorklet = !!(audioContext.audioWorklet && typeof AudioWorkletNode !== "undefined");
    if (useWorklet) useWorklet = await loadMicWorklet(audioContext);

    try {
        micSource = audioContext.createMediaStreamSource(mediaStream);
    } catch (error) {
        console.warn("Microphone rate differs from the audio output, switching to the device rate:", error && error.message ? error.message : error);
        audioContext.onstatechange = null;
        audioContext.close().catch(function () { });
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        if (audioContext.state === "suspended") await audioContext.resume();
        ctxRef = audioContext;
        watchAudioContext(ctxRef);
        speakerGainNode = audioContext.createGain();
        speakerGainNode.gain.value = speakerMuted ? 0 : 1;
        speakerGainNode.connect(audioContext.destination);
        nextPlayTime = audioContext.currentTime;
        useWorklet = !!(audioContext.audioWorklet && typeof AudioWorkletNode !== "undefined");
        if (useWorklet) useWorklet = await loadMicWorklet(audioContext);
        micSource = audioContext.createMediaStreamSource(mediaStream);
    }
    watchMicrophoneTracks(mediaStream);
    if (useWorklet) {
        micNode = new AudioWorkletNode(audioContext, "mic-processor", {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [1],
            channelCount: 1,
            channelCountMode: "explicit",
            processorOptions: {
                inputRate: audioContext.sampleRate,
                targetRate: SAMPLE_RATE,
                frameSize: MIC_FRAME_SAMPLES
            }
        });
    } else {
        micNode = createScriptMicTap(audioContext);
    }
    micNode.port.postMessage({ muted: micMuted });
    voiceGate.reset();
    voiceGate.preload().then(publishVadStatus);
    publishVadStatus();
    micNode.port.onmessage = function (e) {
        var frames = gateMicFrame(e.data);
        if (!frames.length || !ws || ws.readyState !== WebSocket.OPEN) return;
        for (var f = 0; f < frames.length; f++) {
            if (ws.bufferedAmount >= MAX_MIC_BACKLOG_BYTES) break;
            if (frames[f] === voiceGate.silenceFrame && ws.bufferedAmount >= MAX_SILENCE_BACKLOG_BYTES) continue;
            try { ws.send(frames[f]); } catch (err) { }
        }
    };

    highPassNode = audioContext.createBiquadFilter();
    highPassNode.type = "highpass";
    highPassNode.frequency.value = 120;
    highPassNode.Q.value = 0.7;

    micSink = audioContext.createGain();
    micSink.gain.value = 0;
    micSource.connect(highPassNode);
    highPassNode.connect(micNode);
    micNode.connect(micSink);
    micSink.connect(audioContext.destination);
}

function stopMicrophone() {
    clearTimeout(micRecoveryTimer);
    if (localVad) localVad.reset();
    if (micSource) { micSource.disconnect(); micSource = null; }
    if (highPassNode) { highPassNode.disconnect(); highPassNode = null; }
    if (micNode) { micNode.port.onmessage = null; micNode.onaudioprocess = null; micNode.disconnect(); micNode = null; }
    if (micSink) { micSink.disconnect(); micSink = null; }
    if (mediaStream) { mediaStream.getTracks().forEach(function (t) { t.stop(); }); mediaStream = null; }
    if (audioContext) {
        audioContext.onstatechange = null;
        audioContext.close().catch(function () { });
        audioContext = null;
    }
}

document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible" || !callSessionActive
        || !audioContext || audioContext.state !== "suspended") return;

    audioContext.resume().catch(function (error) {
        console.warn("Voice audio could not resume after returning to the call tab:", error && error.message ? error.message : error);
    });
});

function emitTranscript(msg, kind) {
    try {
        var text = typeof msg.text === "string" ? msg.text
            : typeof msg.transcript === "string" ? msg.transcript
                : typeof msg.delta === "string" ? msg.delta
                    : typeof msg.content === "string" ? msg.content : "";
        var role = String(msg.role || msg.speaker || msg.source || "").toLowerCase();
        if (role === "agent" || role === "ai" || role === "bot" || role === "model") role = "assistant";

        if (role !== "user" && role !== "assistant") role = kind === "full" ? "user" : "assistant";
        window.dispatchEvent(new CustomEvent("voice-agent:transcript", {
            detail: { role: role, text: text, final: kind !== "delta", kind: kind }
        }));
    } catch (e) { }
}

var voiceTrace = [];

function traceVoice(direction, type, size) {
    voiceTrace.push({ t: new Date().toISOString().slice(11, 23), d: direction, type: type || "?", n: size || 0 });
    if (voiceTrace.length > 25) voiceTrace.shift();
}

var VOICE_DEBUG_KEY = "dial50_voice_debug";

function persistVoiceDebug(event, data) {
    try {
        var list = JSON.parse(localStorage.getItem(VOICE_DEBUG_KEY) || "[]");
        list.push({ at: new Date().toISOString(), page: location.pathname, event: event, data: data || null });
        while (list.length > 30) list.shift();
        localStorage.setItem(VOICE_DEBUG_KEY, JSON.stringify(list));
    } catch (e) { }
}

window.showVoiceDebug = function () {
    try {
        var list = JSON.parse(localStorage.getItem(VOICE_DEBUG_KEY) || "[]");
        console.table(list.map(function (item) {
            return { at: item.at, page: item.page, event: item.event, data: JSON.stringify(item.data) };
        }));
        return list;
    } catch (e) { return []; }
};

window.clearVoiceDebug = function () {
    try { localStorage.removeItem(VOICE_DEBUG_KEY); } catch (e) { }
};

window.addEventListener("pagehide", function () {
    persistVoiceDebug("page-unload", { callSessionActive: callSessionActive, state: document.body ? document.body.getAttribute("data-state") : null });
});

(function () {
    try {
        var previous = JSON.parse(localStorage.getItem(VOICE_DEBUG_KEY) || "[]");
        if (previous.length) {
            void previous.slice(-8);
        }
    } catch (e) { }
})();

function stopHeartbeat() {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
}

function startHeartbeat(socket) {
    stopHeartbeat();
    if (!CLIENT_HEARTBEAT_MS) return;
    heartbeatTimer = setInterval(function () {
        if (ws !== socket || socket.readyState !== WebSocket.OPEN) return;
        try { socket.send(JSON.stringify({ type: "ping", timestamp: Date.now() })); } catch (e) { }
    }, CLIENT_HEARTBEAT_MS);
}

function sendTextSafely(socket, message) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    var encoded;
    try { encoded = JSON.stringify(message); } catch (e) { return true; }

    if (encoded.length > MAX_APP_MESSAGE_CHARS) {
        if (message && message.type === "app_context" && message.context) {
            var slim = Object.assign({}, message.context);
            ["items", "actions", "choices", "fields", "controls", "headings"].some(function (key) {
                if (!Array.isArray(slim[key])) return false;
                while (slim[key].length > 5 && JSON.stringify(Object.assign({}, message, { context: slim })).length > MAX_APP_MESSAGE_CHARS) {
                    slim[key] = slim[key].slice(0, Math.floor(slim[key].length * 0.7));
                }
                return JSON.stringify(Object.assign({}, message, { context: slim })).length <= MAX_APP_MESSAGE_CHARS;
            });
            encoded = JSON.stringify(Object.assign({}, message, { context: slim }));
        }
        if (encoded.length > MAX_APP_MESSAGE_CHARS) {
            console.warn("Voice message dropped: still " + encoded.length + " chars after trimming.");
            return true;
        }
    }

    if (socket.bufferedAmount > MAX_WS_BUFFERED_BYTES) {
        if (message && message.type === "app_context") return true;
        return false;
    }

    try {
        socket.send(encoded);
        traceVoice("out", message && message.type, encoded.length);
        return true;
    } catch (error) {
        if (socket.readyState !== WebSocket.OPEN) return false;
        console.error("Could not send voice-agent message:", error);
        return true;
    }
}

function flushPendingVoiceMessages(socket) {
    clearTimeout(queueFlushTimer);
    queueFlushTimer = null;
    while (pendingVoiceMessages.length && ws === socket && socket.readyState === WebSocket.OPEN) {
        if (!sendTextSafely(socket, pendingVoiceMessages[0])) break;
        pendingVoiceMessages.shift();
    }
    if (pendingVoiceMessages.length && ws === socket && socket.readyState === WebSocket.OPEN) {
        queueFlushTimer = setTimeout(function () { flushPendingVoiceMessages(socket); }, 250);
    }
}

async function connectToAvatarBackend() {
    if (!body) body = document.body;
    if (!body || !["connecting", "connected"].includes(body.getAttribute("data-state"))
        || connectionInProgress || (callSessionActive && serverEnding) || (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN))) {
        return;
    }

    if (!callSessionActive) {
        if (callOwnerPending) return;
        callOwnerPending = true;
        var ownsCall = false;
        try { ownsCall = await claimCallOwnership(); } finally { callOwnerPending = false; }
        if (!ownsCall) {
            console.warn("Voice call not started: another window already owns the call.");
            setState("idle");
            setCallStatus("call-in-other-window");
            return;
        }
        if (!body || !["connecting", "connected"].includes(body.getAttribute("data-state"))) {
            releaseCallOwnership();
            return;
        }

        callSessionActive = true;
        callHasConnected = false;
        resetFarewell();
        callSessionGeneration += 1;
        timeLeft = SESSION_SECONDS;
        resetCallTimer();
        userEndedCall = false;
        serverEnding = false;

        if (window.UnifiedAIBridge && typeof window.UnifiedAIBridge.connect === "function") {
            window.UnifiedAIBridge.connect();
        }
    }

    var sessionGeneration = callSessionGeneration;
    var sessionIsCurrent = function () {
        return callSessionActive && sessionGeneration === callSessionGeneration
            && body && ["connecting", "connected"].includes(body.getAttribute("data-state"));
    };

    connectionInProgress = true;
    serverEnding = false;

    try {
        await languageReady;
        if (!sessionIsCurrent()) return;
        await startMicrophone();
        if (!sessionIsCurrent()) return;
        setCallStatus("ringing");

        var token = await fetchToken();
        if (!sessionIsCurrent()) return;
        if (!token) throw new Error("No token — cannot open /voice-assistant.");

        var wsUrl = BACKEND_WS + "/voice-assistant?token=" + encodeURIComponent(token);

        var bridgeSession = CFG.SEND_SESSION_IN_WS === true && window.UnifiedAIBridge;
        if (bridgeSession && bridgeSession.sessionId) {
            wsUrl += "&session_id=" + encodeURIComponent(bridgeSession.sessionId)
                + "&device_id=" + encodeURIComponent(bridgeSession.deviceId || "");
        }

        var socket = new WebSocket(wsUrl);
        socket.binaryType = "arraybuffer";
        ws = socket;
        var openedAt = 0;
        var serverEndReason = "";

        clearTimeout(connectionTimeoutTimer);
        connectionTimeoutTimer = setTimeout(function () {
            if (ws === socket && socket.readyState === WebSocket.CONNECTING) {
                socket.close(4000, "Connection timed out");
            }
        }, 45000);

        socket.onopen = function () {
            if (ws !== socket) return;
            openedAt = Date.now();
            callHasConnected = true;
            clearTimeout(connectionTimeoutTimer);
            connectionTimeoutTimer = null;
            connectionInProgress = false;

            goConnected();
            startHeartbeat(socket);
            window.dispatchEvent(new CustomEvent("voice-agent:connection-state", {
                detail: { connected: true, reconnecting: false }
            }));

            clearTimeout(queueFlushTimer);
            queueFlushTimer = setTimeout(function () { flushPendingVoiceMessages(socket); }, APP_MESSAGE_DELAY_MS);
        };

        socket.onmessage = function (event) {
            if (ws !== socket) return;

            if (event.data instanceof ArrayBuffer) {
                setCallStatus("speaking");
                playPCM16(event.data);
                return;
            }

            var msg;
            try { msg = JSON.parse(event.data); } catch (e) { return; }
            if (!msg || typeof msg !== "object") return;
            traceVoice("in", msg.type, String(event.data).length);

            switch (msg.type) {
                case "interrupt":
                case "speech_started":
                case "input_audio_buffer.speech_started":
                    if (!shouldHonorServerInterrupt(msg)) break;
                    flushPlayback();
                    setCallStatus("listening");
                    if (farewellEndTimer) scheduleFarewellEnd(FAREWELL_INTERRUPT_DELAY_MS);
                    break;

                case "user_speaking":
                    if (msg.speaking) setCallStatus("listening");
                    break;

                case "agent_speaking":
                    if (msg.speaking) setCallStatus("speaking");
                    break;

                case "transcript":
                    trackFarewell(msg, "full");
                    emitTranscript(msg, "full");
                    var cl = document.getElementById("callLayer");
                    if (cl && cl.getAttribute("data-status") !== "speaking") {
                        setCallStatus("thinking");
                    }
                    break;

                case "app_action":
                    window.dispatchEvent(new CustomEvent("voice-agent:app-action", { detail: msg }));
                    break;

                case "video.play":
                case "video.stop":
                case "video_request":
                case "open_video":
                case "play_video":
                    window.dispatchEvent(new CustomEvent("voice-agent:app-action", {
                        detail: Object.assign({}, msg, {
                            action: msg.type === "video.stop" ? "video.stop" : "video.play"
                        })
                    }));
                    break;

                case "ping":
                    if (CFG.REPLY_TO_PING === true && socket.readyState === WebSocket.OPEN) {
                        try {
                            var pongMessage = { type: "pong" };
                            if (msg.id !== undefined) pongMessage.id = msg.id;
                            if (msg.timestamp !== undefined) pongMessage.timestamp = msg.timestamp;
                            socket.send(JSON.stringify(pongMessage));
                        } catch (error) { }
                    }
                    break;

                case "transcript_delta":
                case "response.audio_transcript.delta":
                    trackFarewell(msg, "delta");
                    emitTranscript(msg, "delta");
                    break;

                case "transcript_done":
                case "response.audio_transcript.done":
                    trackFarewell(msg, "done");
                    emitTranscript(msg, "done");
                    break;

                case "pong":
                case "session.created":
                case "session.updated":
                case "session_started":
                    break;

                case "call_ended": {
                    serverEnding = true;
                    serverEndReason = String(msg.reason || "");
                    console.warn("[voice] server sent call_ended" + (serverEndReason ? ": " + serverEndReason : ""));
                    var remainingMs = audioContext
                        ? Math.max(0, (nextPlayTime - audioContext.currentTime) * 1000)
                        : 0;
                    clearTimeout(serverEndTimer);
                    serverEndTimer = setTimeout(function () {
                        if (sessionGeneration !== callSessionGeneration || !callSessionActive) return;
                        endChat("remote-ended");
                    }, remainingMs + 300);
                    break;
                }

                default:

                    break;
            }
        };

        socket.onclose = function (event) {
            if (ws !== socket) return;

            var aliveMs = openedAt ? Date.now() - openedAt : 0;
            console.warn("Voice socket closed — code " + event.code
                + (event.reason ? ", reason: " + event.reason : "")
                + ", clean: " + event.wasClean + ", alive " + Math.round(aliveMs / 1000) + " s");

            console.warn("[voice] last messages before close:", JSON.stringify(voiceTrace.slice(-12)));
            window.lastVoiceClose = {
                code: event.code,
                reason: event.reason,
                clean: event.wasClean,
                aliveSeconds: Math.round(aliveMs / 1000),
                serverEndReason: serverEndReason,
                trace: voiceTrace.slice()
            };
            persistVoiceDebug("socket-close", window.lastVoiceClose);

            clearTimeout(connectionTimeoutTimer);
            clearTimeout(statusTransitionTimer);
            clearTimeout(queueFlushTimer);
            stopHeartbeat();
            connectionTimeoutTimer = null;
            statusTransitionTimer = null;
            queueFlushTimer = null;
            connectionInProgress = false;
            ws = null;

            if (serverEnding || userEndedCall || !callSessionActive) return;

            if (isGoodbyeEnding(serverEndReason || event.reason)) {
                endChat("remote-ended");
                return;
            }

            var reasonStatus = AUTH_CLOSE_CODES.indexOf(event.code) !== -1
                ? "token-unavailable"
                : (!openedAt ? "connection-failed" : "disconnected");
            endChat(reasonStatus);

            var closeStatusEl = document.getElementById("callStatus");
            if (closeStatusEl) {
                closeStatusEl.textContent += " (code " + event.code + ", " + Math.round(aliveMs / 1000) + "s)";
            }
        };

        socket.onerror = function () {
            if (ws !== socket) return;
            try {
                if (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN) {
                    socket.close(4000, "Connection error");
                }
            } catch (e) { }
        };
    } catch (err) {
        if (!sessionIsCurrent()) return;
        connectionInProgress = false;
        console.error("Could not start call:", err);
        if (err && (err.name === "NotAllowedError" || err.name === "SecurityError")) {
            endChat("microphone-required");
            return;
        }
        endChat("connection-failed");
    }
}

function scheduleVoiceReconnect(reason) {
    console.warn("Voice call dropped, not reconnecting:", reason || "");
    if (callSessionActive) endChat("disconnected");
}

function setCallStatus(status) {
    var callLayer = document.getElementById("callLayer");
    var callStatus = document.getElementById("callStatus");
    var callTitle = document.getElementById("callTitle");

    if (!callLayer || !callStatus) return;
    callLayer.setAttribute("data-status", status);

    var labels = {
        dialing: "Connecting voice / audio...",
        ringing: "Connecting...",
        connecting: "Connecting...",
        reconnecting: "Reconnecting...",
        "connection-lost": "Connection lost. Reconnecting...",
        "service-busy": "Voice service busy. Please try again later.",
        "token-unavailable": "Could not start the voice call. Please try again.",
        "connection-failed": "Voice connection failed. Please try again.",
        connected: "Connected...",
        listening: "Listening...",
        thinking: "Thinking...",
        speaking: "Speaking...",
        ended: "Call ended.",
        "remote-ended": "Voice service ended the call.",
        disconnected: "Connection lost. Please restart.",
        "microphone-required": "Allow microphone access to start.",
        "call-in-other-window": "A voice call is already active in another window."
    };
    callStatus.textContent = labels[status] || "Listening...";

    if (callTitle) {
        callTitle.textContent = (status === "dialing" || status === "ringing")
            ? "Dial50 Room Assistant"
            : "Dial50 Demo Hospital";
    }
}

function endChat(finalStatus) {
    if (callSessionActive && AUTOMATIC_END_STATUSES.indexOf(finalStatus) === -1
        && Date.now() - lastEndClickAt > END_CLICK_WINDOW_MS) {
        console.warn("[voice] blocked a request to end the call without an End button click", new Error().stack);
        return;
    }
    lastEndClickAt = 0;
    persistVoiceDebug("endChat", { status: finalStatus || "ended", stack: String(new Error().stack || "").split("\n").slice(1, 7) });

    userEndedCall = true;
    serverEnding = false;
    callSessionActive = false;
    callSessionGeneration += 1;
    connectionInProgress = false;

    if (window.UnifiedAIBridge && typeof window.UnifiedAIBridge.disconnect === "function") {
        window.UnifiedAIBridge.disconnect();
    }

    pendingVoiceMessages = [];

    releaseCallOwnership();
    stopHeartbeat();

    clearInterval(countdownTimer);
    countdownTimer = null;
    resetCallTimer();
    clearTimeout(drainTimer);
    clearTimeout(connectionTimeoutTimer);
    clearTimeout(statusTransitionTimer);
    clearTimeout(serverEndTimer);
    clearTimeout(queueFlushTimer);
    cancelFarewellEnd();
    connectionTimeoutTimer = null;
    statusTransitionTimer = null;
    serverEndTimer = null;
    queueFlushTimer = null;

    micMuted = false;
    speakerMuted = false;
    if (micBtn) micBtn.classList.remove("muted");
    if (speakerBtn) speakerBtn.classList.remove("muted");
    if (speakerGainNode) speakerGainNode.gain.value = 1;

    flushPlayback();
    stopMicrophone();

    if (ws) {
        var old = ws;
        ws = null;
        try {
            if (CFG.SEND_END_CALL === true && old.readyState === WebSocket.OPEN) {
                old.send(JSON.stringify({ type: "end_call" }));
            }
        } catch (e) { }
        try { old.close(); } catch (e) { }
    }

    setState("ended");
    setCallStatus(finalStatus || "ended");
    window.dispatchEvent(new CustomEvent("voice-agent:connection-state", {
        detail: { connected: false, reconnecting: false }
    }));

    if (typeof window.flushPendingPopups === "function") {
        try { window.flushPendingPopups(); } catch (e) { }
    }
}

function initializeAvatarEvents() {
    initializeAvatarElements();

    if (!body) {
        console.error("Dial50: document.body not available.");
        return;
    }

    if (endChatBtn) {
        endChatBtn.addEventListener("click", function () {

            endChat("ended");
        });
    }

    if (homeBtn) {
        homeBtn.addEventListener("click", function () {
            var state = body.getAttribute("data-state");
            if (callSessionActive || state === "connecting" || state === "connected") {
                if (window.UnifiedAIHost && typeof window.UnifiedAIHost.minimizeCall === "function") {
                    window.UnifiedAIHost.minimizeCall();
                } else {
                    console.warn("Unified AI in-page assistant bar is unavailable; the active call will continue.");
                }
                return;
            }
            setState("idle");
        });
    }

    if (micBtn) {
        micBtn.addEventListener("click", function () {

            micMuted = !micMuted;
            micBtn.classList.toggle("muted", micMuted);
            if (micNode) {
                micNode.port.postMessage({ muted: micMuted });
            }
        });
    }

    if (speakerBtn) {
        speakerBtn.addEventListener("click", function () {

            toggleSpeaker();
        });
    }

    if (assistantBackBtn) {
        assistantBackBtn.addEventListener("click", function () {

            var state = body.getAttribute("data-state");
            if (callSessionActive || state === "connecting" || state === "connected") {
                if (window.UnifiedAIHost && typeof window.UnifiedAIHost.minimizeCall === "function") {
                    window.UnifiedAIHost.minimizeCall();
                } else {
                    endChat("ended");
                    setState("idle");
                }
                return;
            }
            setState("idle");
        });
    }

    if (idleBtn) {
        idleBtn.addEventListener("click", function () {

            var state = body.getAttribute("data-state");

            if (state === "connecting" || state === "connected") {
                if (window.UnifiedAIHost && typeof window.UnifiedAIHost.showChat === "function") {
                    window.UnifiedAIHost.showChat();
                }
                return;
            }

            callSessionActive = false;
            if (window.UnifiedAIHost && typeof window.UnifiedAIHost.showChat === "function") {
                window.UnifiedAIHost.showChat();
            }
            setState("connecting");
            setCallStatus("dialing");
            connectToAvatarBackend();
        });
    }

    if (endedMicBtn) {
        endedMicBtn.addEventListener("click", function () {

            if (idleBtn) {
                idleBtn.click();
            }
        });
    }
}

if (isEmbeddedInUnifiedHost()) {
    console.warn("Voice client not started inside the Unified AI frame; the Home page owns the call.");
} else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
        initializeAvatarUI();
        initializeAvatarEvents();
    });
} else {
    initializeAvatarUI();
    initializeAvatarEvents();
}

window.setState = setState;
window.setCallStatus = setCallStatus;
window.connectToAvatarBackend = connectToAvatarBackend;
window.endChat = endChat;
window.getWidgetUserId = getWidgetUserId;

function queueVoiceAgentMessage(message) {
    if (!message || typeof message !== "object" || !callSessionActive) return false;
    if (message.type === "app_context") {
        pendingVoiceMessages = pendingVoiceMessages.filter(function (pending) {
            return pending.type !== "app_context";
        });
    }
    if (pendingVoiceMessages.length >= 100) {
        console.error("Voice message queue is full; refusing to discard a pending action result.");
        return false;
    }
    pendingVoiceMessages.push(message);
    return true;
}

window.sendVoiceAgentMessage = function (message) {
    if (message && message.type === "app_order_confirmed" && CFG.SEND_ORDER_CONFIRMED !== true) {
        return false;
    }
    if (!CFG.SEND_APP_MESSAGES && message
        && (message.type === "app_context" || message.type === "app_action_result")) {
        return false;
    }
    var socket = ws;
    if (!socket) {
        if (!callSessionActive) return false;
        return queueVoiceAgentMessage(message);
    }

    if (socket.readyState === WebSocket.CONNECTING) {
        return queueVoiceAgentMessage(message);
    }
    if (socket.readyState !== WebSocket.OPEN) {
        if (!callSessionActive) return false;
        return queueVoiceAgentMessage(message);
    }

    if (queueFlushTimer || pendingVoiceMessages.length) {
        var queued = queueVoiceAgentMessage(message);
        if (queued && !queueFlushTimer) {
            queueFlushTimer = setTimeout(function () { flushPendingVoiceMessages(socket); }, 50);
        }
        return queued;
    }

    if (sendTextSafely(socket, message)) return true;
    return queueVoiceAgentMessage(message);
};

window.Dial50VAD = {
    Detector: Dial50VoiceGate,
    instance: voiceGate,
    gate: voiceGate,
    processFrame: processLocalVADFrame,
    reset: function () { voiceGate.reset(); },
    getState: function () { return voiceGate.getState(); },
    status: function () { return voiceGate.currentStatus(); }
};