/* analytics.js — mesure d'audience Izaaly : anonyme, sans cookie, sans adresse IP stockée.
   Envoie de petits événements à la fonction Supabase « mesure ». Rien n'est écrit sur l'appareil,
   à part un identifiant de visite aléatoire en sessionStorage (effacé à la fermeture de l'onglet).
   Ne compte pas : l'administratrice connectée, les appareils « ne pas compter », « Do Not Track ». */
(function () {
  'use strict';
  var ENDPOINT = 'https://srrpizqcwjdcgugsavpg.supabase.co/functions/v1/mesure';

  if (!/^https?:$/.test(location.protocol)) return;
  try {
    if (localStorage.getItem('izaaly:session') || localStorage.getItem('izaaly:notrack')) return;
  } catch (e) { }
  if (/[?&]admin(=|&|$)/.test(location.search)) return;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return;

  /* ---- identifiant de visite (par onglet, jamais conservé) ---- */
  var sid, fresh = false;
  try {
    sid = sessionStorage.getItem('izaaly:sid');
    if (!sid) {
      var a = new Uint8Array(10); crypto.getRandomValues(a);
      sid = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      sessionStorage.setItem('izaaly:sid', sid); fresh = true;
    }
  } catch (e) { return; }

  /* ---- appareil, système, navigateur (déduits ici : le User-Agent n'est jamais envoyé) ---- */
  var ua = navigator.userAgent || '';
  var device = /ipad|tablet|(android(?!.*mobile))/i.test(ua) ? 'tablette' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'ordinateur';
  var os = /iphone|ipad|ipod/i.test(ua) ? 'iOS' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows' :
    /mac os x|macintosh/i.test(ua) ? 'macOS' : /cros/i.test(ua) ? 'ChromeOS' : /linux/i.test(ua) ? 'Linux' : 'Autre';
  var browser = /instagram/i.test(ua) ? 'Instagram (appli)' : /fban|fbav|fb_iab/i.test(ua) ? 'Facebook (appli)' :
    /musical_ly|tiktok|bytedance/i.test(ua) ? 'TikTok (appli)' : /snapchat/i.test(ua) ? 'Snapchat (appli)' :
    /pinterest/i.test(ua) ? 'Pinterest (appli)' : /edg(e|a|ios)?\//i.test(ua) ? 'Edge' : /opr\/|opera/i.test(ua) ? 'Opera' :
    /samsungbrowser/i.test(ua) ? 'Samsung Internet' : /firefox|fxios/i.test(ua) ? 'Firefox' :
    /chrome|crios/i.test(ua) ? 'Chrome' : /safari/i.test(ua) ? 'Safari' : 'Autre';
  var lang = String(navigator.language || '').slice(0, 5);

  /* ---- chemin et provenance ---- */
  var path = location.pathname.replace(/\/index\.html$/, '/') || '/';
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  var own = host(location.href), refHost = host(document.referrer);
  if (refHost === own) refHost = '';
  var q = new URLSearchParams(location.search);
  function utm(k) { return (q.get(k) || '').slice(0, 80); }

  /* ---- envoi ---- */
  function send(type, extra) {
    var body = { sid: sid, type: type, path: path, device: device, os: os, browser: browser, lang: lang, screen: innerWidth };
    for (var k in extra) body[k] = extra[k];
    try {
      fetch(ENDPOINT, { method: 'POST', body: JSON.stringify(body), keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' } })
        .catch(function () { });
    } catch (e) { }
  }
  window.izTrack = function (type, meta) { send(String(type), { meta: meta || {} }); };

  send('pageview', { new_session: fresh, ref: refHost, utm_source: utm('utm_source'), utm_medium: utm('utm_medium'), utm_campaign: utm('utm_campaign') });

  /* ---- temps actif et profondeur de défilement (renvoyés à chaque départ de la page) ---- */
  var active = 0, since = document.visibilityState === 'visible' ? Date.now() : 0, maxScroll = 0;
  function scrollPct() {
    var d = document.documentElement, h = Math.max(1, d.scrollHeight - innerHeight);
    maxScroll = Math.max(maxScroll, Math.min(100, Math.round((window.pageYOffset || d.scrollTop) / h * 100)));
  }
  addEventListener('scroll', scrollPct, { passive: true });
  function leave() {
    if (since) { active += Date.now() - since; since = 0; }
    scrollPct();
    if (active > 800) send('leave', { duration_s: Math.min(1800, Math.round(active / 1000)), scroll: maxScroll });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') leave(); else if (!since) since = Date.now();
  });
  addEventListener('pagehide', leave);

  /* ---- sections vues (page d'accueil) ---- */
  if ('IntersectionObserver' in window) {
    var seen = {}, io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting && !seen[e.target.id]) { seen[e.target.id] = 1; send('section', { meta: { id: e.target.id } }); }
      });
    }, { threshold: 0.35 });
    document.querySelectorAll('section[id]').forEach(function (s) { io.observe(s); });
  }

  /* ---- clics sortants (réseaux sociaux, etc.) et formulaire de contact ---- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || !/^https?:/i.test(a.href)) return;
    var h = host(a.href);
    if (h && h !== own) send('click', { meta: { to: h.slice(0, 60) } });
  }, true);
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f && f.id === 'contactForm') send('form', { meta: { form: 'contact' } });
  }, true);
})();
