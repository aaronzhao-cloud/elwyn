/*!
 * AI Vista — Cookie consent & Google Consent Mode v2 (v54)
 * 百站中台统一同意组件：底条 + Cookie settings 弹窗，所有站点/工具页共用。
 *
 * 存储（业界通行做法）：首方 cookie `av_consent` + localStorage `av_consent_v1`
 *   格式：v1.a{0|1}.m{0|1}.{unix秒}   例：v1.a1.m0.1766500000
 *   - 首方 cookie：服务端能读（用来门控 aiweb_vid / visits），Safari ITP 不会清 HTTP/JS 首方 cookie 的持久值（JS 写的 7 天不交互会被清，所以同时写 localStorage 兜底）
 *   - localStorage：同源可读，cookie 被清时兜底
 *   - 有效期 180 天（CNIL 建议同意/拒绝记录 6 个月；Chrome cookie 上限 400 天；Chrome/Brave 都在 180 天内）
 * 加载策略：Basic 模式 —— analytics 同意之前不加载 gtag.js；同意后才动态注入并 gtag('consent','update')；撤回时发 denied 并置 ga-disable-*。
 * GPC：navigator.globalPrivacyControl === true 时 marketing 永远按拒绝处理。
 */
(function () {
  "use strict";

  var COOKIE_NAME = "av_consent";
  var LS_KEY = "av_consent_v1";
  var MAX_AGE_S = 180 * 24 * 60 * 60;
  var POLICY_URL = "/cookies";
  var doc = document;
  var win = window;

  if (win.AvConsent && win.AvConsent.__v === 1) return;

  function gpcOn() {
    try { return navigator.globalPrivacyControl === true; } catch (e) { return false; }
  }
  function nowSec() { return Math.floor(Date.now() / 1000); }
  function fresh(ts) { return ts > 0 && (nowSec() - ts) <= MAX_AGE_S && (ts - nowSec()) <= 300; }

  function readCookie() {
    var m;
    try { m = doc.cookie.match(/(?:^|;\s*)av_consent=([^;]+)/); } catch (e) { m = null; }
    if (!m) return null;
    var p;
    try { p = decodeURIComponent(m[1]).split("."); } catch (e) { return null; }
    if (p.length < 4 || p[0] !== "v1") return null;
    var ts = parseInt(p[3], 10) || 0;
    if (!fresh(ts)) return null;
    return { v: 1, necessary: true, analytics: p[1] === "a1", marketing: p[2] === "m1", ts: ts };
  }

  function readLS() {
    try {
      var raw = win.localStorage.getItem(LS_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || o.v !== 1) return null;
      var ts = Number(o.ts) || 0;
      if (!fresh(ts)) return null;
      return { v: 1, necessary: true, analytics: !!o.analytics, marketing: !!o.marketing, ts: ts };
    } catch (e) { return null; }
  }

  function readState() {
    var s = readCookie() || readLS();
    if (s && gpcOn()) s.marketing = false;
    return s;
  }

  function writeAll(s) {
    var val = "v1." + (s.analytics ? "a1" : "a0") + "." + (s.marketing ? "m1" : "m0") + "." + s.ts;
    var c = COOKIE_NAME + "=" + val + "; Max-Age=" + MAX_AGE_S + "; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    try { doc.cookie = c; } catch (e) {}
    try { win.localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function clearAll() {
    try { doc.cookie = COOKIE_NAME + "=; Max-Age=0; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); } catch (e) {}
    try { win.localStorage.removeItem(LS_KEY); } catch (e) {}
  }

  /* ── Google Consent Mode v2 + GA4 / AdSense 按需加载（Basic mode） ── */
  var gtagLoaded = false;
  var gaConfigured = false;
  var adsenseLoaded = false;

  function ensureGtag() {
    win.dataLayer = win.dataLayer || [];
    if (typeof win.gtag !== "function") {
      win.gtag = function () { win.dataLayer.push(arguments); };
    }
    return win.gtag;
  }
  function signals(analytics, marketing) {
    return {
      analytics_storage: analytics ? "granted" : "denied",
      ad_storage: marketing ? "granted" : "denied",
      ad_user_data: marketing ? "granted" : "denied",
      ad_personalization: marketing ? "granted" : "denied"
    };
  }
  function clearGaCookies(gaId) {
    var names = ["_ga", "_gid"];
    if (gaId) names.push("_ga_" + gaId.replace(/^G-/, ""));
    var host = location.hostname;
    var attrs = ["Path=/; SameSite=Lax", "Path=/; Domain=" + host + "; SameSite=Lax", "Path=/; Domain=." + host + "; SameSite=Lax"];
    for (var i = 0; i < names.length; i++) {
      for (var j = 0; j < attrs.length; j++) {
        try { doc.cookie = names[i] + "=; Max-Age=0; " + attrs[j]; } catch (e) {}
      }
    }
  }
  function disableKey(id, off) {
    if (!id) return;
    try {
      if (off) win["ga-disable-" + id] = true;
      else delete win["ga-disable-" + id];
    } catch (e) { win["ga-disable-" + id] = !!off; }
  }
  function loadGtagScript() {
    if (gtagLoaded) return;
    gtagLoaded = true;
    var s = doc.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(typeof win.__AV_GA4__ === "string" && win.__AV_GA4__ ? win.__AV_GA4__ : "G-" + "0000000000");
    (doc.head || doc.documentElement).appendChild(s);
  }
  function configureGa(gaId, gtag) {
    if (!gaId || gaConfigured) return;
    gaConfigured = true;
    gtag("js", new Date());
    var group = typeof win.__AV_GA_GROUP__ === "string" ? win.__AV_GA_GROUP__ : "";
    if (group) gtag("config", gaId, { content_group: group });
    else gtag("config", gaId);
  }
  // AdSense（营销类）：只有 marketing 同意才加载脚本；页面上已有的 ins.adsbygoogle 在脚本加载后手动 push
  function loadAdsense() {
    var client = typeof win.__AV_ADS_CLIENT__ === "string" ? win.__AV_ADS_CLIENT__ : "";
    if (!client || adsenseLoaded) return;
    adsenseLoaded = true;
    // 页面自己的广告位脚本（如 devtools 的 AdSlot）若已把 ins 推进队列，脚本加载后会自动处理，这里不重复 push
    var preQueued = false;
    try { preQueued = !!(win.adsbygoogle && win.adsbygoogle.length); } catch (e) {}
    var s = doc.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(client);
    (doc.head || doc.documentElement).appendChild(s);
    if (preQueued) return;
    try {
      var slots = doc.querySelectorAll("ins.adsbygoogle");
      for (var i = 0; i < slots.length; i++) {
        if (slots[i].getAttribute("data-avcc-pushed") === "1") continue;
        slots[i].setAttribute("data-avcc-pushed", "1");
        (win.adsbygoogle = win.adsbygoogle || []).push({});
      }
    } catch (e) {}
  }

  function applyConsent(state) {
    var gaId = typeof win.__AV_GA4__ === "string" ? win.__AV_GA4__ : "";
    var adsClient = typeof win.__AV_ADS_CLIENT__ === "string" ? win.__AV_ADS_CLIENT__ : "";
    var analytics = !!(state && state.analytics);
    var marketing = !!(state && state.marketing && !gpcOn());
    var gtag = ensureGtag();
    // 每次都把 4 个信号全量发一遍（只发部分 key 会保留旧值）
    if (state) gtag("consent", "update", signals(analytics, marketing));
    var wantGa = !!(gaId && analytics);
    var wantAds = !!(adsClient && marketing);
    if (wantGa) {
      disableKey(gaId, false);
      if (!gtagLoaded) loadGtagScript();
      configureGa(gaId, gtag);
    } else if (gtagLoaded) {
      disableKey(gaId, true);
      clearGaCookies(gaId);
    }
    // AdSense 属于营销类：只有 marketing 同意才加载 adsbygoogle.js（不同意就完全不加载）
    if (wantAds) loadAdsense();
  }

  /* ── UI ── */
  var CSS = [
    ".avcc-banner{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483000;width:min(780px,calc(100vw - 32px));background:#fff;color:#111;border:1px solid #e7e7ea;border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.06);font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.5;box-sizing:border-box;padding:16px 18px;animation:avcc-in .28s ease both}",
    "@keyframes avcc-in{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}",
    ".avcc-banner *{box-sizing:border-box}",
    ".avcc-in{display:flex;align-items:center;justify-content:space-between;gap:16px}",
    ".avcc-text{margin:0;color:#3f3f46;font-size:14px;line-height:1.5;flex:1 1 auto;min-width:0}",
    ".avcc-text a{color:#111;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}",
    ".avcc-actions{display:flex;align-items:center;gap:8px;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end}",
    ".avcc-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 16px;border-radius:999px;border:1px solid #d4d4d8;background:#fff;color:#111;font:600 13.5px/1 Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,transform .1s}",
    ".avcc-btn:hover{background:#f4f4f5;border-color:#a1a1aa}",
    ".avcc-btn:active{transform:scale(.98)}",
    ".avcc-btn:focus-visible,.avcc-link:focus-visible,.avcc-x:focus-visible,.avcc-cookiebtn:focus-visible{outline:2px solid #111;outline-offset:2px}",
    ".avcc-btn-primary{background:#111;border-color:#111;color:#fff}",
    ".avcc-btn-primary:hover{background:#27272a;border-color:#27272a}",
    ".avcc-link{appearance:none;background:none;border:0;padding:6px 4px;color:#111;font:500 13.5px/1 Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer;white-space:nowrap}",
    ".avcc-link:hover{color:#000}",
    ".avcc-overlay{position:fixed;inset:0;z-index:2147483001;background:rgba(17,17,17,.45);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
    ".avcc-overlay[hidden]{display:none}",
    ".avcc-modal{width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#111;border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.25);padding:24px;box-sizing:border-box;font-size:14px;line-height:1.55}",
    ".avcc-modal *{box-sizing:border-box}",
    ".avcc-head{display:flex;align-items:center;justify-content:space-between;margin:0 0 6px}",
    ".avcc-head h2{margin:0;font-size:20px;font-weight:700;letter-spacing:-.02em;color:#111}",
    ".avcc-x{appearance:none;background:#f4f4f5;border:0;width:32px;height:32px;border-radius:999px;font-size:18px;line-height:1;color:#3f3f46;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}",
    ".avcc-x:hover{background:#e4e4e7}",
    ".avcc-sub{margin:0 0 16px;color:#52525b;font-size:13.5px}",
    ".avcc-row{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:14px 0;border-top:1px solid #f0f0f2}",
    ".avcc-name{font-weight:600;font-size:14px;margin:0 0 2px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
    ".avcc-row p{margin:0;color:#52525b;font-size:13px;line-height:1.5}",
    ".avcc-row p.avcc-note{margin-top:4px;color:#71717a;font-size:12px}",
    ".avcc-badge{font-size:11px;font-weight:600;color:#3f6212;background:#ecfccb;border-radius:999px;padding:2px 8px}",
    ".avcc-switch{position:relative;display:inline-block;width:44px;height:26px;flex:0 0 auto;margin-top:2px}",
    ".avcc-switch input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}",
    ".avcc-switch span{position:absolute;inset:0;background:#d4d4d8;border-radius:999px;transition:background .15s;pointer-events:none}",
    ".avcc-switch span::after{content:'';position:absolute;top:3px;left:3px;width:20px;height:20px;background:#fff;border-radius:999px;box-shadow:0 1px 3px rgba(0,0,0,.2);transition:transform .15s}",
    ".avcc-switch input:checked+span{background:#111}",
    ".avcc-switch input:checked+span::after{transform:translateX(18px)}",
    ".avcc-switch input:focus-visible+span{outline:2px solid #111;outline-offset:2px}",
    ".avcc-switch input:disabled+span{opacity:.45}",
    ".avcc-switch input:disabled{cursor:not-allowed}",
    ".avcc-foot{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:18px;padding-top:16px;border-top:1px solid #f0f0f2}",
    ".avcc-cookiebtn{appearance:none;background:none;border:0;padding:0;margin:0;font:inherit;color:inherit;text-decoration:underline;text-underline-offset:2px;cursor:pointer;display:inline}",
    "@media (max-width:640px){.avcc-banner{bottom:10px;width:calc(100vw - 16px);padding:14px;border-radius:14px}.avcc-in{flex-direction:column;align-items:stretch;gap:12px}.avcc-actions{justify-content:flex-start}.avcc-actions .avcc-btn{flex:1 1 auto;height:42px}.avcc-actions .avcc-link{flex:1 1 100%;text-align:center;padding:4px 0}.avcc-modal{padding:20px 18px;border-radius:16px}.avcc-foot .avcc-btn{flex:1 1 auto}}",
    "@media (prefers-reduced-motion:reduce){.avcc-banner{animation:none}.avcc-btn,.avcc-switch span,.avcc-switch span::after{transition:none}}"
  ].join("");

  var banner, overlay;

  function injectCss() {
    if (doc.getElementById("avcc-style")) return;
    var st = doc.createElement("style");
    st.id = "avcc-style";
    st.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function html() {
    return '' +
      '<div class="avcc-in">' +
        '<p class="avcc-text">We use cookies to keep this site working and, with your consent, to understand how it\'s used. <a href="' + POLICY_URL + '">Cookie Policy</a></p>' +
        '<div class="avcc-actions">' +
          '<button type="button" class="avcc-link" data-avcc="open">Cookie settings</button>' +
          '<button type="button" class="avcc-btn" data-avcc="reject">Reject non-essential</button>' +
          '<button type="button" class="avcc-btn avcc-btn-primary" data-avcc="accept">Accept all</button>' +
        '</div>' +
      '</div>';
  }

  function modalHtml() {
    return '' +
      '<div class="avcc-modal" role="dialog" aria-modal="true" aria-labelledby="avcc-title">' +
        '<div class="avcc-head"><h2 id="avcc-title">Cookie settings</h2><button type="button" class="avcc-x" data-avcc="close" aria-label="Close">&times;</button></div>' +
        '<p class="avcc-sub">Choose which cookies we may use. You can change your choice at any time from the footer link &ldquo;Cookie settings&rdquo;.</p>' +
        '<div class="avcc-row"><div><div class="avcc-name">Strictly necessary <span class="avcc-badge">Always on</span></div><p>Sign-in, security, payments and remembering your cookie choice. These are needed for the site to work.</p></div></div>' +
        '<div class="avcc-row"><div><div class="avcc-name">Analytics</div><p>Google Analytics and first-party visit counts help us see which pages and tools are useful. Nothing is loaded until you allow it.</p></div>' +
          '<label class="avcc-switch"><input type="checkbox" data-avcc="analytics" aria-label="Analytics cookies"><span></span></label></div>' +
        '<div class="avcc-row"><div><div class="avcc-name">Marketing</div><p data-avcc="mktdesc">Lets us measure advertising and show relevant content if we run campaigns. No advertising cookies are set on this site today.</p><p class="avcc-note" data-avcc="gpcnote" hidden>Global Privacy Control is on in your browser, so marketing cookies stay off.</p></div>' +
          '<label class="avcc-switch"><input type="checkbox" data-avcc="marketing" aria-label="Marketing cookies"><span></span></label></div>' +
        '<div class="avcc-foot">' +
          '<button type="button" class="avcc-btn" data-avcc="reject">Reject non-essential</button>' +
          '<button type="button" class="avcc-btn" data-avcc="accept">Accept all</button>' +
          '<button type="button" class="avcc-btn avcc-btn-primary" data-avcc="save">Save choices</button>' +
        '</div>' +
      '</div>';
  }

  function build() {
    if (banner) return;
    injectCss();
    banner = doc.createElement("div");
    banner.className = "avcc-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Cookie consent");
    banner.hidden = true;
    banner.innerHTML = html();
    doc.body.appendChild(banner);

    overlay = doc.createElement("div");
    overlay.className = "avcc-overlay";
    overlay.hidden = true;
    overlay.innerHTML = modalHtml();
    // 接了广告（window.__AV_ADS_CLIENT__）的站，营销说明按事实写：同意后才加载 Google AdSense
    if (typeof win.__AV_ADS_CLIENT__ === "string" && win.__AV_ADS_CLIENT__) {
      var mkt = overlay.querySelector('[data-avcc="mktdesc"]');
      if (mkt) mkt.textContent = "Loads Google AdSense to show and measure ads. No ad scripts or ad cookies are loaded until you allow it.";
    }
    doc.body.appendChild(overlay);

    banner.addEventListener("click", onAction);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) { closeSettings(); return; }
      onAction(e);
    });
    doc.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && overlay && !overlay.hidden) closeSettings();
    });
  }

  // 页脚 "Cookie settings" 入口：<a href="/cookies" data-cookie-settings> 或任意 [data-cookie-settings]（老访客没弹底条时也要能打开弹窗）
  function bindFooterEntry() {
    if (bindFooterEntry.bound) return;
    bindFooterEntry.bound = true;
    doc.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-cookie-settings], [data-avcc-open]") : null;
      if (!t) return;
      e.preventDefault();
      openSettings();
    });
  }

  function syncToggles(s) {
    if (!overlay) return;
    var a = overlay.querySelector('input[data-avcc="analytics"]');
    var m = overlay.querySelector('input[data-avcc="marketing"]');
    var note = overlay.querySelector('[data-avcc="gpcnote"]');
    if (a) a.checked = !!(s && s.analytics);
    if (m) { m.checked = !!(s && s.marketing) && !gpcOn(); m.disabled = gpcOn(); }
    if (note) note.hidden = !gpcOn();
  }

  function record(analytics, marketing) {
    var gpc = gpcOn();
    var s = { v: 1, necessary: true, analytics: !!analytics, marketing: !!marketing && !gpc, ts: nowSec() };
    writeAll(s);
    applyConsent(s);
    if (banner) banner.hidden = true;
    if (overlay) overlay.hidden = true;
    try {
      doc.dispatchEvent(new CustomEvent("av:consent", { detail: { analytics: s.analytics, marketing: s.marketing, ts: s.ts } }));
    } catch (e) {}
    return s;
  }

  function openSettings() {
    build();
    syncToggles(readState());
    overlay.hidden = false;
  }
  function closeSettings() {
    if (overlay) overlay.hidden = true;
  }

  function onAction(e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-avcc]") : null;
    if (!el) return;
    var a = el.getAttribute("data-avcc");
    if (a === "accept") { record(true, !gpcOn()); }
    else if (a === "reject") { record(false, false); }
    else if (a === "open") { openSettings(); }
    else if (a === "close") { closeSettings(); }
    else if (a === "save") {
      var an = overlay.querySelector('input[data-avcc="analytics"]');
      var mk = overlay.querySelector('input[data-avcc="marketing"]');
      record(!!(an && an.checked), !!(mk && mk.checked));
    }
  }

  function reattach() {
    // Astro View Transitions 会替换 body：把同意条/弹窗重新挂回去（显示状态不变）
    try {
      if (banner && banner.parentNode !== doc.body) doc.body.appendChild(banner);
      if (overlay && overlay.parentNode !== doc.body) doc.body.appendChild(overlay);
    } catch (e) {}
  }

  function init() {
    var s = readState();
    doc.addEventListener("astro:page-load", reattach);
    // 老访客每次加载都重发 consent update（Consent Mode 自己不存状态）
    applyConsent(s);
    bindFooterEntry();
    if (!s) {
      build();
      banner.hidden = false;
    }
  }

  win.AvConsent = {
    __v: 1,
    get: readState,
    has: function (cat) {
      if (cat === "necessary") return true;
      var s = readState();
      return !!(s && s[cat]);
    },
    open: openSettings,
    close: closeSettings,
    reset: function () { clearAll(); if (banner) banner.hidden = false; }
  };

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();
})();