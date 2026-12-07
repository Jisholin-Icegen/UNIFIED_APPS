(function () {
    'use strict';

    var callStatusEl = null;
    var barStatusEl = null;
    var callLayerEl = null;

    function callIsLive() {
        var state = document.body && document.body.getAttribute('data-state');
        return state === 'connecting' || state === 'connected';
    }

    function currentLabel() {
        return callStatusEl ? String(callStatusEl.textContent || '').trim() : '';
    }

    function sync() {
        if (!barStatusEl || !callIsLive()) return;

        var label = currentLabel();
        if (!label) return;

        if (barStatusEl.textContent !== label) {
            barStatusEl.textContent = label;
        }

        var bar = document.getElementById('unifiedAiFloatingBar');
        if (bar && callLayerEl) {
            bar.setAttribute('data-call-status', callLayerEl.getAttribute('data-status') || '');
        }
    }

    function init() {
        callStatusEl = document.getElementById('callStatus');
        barStatusEl = document.getElementById('unifiedAiBarStatus');
        callLayerEl = document.getElementById('callLayer');

        if (!callStatusEl || !barStatusEl || !window.MutationObserver) return;

        var textOptions = { childList: true, characterData: true, subtree: true };

        new MutationObserver(sync).observe(callStatusEl, textOptions);
        new MutationObserver(sync).observe(barStatusEl, textOptions);
        new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-state'] });

        if (callLayerEl) {
            new MutationObserver(sync).observe(callLayerEl, { attributes: true, attributeFilter: ['data-status'] });
        }

        sync();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
