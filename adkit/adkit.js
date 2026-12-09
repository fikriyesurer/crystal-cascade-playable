/* AdKit - shared ad-network layer for the playables.
   Handles: MRAID 2.0 / 3.0 ready + viewability, pause/resume of game and audio,
   page visibility, CTA rules (store only after gameplay, never on the first tap),
   platform store link, safe zones for network overlays, WebGL fallback screen. */
var AdKit = (function () {
  'use strict';
  var NET = '__NETWORK__';            // replaced at build time: applovin | unity | ironsource | google | meta | moloco | mintegral | tiktok | web
  var MRAID_NET = NET === 'applovin' || NET === 'unity' || NET === 'ironsource';
  var cfg = {store: {android: '', ios: ''}, onStart: null, onPause: null, onResume: null};
  var started = false, viewable = false, paused = true, hidden = false, gameplay = 0, opened = 0;
  var log = [], events = [], ended = false, firstInput = false, t0 = Date.now();
  function track(name, data) {
    var e = {e: name, t: Date.now() - t0, net: NET}; if (data !== undefined) e.d = data;
    events.push(e);
    try { window.dispatchEvent(new CustomEvent('adkit', {detail: e})); } catch (x) {}
    try { if (window.parent && window.parent !== window) window.parent.postMessage({adkit: e}, '*'); } catch (x) {}
  }
  function L(m) { log.push(m); if (log.length > 60) log.shift(); }
  function M() { return (typeof window.mraid !== 'undefined' && window.mraid) ? window.mraid : null; }

  /* ---------- safe zones (CSS px) ---------- */
  // Unity draws its countdown / close / privacy UI in bands at the top and bottom (no published sizes),
  // landscape needs more room than portrait. AppLovin overlays a close button in a top corner.
  function insets() {
    var w = window.innerWidth || 1, h = window.innerHeight || 1, land = w > h;
    var t, b;
    if (NET === 'unity') { t = land ? 0.14 : 0.09; b = land ? 0.12 : 0.08; }
    else if (NET === 'applovin' || NET === 'ironsource') { t = land ? 0.10 : 0.06; b = land ? 0.04 : 0.03; }
    else if (NET === 'web') { t = 0.02; b = 0.02; }
    else { t = land ? 0.10 : 0.07; b = land ? 0.05 : 0.04; }   // google / meta / moloco / mintegral / tiktok: close + mute overlays
    return {top: Math.round(h * t), bottom: Math.round(h * b), left: land ? Math.round(w * 0.02) : 0, right: land ? Math.round(w * 0.02) : 0, landscape: land};
  }
  function applyCss() {
    var s = insets(), r = document.documentElement.style;
    r.setProperty('--safe-top', s.top + 'px'); r.setProperty('--safe-bottom', s.bottom + 'px');
    r.setProperty('--safe-left', s.left + 'px'); r.setProperty('--safe-right', s.right + 'px');
    document.documentElement.classList.toggle('ak-land', s.landscape);
  }

  /* ---------- audio ---------- */
  function audioCtx() { return window.AC || null; }
  function muteAudio() { var a = audioCtx(); try { if (a && a.state === 'running') a.suspend(); } catch (e) {} }
  function unmuteAudio() { var a = audioCtx(); try { if (a && a.state === 'suspended') a.resume(); } catch (e) {} }

  /* ---------- lifecycle ---------- */
  function update() {
    var shouldRun = viewable && !hidden;
    if (shouldRun && !started) { started = true; paused = false; L('start'); track('start'); if (cfg.onStart) cfg.onStart(); return; }
    if (!started) return;
    if (shouldRun && paused) { paused = false; L('resume'); track('resume'); unmuteAudio(); if (cfg.onResume) cfg.onResume(); }
    else if (!shouldRun && !paused) { paused = true; L('pause'); track('pause'); muteAudio(); if (cfg.onPause) cfg.onPause(); }
  }
  function onViewable(v) { viewable = !!v; L('viewable:' + viewable); update(); }
  function onExposure(pct) { if (typeof pct === 'number') onViewable(pct > 0); }
  function onReady() {
    var m = M(); L('ready');
    try { m.addEventListener('viewableChange', onViewable); } catch (e) {}
    try { m.addEventListener('exposureChange', onExposure); } catch (e) {}           // MRAID 3.0
    try { m.addEventListener('sizeChange', function () { applyCss(); window.dispatchEvent(new Event('resize')); }); } catch (e) {}
    var v = false; try { v = m.isViewable(); } catch (e) {}
    onViewable(v);
  }
  // DOM games show their end card by adding .show to #end; canvas games call AdKit.end() directly
  function watchEnd() {
    function hook() {
      var el = document.getElementById('end'); if (!el || !window.MutationObserver) return;
      new MutationObserver(function () { if (el.classList.contains('show')) end(); }).observe(el, {attributes: true, attributeFilter: ['class']});
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  }
  function boot() {
    track('load');
    applyCss();
    if (NET === 'mintegral') {
      // Mindworks host API: tell the host we are ready; the host may pause / resume us
      window.gameStart = function () { L('mtg-start'); };
      window.gameClose = function () { L('mtg-close'); hidden = true; update(); };
      try { if (typeof window.gameReady === 'function') window.gameReady(); } catch (e) {}
    }
    window.addEventListener('resize', applyCss);
    document.addEventListener('visibilitychange', function () { hidden = document.visibilityState === 'hidden'; L('hidden:' + hidden); update(); });
    hidden = document.visibilityState === 'hidden';
    watchEnd();
    var m = M();
    if (m && MRAID_NET) {
      var st = 'loading'; try { st = m.getState(); } catch (e) {}
      if (st === 'loading') m.addEventListener('ready', onReady); else onReady();
    } else {
      // plain browser preview: viewable as soon as the page is visible
      viewable = true; update();
    }
  }

  /* ---------- CTA ---------- */
  function storeUrl() {
    var ua = navigator.userAgent || navigator.vendor || '';
    return /android/i.test(ua) ? cfg.store.android : (cfg.store.ios || cfg.store.android);
  }
  function canOpenStore() { return gameplay > 0; }
  function openStore() {
    if (!canOpenStore()) { L('cta-blocked'); return false; }
    var url = storeUrl(), m = M(); opened++; L('open:' + url); track('cta_click', opened);
    try {
      // each network has its own install call; the store URL comes from the campaign on the non-MRAID networks
      if (NET === 'google') { if (typeof ExitApi !== 'undefined') { ExitApi.exit(); return true; } }
      else if (NET === 'meta' || NET === 'moloco') { if (typeof FbPlayableAd !== 'undefined') { FbPlayableAd.onCTAClick(); return true; } }
      else if (NET === 'mintegral') { if (typeof window.install === 'function') { window.install(); return true; } }
      else if (NET === 'tiktok') { if (typeof window.openAppStore === 'function') { window.openAppStore(); return true; } }
      else if (m && m.open) { mraid.open(url); return true; }
    } catch (e) { L('cta-err'); }
    if (NET === 'web') { try { window.open(url, '_blank'); } catch (e) {} }
    return true;
  }
  function end() {
    if (ended) return; ended = true; L('end'); track('end_card');
    if (NET === 'mintegral') { try { if (typeof window.gameEnd === 'function') window.gameEnd(); } catch (e) {} }
  }

  /* ---------- WebGL fallback ---------- */
  function webglOk() {
    try { var c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch (e) { return false; }
  }
  function showFallback(opt) {
    if (document.getElementById('ak-fb')) return;
    L('fallback');
    var d = document.createElement('div'); d.id = 'ak-fb';
    d.innerHTML = '<div class="ak-c">' + (opt.image ? '<img src="' + opt.image + '">' : '') + '<b>' + (opt.title || '') + '</b><i>' + (opt.text || '') + '</i><a>' + (opt.cta || 'PLAY NOW') + '</a></div>';
    document.body.appendChild(d);
    var a = d.querySelector('a');
    // the image is the "gameplay": a first tap reveals, the CTA tap after that opens the store
    d.addEventListener('pointerdown', function (e) {
      if (e.target === a && canOpenStore()) { openStore(); return; }
      gameplay++; d.classList.add('ak-on');
    });
  }

  return {
    NET: NET,
    init: function (o) { for (var k in o) cfg[k] = o[k]; boot(); },
    gameplay: function () { gameplay++; if (!firstInput) { firstInput = true; track('first_interaction'); } if (gameplay === 10 || gameplay === 25) track('engagement', gameplay); },
    end: end,
    track: track,
    events: function () { return events.slice(); },
    canOpenStore: canOpenStore,
    openStore: openStore,
    isPaused: function () { return paused; },
    insets: insets,
    webglOk: webglOk,
    showFallback: showFallback,
    _state: function () { return {started: started, viewable: viewable, paused: paused, hidden: hidden, gameplay: gameplay, opened: opened, ended: ended, log: log.slice(), events: events.slice()}; }
  };
})();
