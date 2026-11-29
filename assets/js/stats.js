/* stats.js — tableau de bord des statistiques (espace admin uniquement).
   Chargé à la demande par admin.js : IzaalyStats.open({ call, el }).
   Les données viennent de la fonction SQL « stats_dashboard » (voir analytics.sql). */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const nf = new Intl.NumberFormat('fr-FR');
  const parisFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  let regionNames = null;
  try { regionNames = new Intl.DisplayNames(['fr'], { type: 'region' }); } catch (e) { }

  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    if (props) for (const k in props) {
      if (k === 'on') for (const ev in props.on) e.addEventListener(ev, props.on[ev]);
      else if (k === 'attrs') for (const a in props.attrs) e.setAttribute(a, props.attrs[a]);
      else e[k] = props[k];
    }
    kids.forEach(x => { if (x != null && x !== false) e.append(x); });
    return e;
  };
  const svg = (tag, attrs, ...kids) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    kids.forEach(x => x && e.append(x));
    return e;
  };

  /* ---------- dates ---------- */
  const today = () => parisFmt.format(new Date());
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const diffDays = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
  const fr = iso => { const [y, m, d] = iso.split('-'); return d + '/' + m + '/' + y; };
  const RANGES = [
    ['today', 'Aujourd\u2019hui'], ['yesterday', 'Hier'], ['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['365', '12 mois'], ['all', 'Tout']
  ];
  function rangeOf(key, custom) {
    const t = today();
    if (key === 'today') return { from: t, to: t };
    if (key === 'yesterday') return { from: addDays(t, -1), to: addDays(t, -1) };
    if (key === 'all') return { from: '2024-01-01', to: t };
    if (key === 'custom' && custom) return custom;
    return { from: addDays(t, -(Number(key) - 1)), to: t };
  }
  const prevOf = r => { const n = diffDays(r.from, r.to) + 1; return { from: addDays(r.from, -n), to: addDays(r.from, -1) }; };

  /* ---------- formats ---------- */
  const num = v => nf.format(Number(v) || 0);
  const eur = c => (Number(c || 0) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const pct = (a, b) => b ? (Math.round(a / b * 1000) / 10).toLocaleString('fr-FR') + ' %' : '\u2013';
  const dur = s => { s = Math.round(s || 0); if (!s) return '\u2013'; const m = Math.floor(s / 60); return m ? m + ' min ' + String(s % 60).padStart(2, '0') + ' s' : s + ' s'; };
  const flag = c => c && /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0))) + ' ' : '';
  const country = c => c ? flag(c) + (regionNames ? (regionNames.of(c) || c) : c) : 'Inconnu';
  const sum = (rows, k) => (rows || []).reduce((t, r) => t + (Number(r[k]) || 0), 0);

  /* ---------- libellés ---------- */
  const PAGES = { '/': 'Accueil', '/commande.html': 'Commande', '/compte.html': 'Mon compte', '/cgv.html': 'CGV', '/mentions-legales.html': 'Mentions légales', '/confidentialite.html': 'Confidentialité' };
  const pageName = p => PAGES[p] || p || '\u2013';
  const SECTIONS = { hero: 'Haut de page', inedits: 'Pièces inédites', offres: 'Offres', box: 'Les box', histoire: 'Notre histoire', avis: 'Avis', contact: 'Contact' };
  const FORMS = { contact: 'Formulaire de contact', sur_mesure: 'Demande sur mesure', carte_blanche: 'Carte blanche' };
  const TYPES = { pageview: 'Page vue', leave: 'Départ de la page', section: 'Section vue', add_cart: 'Ajout au panier', begin_checkout: 'Paiement lancé', form: 'Formulaire envoyé', click: 'Clic sortant' };
  const SRC = [
    [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(facebook|fb)\.com$|^lm\.facebook\.com$/, 'Facebook'], [/tiktok\.com$/, 'TikTok'],
    [/(^|\.)pinterest\./, 'Pinterest'], [/^t\.co$|twitter\.com$|^x\.com$/, 'X (Twitter)'], [/youtube\.com$|^youtu\.be$/, 'YouTube'],
    [/linkedin\.com$|^lnkd\.in$/, 'LinkedIn'], [/snapchat\.com$/, 'Snapchat'], [/(^|\.)google\./, 'Google'], [/bing\.com$/, 'Bing'],
    [/duckduckgo\.com$/, 'DuckDuckGo'], [/ecosia\.org$/, 'Ecosia'], [/qwant\.com$/, 'Qwant'], [/(^|\.)yahoo\./, 'Yahoo'],
    [/whatsapp\.com$|^wa\.me$/, 'WhatsApp'], [/mail\.|outlook\.|gmail\.|laposte\./, 'E-mail']
  ];
  function hostName(host) { for (const [re, n] of SRC) if (re.test(host)) return n; return host; }
  function sourceName(r) {
    if (r.utm_source) { const u = r.utm_source.toLowerCase(); return hostName(u.includes('.') ? u : u + '.com') === u + '.com' ? u.charAt(0).toUpperCase() + u.slice(1) : hostName(u + '.com'); }
    return r.ref ? hostName(r.ref) : 'Accès direct';
  }
  const boxName = (f, mois) => {
    const D = (window.IzaalyContent && window.IzaalyContent.data) || {};
    const n = D['box' + f + '.nom'] || ({ 1: 'La Découverte', 2: 'L\u2019Essentiel', 3: 'L\u2019Exception' })[f] || 'formule ' + f;
    return 'Box ' + n + (mois && Number(f) !== 1 ? ' \u2013 ' + mois + ' mois' : '');
  };
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

  /* ---------- styles ---------- */
  const CSS = '#st-root{position:fixed;inset:0;z-index:10001;background:#f6f4ef;color:#000;overflow:auto;font:400 1rem Jost,system-ui,sans-serif}' +
    '#st-root *{box-sizing:border-box}' +
    '#st-root header{position:sticky;top:0;z-index:5;background:#000;color:#fff;padding:.9rem 1.2rem;display:flex;gap:.8rem;align-items:center;flex-wrap:wrap}' +
    '#st-root header h2{font-size:1.05rem;letter-spacing:.2em;text-transform:uppercase;font-weight:400;margin-right:auto}' +
    '#st-root header button{font:500 .78rem Jost,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:.55rem .8rem;border:1px solid #fff;background:none;color:#fff;cursor:pointer}' +
    '#st-root header button.on{background:#fff;color:#000}' +
    '#st-root .wrap{max-width:1180px;margin:0 auto;padding:1.2rem}' +
    '#st-root .bar{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin:.2rem 0 1rem}' +
    '#st-root .bar input[type=date]{font:inherit;padding:.4rem;border:1px solid #000;background:#fff}' +
    '#st-root .bar button,#st-root .btn{font:500 .78rem Jost,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:.6rem .9rem;border:1px solid #000;background:#fff;color:#000;cursor:pointer}' +
    '#st-root .bar button.on{background:#000;color:#fff}' +
    '#st-root .grid{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin:1rem 0}' +
    '#st-root .kpis{display:grid;gap:.8rem;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))}' +
    '#st-root .card{background:#fff;border:1px solid #e3dfd4;padding:1rem 1.1rem}' +
    '#st-root .card h3{font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;font-weight:500;color:#555;margin-bottom:.7rem}' +
    '#st-root .kpi .v{font-size:clamp(1.4rem,2.1vw,1.8rem);font-weight:300;line-height:1.15;white-space:nowrap}' +
    '#st-root .kpi .l{font-size:.75rem;letter-spacing:.1em;text-transform:uppercase;color:#555;margin-bottom:.3rem}' +
    '#st-root .kpi .d{font-size:.8rem;margin-top:.3rem;color:#777;min-height:1.1em}' +
    '#st-root .up{color:#1a7f37}#st-root .down{color:#b00020}' +
    '#st-root .live{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap}' +
    '#st-root .dot{width:.7rem;height:.7rem;border-radius:50%;background:#1a7f37;animation:st-p 1.6s infinite}' +
    '@keyframes st-p{50%{opacity:.25}}' +
    '#st-root .row{display:grid;grid-template-columns:minmax(90px,38%) 1fr auto;gap:.6rem;align-items:center;margin:.35rem 0;font-size:.92rem}' +
    '#st-root .row .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#st-root .track{height:.55rem;background:#eee}#st-root .fill{height:100%;background:#b8893b}' +
    '#st-root .row .n{font-variant-numeric:tabular-nums;color:#333;white-space:nowrap}' +
    '#st-root table{width:100%;border-collapse:collapse;font-size:.88rem}' +
    '#st-root th{font-weight:500;text-align:left;font-size:.72rem;letter-spacing:.1em;text-transform:uppercase;color:#555;padding:.4rem .5rem;border-bottom:1px solid #000}' +
    '#st-root td{padding:.4rem .5rem;border-bottom:1px solid #eee;vertical-align:top}' +
    '#st-root td.r,#st-root th.r{text-align:right;font-variant-numeric:tabular-nums}' +
    '#st-root .scroll{overflow-x:auto}' +
    '#st-root .heat{display:grid;grid-template-columns:3.6rem repeat(24,1fr);gap:2px;font-size:.68rem}' +
    '#st-root .heat .c{aspect-ratio:1;min-height:14px}#st-root .heat .lb{display:flex;align-items:center;color:#555}#st-root .heat .hh{text-align:center;color:#555}' +
    '#st-root .funnel .st{margin:.5rem 0}#st-root .funnel .bx{background:#000;color:#fff;padding:.5rem .7rem;display:flex;justify-content:space-between;gap:1rem;min-width:15rem;max-width:100%;white-space:nowrap;font-size:.9rem}' +
    '#st-root .funnel .sub{font-size:.75rem;color:#777;margin-top:.15rem}' +
    '#st-root .muted{color:#777;font-size:.85rem}#st-root .err{color:#b00020}' +
    '#st-root .legend{display:flex;gap:1rem;font-size:.8rem;color:#555;margin-bottom:.4rem;flex-wrap:wrap}' +
    '#st-root .legend i{display:inline-block;width:.8rem;height:.8rem;margin-right:.35rem;vertical-align:-.1rem}' +
    '#st-root input[type=search]{font:inherit;padding:.5rem;border:1px solid #000;width:100%;max-width:340px;margin-bottom:.6rem}' +
    '#st-root .full{grid-column:1/-1}' +
    '@media(max-width:600px){#st-root .wrap{padding:.8rem}#st-root .kpi .v{font-size:1.5rem}#st-root .row{grid-template-columns:minmax(80px,40%) 1fr auto}}';

  /* ---------- briques d'affichage ---------- */
  const card = (title, ...kids) => h('section', { className: 'card' }, title ? h('h3', { textContent: title }) : null, ...kids);
  function bars(rows, label, valueKey, total, fmt) {
    if (!rows || !rows.length) return h('p', { className: 'muted', textContent: 'Pas encore de donnée.' });
    const max = Math.max(...rows.map(r => Number(r[valueKey]) || 0), 1);
    const box = h('div');
    rows.forEach(r => {
      const v = Number(r[valueKey]) || 0;
      box.append(h('div', { className: 'row' },
        h('span', { className: 't', textContent: label(r), title: label(r) }),
        h('div', { className: 'track' }, h('div', { className: 'fill', style: 'width:' + Math.max(2, v / max * 100) + '%' })),
        h('span', { className: 'n', textContent: (fmt ? fmt(v) : num(v)) + (total ? ' \u00b7 ' + pct(v, total) : '') })));
    });
    return box;
  }
  function table(cols, rows, empty) {
    if (!rows.length) return h('p', { className: 'muted', textContent: empty || 'Pas encore de donnée.' });
    return h('div', { className: 'scroll' }, h('table', null,
      h('thead', null, h('tr', null, ...cols.map(c => h('th', { className: c.r ? 'r' : '', textContent: c.h })))),
      h('tbody', null, ...rows.map(r => h('tr', null, ...cols.map((c, i) => h('td', { className: c.r ? 'r' : '', textContent: r[i] })))))));
  }
  function kpi(label, value, cur, prev, invert, hint) {
    let d = null;
    if (prev != null && Number(prev) > 0) {
      const ch = (cur - prev) / prev, r = Math.round(ch * 100), good = invert ? ch < 0 : ch > 0;
      d = h('span', { className: r === 0 ? '' : good ? 'up' : 'down', textContent: (r > 0 ? '\u25b2 +' : r < 0 ? '\u25bc ' : '= ') + r + ' %' });
    } else if (prev != null) d = h('span', { textContent: prev === 0 && cur > 0 ? 'nouveau' : '' });
    return h('div', { className: 'card kpi', title: hint || '' }, h('div', { className: 'l', textContent: label }), h('div', { className: 'v', textContent: value }), h('div', { className: 'd' }, d));
  }

  /* ---------- courbe des visites ---------- */
  function seriesOf(data, from, to, ordersDaily) {
    const m = {}, o = {};
    (data.daily || []).forEach(x => { m[x.d] = x; });
    (ordersDaily || []).forEach(x => { o[x.d] = x; });
    const days = diffDays(from, to) + 1, mode = days > 400 ? 'month' : days > 120 ? 'week' : 'day', out = [];
    const key = iso => {
      if (mode === 'day') return iso;
      if (mode === 'month') return iso.slice(0, 7) + '-01';
      const d = new Date(iso + 'T00:00:00Z'), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10);
    };
    const idx = {};
    for (let i = 0; i < days; i++) {
      const iso = addDays(from, i), k = key(iso);
      if (!(k in idx)) { idx[k] = out.length; out.push({ k, visits: 0, pv: 0, orders: 0 }); }
      const e = out[idx[k]], x = m[iso], y = o[iso];
      if (x) { e.visits += Number(x.visits); e.pv += Number(x.pageviews); }
      if (y) e.orders += Number(y.orders);
    }
    return { pts: out, mode };
  }
  function chart(data, r) {
    const { pts, mode } = seriesOf(data, r.from, r.to, data.daily_orders);
    const W = 820, H = 250, L = 40, B = 26, T = 10, R = 8, iw = W - L - R, ih = H - T - B;
    const max = Math.max(...pts.map(p => Math.max(p.visits, p.pv)), 1);
    const step = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / step) * step || 1;
    const x = i => L + (pts.length === 1 ? iw / 2 : (i + .5) * iw / pts.length), y = v => T + ih - v / top * ih;
    const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': 'Visites par jour' });
    for (let g = 0; g <= 4; g++) {
      const v = top * g / 4, yy = y(v);
      s.append(svg('line', { x1: L, x2: W - R, y1: yy, y2: yy, stroke: '#e6e2d6' }));
      s.append(Object.assign(svg('text', { x: L - 6, y: yy + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#777' }), { textContent: num(Math.round(v)) }));
    }
    const bw = Math.max(2, Math.min(34, iw / pts.length * .7));
    pts.forEach((p, i) => { s.append(svg('rect', { x: x(i) - bw / 2, y: y(p.visits), width: bw, height: Math.max(0, T + ih - y(p.visits)), fill: '#b8893b' })); });
    s.append(svg('polyline', { points: pts.map((p, i) => x(i) + ',' + y(p.pv)).join(' '), fill: 'none', stroke: '#000', 'stroke-width': 1.6 }));
    pts.forEach((p, i) => { if (p.orders) s.append(svg('circle', { cx: x(i), cy: T + 6, r: 4.5, fill: '#000' })); });
    const label = k => mode === 'month' ? k.slice(5, 7) + '/' + k.slice(2, 4) : fr(k).slice(0, 5);
    const every = Math.max(1, Math.ceil(pts.length / 8));
    pts.forEach((p, i) => { if (i % every === 0) s.append(Object.assign(svg('text', { x: x(i), y: H - 7, 'text-anchor': 'middle', 'font-size': 11, fill: '#777' }), { textContent: label(p.k) })); });
    pts.forEach((p, i) => {
      const t = svg('title', {}); t.textContent = (mode === 'week' ? 'Semaine du ' : '') + (mode === 'month' ? label(p.k) : fr(p.k)) + ' : ' + num(p.visits) + ' visite(s), ' + num(p.pv) + ' page(s) vue(s)' + (p.orders ? ', ' + p.orders + ' commande(s)' : '');
      s.append(svg('rect', { x: x(i) - iw / pts.length / 2, y: T, width: iw / pts.length, height: ih, fill: 'transparent' }, t));
    });
    return h('div', null,
      h('div', { className: 'legend' }, h('span', null, h('i', { style: 'background:#b8893b' }), 'Visites'), h('span', null, h('i', { style: 'background:#000;height:2px;vertical-align:.25rem' }), 'Pages vues'), h('span', null, h('i', { style: 'background:#000;border-radius:50%' }), 'Jour avec une commande'),
        h('span', { className: 'muted', textContent: mode === 'day' ? '' : '(regroupé par ' + (mode === 'week' ? 'semaine' : 'mois') + ')' })), s);
  }

  /* ---------- carte de chaleur ---------- */
  function heatmap(rows) {
    const g = {}; let max = 1;
    (rows || []).forEach(r => { g[r.dow + '-' + r.h] = Number(r.n); max = Math.max(max, Number(r.n)); });
    const box = h('div', { className: 'heat' }, h('span'));
    for (let hh = 0; hh < 24; hh++) box.append(h('span', { className: 'hh', textContent: hh % 3 === 0 ? String(hh) : '' }));
    DAYS.forEach((d, i) => {
      box.append(h('span', { className: 'lb', textContent: d.slice(0, 3) + '.' }));
      for (let hh = 0; hh < 24; hh++) {
        const n = g[(i + 1) + '-' + hh] || 0;
        box.append(h('span', { className: 'c', style: 'background:' + (n ? 'rgba(184,137,59,' + (.12 + .88 * n / max).toFixed(2) + ')' : '#f0eee6'), title: d + ' ' + hh + ' h : ' + n + ' page(s) vue(s)' }));
      }
    });
    return box;
  }

  /* ---------- entonnoir ---------- */
  function funnel(k) {
    const steps = [['Visites', k.visits], ['Ont regardé les créations', k.viewed_shop], ['Ajout au panier', k.add_cart], ['Paiement lancé', k.checkout], ['Commandes payées', k.orders]];
    const box = h('div', { className: 'funnel' });
    steps.forEach(([name, v], i) => {
      const w = k.visits ? Math.max(4, Math.min(100, v / k.visits * 100)) : 4;
      box.append(h('div', { className: 'st' },
        h('div', { className: 'bx', style: 'width:' + w + '%' }, h('span', { textContent: name }), h('strong', { textContent: num(v) })),
        h('div', { className: 'sub', textContent: i === 0 ? '' : pct(v, steps[i - 1][1]) + ' de l\u2019étape précédente \u00b7 ' + pct(v, k.visits) + ' des visites' })));
    });
    return box;
  }

  /* ---------- page ---------- */
  function build(d, p, range, cmp) {
    const k = d.kpi, pk = p ? p.kpi : null;
    const ppv = k.visits ? k.pageviews / k.visits : 0, pppv = pk && pk.visits ? pk.pageviews / pk.visits : null;
    const bounce = k.visits ? k.bounces / k.visits : 0, pbounce = pk && pk.visits ? pk.bounces / pk.visits : null;
    const conv = k.visits ? k.orders / k.visits : 0, pconv = pk && pk.visits ? pk.orders / pk.visits : null;
    const basket = k.orders ? k.revenue_cents / k.orders : 0, pbasket = pk && pk.orders ? pk.revenue_cents / pk.orders : null;
    const P = f => (pk ? f : null);

    const root = h('div');
    // En direct
    const lp = d.live.pages || [];
    root.append(card('En direct (5 dernières minutes)', h('div', { className: 'live' },
      h('span', { className: 'dot' }),
      h('strong', { textContent: d.live.visitors + (d.live.visitors > 1 ? ' visiteurs' : ' visiteur') }),
      h('span', { className: 'muted', textContent: lp.length ? 'sur : ' + lp.map(x => pageName(x.path) + ' (' + x.n + ')').join(', ') : 'personne pour le moment' }))));

    root.append(h('div', { className: 'kpis', style: 'margin-top:1rem' },
      kpi('Visites', num(k.visits), k.visits, P(pk && pk.visits), false, 'Une visite = une session de navigation (un onglet). Un visiteur qui revient plus tard est compté à nouveau.'),
      kpi('Pages vues', num(k.pageviews), k.pageviews, P(pk && pk.pageviews)),
      kpi('Pages par visite', ppv ? ppv.toFixed(1).replace('.', ',') : '\u2013', ppv, P(pppv)),
      kpi('Durée moyenne', dur(k.avg_seconds), k.avg_seconds, P(pk && pk.avg_seconds), false, 'Temps réellement passé sur le site, onglet visible.'),
      kpi('Taux de rebond', k.visits ? pct(k.bounces, k.visits) : '\u2013', bounce, P(pbounce), true, 'Visites avec une seule page vue et aucune action.'),
      kpi('Ajouts au panier', num(k.add_cart), k.add_cart, P(pk && pk.add_cart), false, 'Visites avec au moins un ajout au panier.'),
      kpi('Paiements lancés', num(k.checkout), k.checkout, P(pk && pk.checkout)),
      kpi('Commandes', num(k.orders), k.orders, P(pk && pk.orders), false, 'Commandes enregistrées après paiement.'),
      kpi('Chiffre d\u2019affaires', eur(k.revenue_cents), k.revenue_cents, P(pk && pk.revenue_cents), false, 'Somme des commandes enregistrées (les remboursements ne sont pas déduits).'),
      kpi('Panier moyen', k.orders ? eur(basket) : '\u2013', basket, P(pbasket)),
      kpi('Conversion', k.visits ? pct(k.orders, k.visits) : '\u2013', conv, P(pconv), false, 'Commandes divisées par les visites.')));
    if (cmp) root.append(h('p', { className: 'muted', textContent: 'Comparé à la période précédente (' + fr(prevOf(range).from) + ' \u2192 ' + fr(prevOf(range).to) + ').' }));

    root.append(h('div', { className: 'grid' }, h('div', { className: 'full' }, card('Visites dans le temps', chart(d, range)))));

    const g1 = h('div', { className: 'grid' });
    g1.append(card('Parcours d\u2019achat', funnel(k)));
    const sec = (d.sections || []).filter(x => x.k).map(x => ({ k: SECTIONS[x.k] || x.k, n: x.n }));
    g1.append(card('Jusqu\u2019où vont les visiteurs ?', h('p', { className: 'muted', textContent: 'Part des visites qui ont affiché chaque partie de la page d\u2019accueil.' }), bars(sec, r => r.k, 'n', k.visits)));
    root.append(g1);

    // Sources
    const sm = {}, camp = [];
    (d.sources || []).forEach(r => {
      const n = sourceName(r); sm[n] = (sm[n] || 0) + Number(r.n);
      if (r.utm_campaign) camp.push([n, r.utm_medium || '\u2013', r.utm_campaign, num(r.n)]);
    });
    const srcRows = Object.entries(sm).map(([k2, n]) => ({ k: k2, n })).sort((a, b) => b.n - a.n);
    const g2 = h('div', { className: 'grid' });
    g2.append(card('D\u2019où viennent les visiteurs ?', bars(srcRows, r => r.k, 'n', sum(srcRows, 'n')),
      h('p', { className: 'muted', style: 'margin-top:.7rem', textContent: '« Accès direct » = lien tapé, favori, message privé ou application qui ne transmet pas sa provenance.' })));
    g2.append(card('Campagnes (liens avec utm_campaign)', table([{ h: 'Source' }, { h: 'Support' }, { h: 'Campagne' }, { h: 'Visites', r: 1 }], camp,
      'Aucune campagne. Astuce : ajoutez ?utm_source=instagram&utm_campaign=nom à un lien partagé pour suivre ses résultats.')));
    root.append(g2);

    // Pages
    root.append(h('div', { className: 'grid' }, h('div', { className: 'full' }, card('Pages les plus vues',
      table([{ h: 'Page' }, { h: 'Vues', r: 1 }, { h: 'Visiteurs', r: 1 }, { h: 'Temps moyen', r: 1 }, { h: 'Défilement moyen', r: 1 }],
        (d.pages || []).map(x => [pageName(x.path), num(x.views), num(x.visitors), dur(x.avg_s), x.avg_scroll == null ? '\u2013' : x.avg_scroll + ' %']))))));

    // Audience
    const tot = sum(d.devices, 'n');
    const scr = {};
    (d.screens || []).forEach(x => { const w = Number(x.k), n = w < 500 ? 'Téléphone (< 500 px)' : w < 900 ? 'Tablette (500-899)' : w < 1300 ? 'Petit écran (900-1299)' : 'Grand écran (1300+)'; scr[n] = (scr[n] || 0) + Number(x.n); });
    const g3 = h('div', { className: 'grid' });
    g3.append(card('Appareils', bars(d.devices, r => r.k ? r.k.charAt(0).toUpperCase() + r.k.slice(1) : 'Inconnu', 'n', tot)));
    g3.append(card('Systèmes', bars(d.os, r => r.k || 'Inconnu', 'n', tot)));
    g3.append(card('Navigateurs', bars(d.browsers, r => r.k || 'Inconnu', 'n', tot),
      h('p', { className: 'muted', style: 'margin-top:.7rem', textContent: '« Instagram (appli) », « TikTok (appli) »… : le visiteur a ouvert le site depuis ces applications.' })));
    g3.append(card('Pays', bars(d.countries, r => country(r.k), 'n', tot)));
    g3.append(card('Langues', bars(d.langs, r => r.k || 'Inconnue', 'n', tot)));
    g3.append(card('Tailles d\u2019écran', bars(Object.entries(scr).map(([k2, n]) => ({ k: k2, n })), r => r.k, 'n', tot)));
    root.append(g3);

    root.append(h('div', { className: 'grid' }, h('div', { className: 'full' }, card('Quand viennent-ils ? (pages vues, heure de Paris)', heatmap(d.heat)))));

    // Boutique
    const carts = (d.carts || []).map(x => [x.kind === 'box' ? boxName(x.formule, x.mois) : (x.nom || 'Création'), num(x.n), num(x.visitors)]);
    const g4 = h('div', { className: 'grid' });
    g4.append(card('Créations les plus ajoutées au panier', table([{ h: 'Création' }, { h: 'Ajouts', r: 1 }, { h: 'Visiteurs', r: 1 }], carts)));
    const T = { panier: 'Pièces', box: 'Box', mixte: 'Pièces et box' };
    g4.append(card('Commandes par type', table([{ h: 'Type' }, { h: 'Commandes', r: 1 }, { h: 'Montant', r: 1 }], (d.orders_by_type || []).map(x => [T[x.k] || x.k, num(x.n), eur(x.cents)]))));
    g4.append(card('Paiements lancés', table([{ h: 'Livraison' }, { h: 'Paiement' }, { h: 'Nombre', r: 1 }],
      (d.checkouts || []).map(x => [x.ship === 'relais' ? 'Point relais' : x.ship ? 'À domicile' : '\u2013', x.method === 'paypal' ? 'PayPal' : x.method ? 'Carte' : '\u2013', num(x.n)]))));
    g4.append(card('Demandes et clics', table([{ h: 'Action' }, { h: 'Nombre', r: 1 }],
      (d.forms || []).map(x => ['Envoi : ' + (FORMS[x.k] || x.k), num(x.n)]).concat((d.clicks || []).map(x => ['Clic vers ' + hostName(x.k || '?'), num(x.n)])), 'Aucune demande ni clic sur la période.')));
    root.append(g4);

    // Journal
    const rec = d.recent || [];
    const log = h('div');
    const draw = q => {
      log.textContent = '';
      const rows = rec.filter(x => !q || JSON.stringify(x).toLowerCase().includes(q.toLowerCase())).map(x => {
        let detail = pageName(x.path);
        if (x.type === 'leave') detail += ' \u00b7 ' + dur(x.duration_s) + ', défilé à ' + (x.scroll == null ? '?' : x.scroll) + ' %';
        if (x.type === 'section' && x.meta) detail += ' \u00b7 ' + (SECTIONS[x.meta.id] || x.meta.id);
        if (x.type === 'add_cart' && x.meta) detail = (x.meta.kind === 'box' ? boxName(x.meta.formule, x.meta.mois) : x.meta.nom || '');
        if (x.type === 'form' && x.meta) detail = FORMS[x.meta.form] || x.meta.form;
        if (x.type === 'click' && x.meta) detail = 'vers ' + hostName(x.meta.to || '');
        if (x.type === 'pageview' && x.ref) detail += ' \u00b7 depuis ' + hostName(x.ref);
        return [timeFmt.format(new Date(x.created_at)), TYPES[x.type] || x.type, detail, country(x.country), [x.device, x.browser, x.os].filter(Boolean).join(' \u00b7 '), x.sid];
      });
      log.append(table([{ h: 'Date' }, { h: 'Événement' }, { h: 'Détail' }, { h: 'Pays' }, { h: 'Appareil' }, { h: 'Visite' }], rows, 'Aucun événement.'));
    };
    const q = h('input', { type: 'search', placeholder: 'Filtrer (page, pays, appareil, n° de visite\u2026)', on: { input: () => draw(q.value) } });
    draw('');
    root.append(h('div', { className: 'grid' }, h('div', { className: 'full' }, card('Journal détaillé (100 derniers événements de la période)', q, log,
      h('p', { className: 'muted', style: 'margin-top:.6rem', textContent: 'Le « n° de visite » est un code aléatoire qui relie les actions d\u2019une même visite. Il ne permet pas d\u2019identifier la personne.' })))));
    return root;
  }

  /* ---------- fenêtre ---------- */
  let ctx = null, el0 = null, key = '30', custom = null, cmp = true, timer = null, busy = false;
  function close() {
    if (!el0) return;
    clearInterval(timer); el0.remove(); el0 = null; document.body.style.overflow = ''; document.removeEventListener('keydown', onKey);
  }
  const onKey = e => { if (e.key === 'Escape') close(); };

  async function rpc(r) {
    const res = await ctx.call('/rest/v1/rpc/stats_dashboard', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_from: r.from, p_to: r.to })
    });
    if (res.status === 404) throw new Error('La fonction de statistiques n\u2019est pas installée : exécutez le fichier analytics.sql dans Supabase (SQL Editor).');
    if (res.status === 401 || res.status === 403 || res.status === 400) {
      let m = ''; try { m = (await res.json()).message || ''; } catch (e) { }
      throw new Error(/accès refusé/.test(m) ? 'Accès refusé : cette adresse e-mail n\u2019est pas déclarée administratrice dans analytics.sql (fonction stats_admin_ok).' : 'Requête refusée (' + res.status + ') ' + m);
    }
    if (!res.ok) throw new Error('Erreur ' + res.status);
    return res.json();
  }

  async function exportCsv(r, btn) {
    const lab = btn.textContent; btn.disabled = true;
    try {
      const cols = ['created_at', 'sid', 'type', 'path', 'ref', 'utm_source', 'utm_medium', 'utm_campaign', 'device', 'os', 'browser', 'lang', 'screen', 'country', 'duration_s', 'scroll', 'meta'];
      const t0 = r.from + 'T00:00:00', t1 = addDays(r.to, 1) + 'T00:00:00';
      let rows = [], from = 0;
      for (;;) {
        btn.textContent = 'Export\u2026 ' + rows.length;
        const res = await ctx.call('/rest/v1/events?select=' + cols.join(',') + '&created_at=gte.' + encodeURIComponent(t0 + '+01:00') + '&created_at=lt.' + encodeURIComponent(t1 + '+01:00') + '&order=created_at.asc',
          { headers: { Range: from + '-' + (from + 999), 'Range-Unit': 'items' } });
        if (!res.ok && res.status !== 206) throw new Error('refusé (' + res.status + ')');
        const part = await res.json(); rows = rows.concat(part); from += 1000;
        if (part.length < 1000 || rows.length >= 100000) break;
      }
      const esc = v => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const csv = '\ufeff' + cols.join(';') + '\n' + rows.map(x => cols.map(c => esc(x[c])).join(';')).join('\n');
      const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'izaaly-visites-' + r.from + '_' + r.to + '.csv' });
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      btn.textContent = rows.length + ' lignes exportées';
    } catch (e) { btn.textContent = 'Export impossible : ' + e.message; }
    setTimeout(() => { btn.textContent = lab; btn.disabled = false; }, 3500);
  }

  async function load() {
    if (busy || !el0) return; busy = true;
    const body = el0.querySelector('#st-body'), r = rangeOf(key, custom);
    body.textContent = '';
    body.append(h('p', { textContent: 'Chargement\u2026' }));
    try {
      const [d, p] = await Promise.all([rpc(r), cmp ? rpc(prevOf(r)).catch(() => null) : null]);
      if (!el0) return;
      body.textContent = '';
      body.append(build(d, p, r, cmp && !!p));
      const foot = h('div', { className: 'card', style: 'margin-top:1rem' });
      const exp = h('button', { className: 'btn', textContent: 'Exporter les événements (CSV)', on: { click: () => exportCsv(r, exp) } });
      const stop = h('input', { type: 'checkbox', checked: (() => { try { return !!localStorage.getItem('izaaly:notrack'); } catch (e) { return false; } })(),
        on: { change: () => { try { stop.checked ? localStorage.setItem('izaaly:notrack', '1') : localStorage.removeItem('izaaly:notrack'); } catch (e) { } } } });
      foot.append(h('p', null, exp),
        h('p', { style: 'margin-top:.8rem' }, h('label', null, stop, ' Ne pas compter mes visites sur cet appareil')),
        h('p', { className: 'muted', style: 'margin-top:.8rem', textContent: 'Mesure anonyme : aucun cookie, aucune adresse IP ni identité enregistrée. Vos propres visites ne sont pas comptées lorsque vous êtes connectée à l\u2019espace admin. Données effacées automatiquement après 25 mois si la purge est activée.' }));
      body.append(foot);
    } catch (e) {
      body.textContent = ''; body.append(h('p', { className: 'err', textContent: e.message }));
    }
    busy = false;
  }

  function header() {
    const bar = h('div', { className: 'bar' });
    RANGES.concat([['custom', 'Dates\u2026']]).forEach(([k, label]) => {
      bar.append(h('button', { className: key === k ? 'on' : '', textContent: label, on: { click: () => {
        if (k === 'custom') { const r = rangeOf(key, custom); custom = custom || r; }
        key = k; refresh(); } } }));
    });
    if (key === 'custom') {
      const r = rangeOf('custom', custom);
      const a = h('input', { type: 'date', value: r.from, max: today() }), b = h('input', { type: 'date', value: r.to, max: today() });
      bar.append(a, h('span', { textContent: '\u2192' }), b, h('button', { textContent: 'Appliquer', on: { click: () => { if (a.value && b.value && a.value <= b.value) { custom = { from: a.value, to: b.value }; load(); } } } }));
    }
    const c = h('input', { type: 'checkbox', checked: cmp, on: { change: () => { cmp = c.checked; load(); } } });
    bar.append(h('label', { style: 'margin-left:auto;font-size:.9rem' }, c, ' Comparer à la période précédente'));
    return bar;
  }
  function refresh() {
    const old = el0.querySelector('#st-head'); const nb = h('div', { id: 'st-head' }, header());
    old.replaceWith(nb); load();
  }

  function open(c) {
    ctx = c; close();
    el0 = h('div', { id: 'st-root', attrs: { role: 'dialog', 'aria-label': 'Statistiques' } });
    el0.append(h('style', { textContent: CSS }));
    el0.append(h('header', null, h('h2', { textContent: 'Statistiques' }),
      h('button', { textContent: 'Actualiser', on: { click: () => load() } }),
      h('button', { textContent: 'Fermer', on: { click: close } })));
    el0.append(h('div', { className: 'wrap' }, h('div', { id: 'st-head' }, header()), h('div', { id: 'st-body' })));
    document.body.append(el0); document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    load();
    timer = setInterval(() => { if (el0 && (key === 'today' || key === '7' || key === '30') && !document.hidden) load(); }, 60000);
  }

  window.IzaalyStats = { open };
})();
