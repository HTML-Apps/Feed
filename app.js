/* Feed – Tages-Übersicht (PWA). Reines ES-Modul ohne Build-Schritt.
   Daten: Firebase-Projekt daily-companion-24975 (gleiches wie Daily Companion, QuickVocab, EnyaqStrom), Dokument feed/<uid>
   { train: {0..6: Text}, az: {day, start, wk}, updatedAt }. Lokal zusätzlich localStorage 'feed.v1' (sofort sichtbar, offline). */
const APP_V = '13';
let fb = null, user = null;   // fb = { auth, db, fs: Firestore-Funktionen, au: Auth-Funktionen }

async function fbInit() {
  try {
    const [{ initializeApp }, au, fs] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')]);
    const app = initializeApp({
      apiKey: "AIzaSyDM_1SM3ueFYhAB7zkHO8SG5VVOCsMu_0c", authDomain: "daily-companion-24975.firebaseapp.com",
      projectId: "daily-companion-24975", storageBucket: "daily-companion-24975.firebasestorage.app",
      messagingSenderId: "330854991329", appId: "1:330854991329:web:2d8a4060f8bd50372d3ea0" });
    const auth = au.getAuth(app);
    const db = fs.initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
    fb = { auth, db, fs, au };
    let unsub = null;
    au.onAuthStateChanged(auth, u => {
      user = u; if (unsub) { unsub(); unsub = null; } liveStop();
      acctRender(); setStatus();
      if (!u) return;
      liveStart(u);
      unsub = fs.onSnapshot(fs.doc(db, 'feed', u.uid), sn => {
        const d = sn.data(); if (!d) { cloudSet({ train: S.train, az: S.az, qv: qvSyncObj() }); return; }   // erstes Anmelden: lokalen Stand hochladen
        if (d.train) S.train = { ...S.train, ...d.train };
        if (d.az && (!S.az.day || d.az.day >= S.az.day)) S.az = { ...S.az, ...d.az };
        if (d.qv && (d.qv.t || 0) > (S.qv.t || 0) && !qvSyncT) {   // QuickVocab: Sprache, Liste je Sprache, Position je Liste, Zufall/Liste
          const o = S.qv.cur[qvSrc().k];
          S.qv = { ...S.qv, lang: d.qv.lang || S.qv.lang, list: { ...S.qv.list, ...(d.qv.list || {}) }, cur: { ...S.qv.cur, ...(d.qv.cur || {}) }, rnd: !!d.qv.rnd, t: d.qv.t };
          if (S.qv.cur[qvSrc().k] !== o) S.qv.sol = false;
        } else if (!d.qv && user) qvSync();
        save(); if (!document.querySelector('#azStart:focus, #trainFields input:focus')) render();
        avSync(sn.metadata.hasPendingWrites);
      }, err => setStatus('Cloud: ' + (err.code === 'permission-denied' ? 'keine Berechtigung (Firestore-Regel für feed/ fehlt)' : err.message)));
    });
  } catch (e) { setStatus('Offline – Anmeldung gerade nicht möglich'); }
}
/* QuickVocab-Einstellungen geräteübergreifend: gesammelt 1,5 s nach der letzten Änderung, Stempel t = jüngster Stand gewinnt */
const qvSyncObj = () => ({ lang: S.qv.lang, list: S.qv.list, cur: S.qv.cur, rnd: !!S.qv.rnd, t: S.qv.t || Date.now() });
let qvSyncT = 0;
function qvSync(now) {
  S.qv.t = Date.now(); save(); clearTimeout(qvSyncT);
  const go = () => { qvSyncT = 0; cloudSet({ qv: qvSyncObj() }); };
  if (now) go(); else qvSyncT = setTimeout(go, 1500);
}
function cloudSet(o) {
  save();
  if (!fb || !user) return;
  fb.fs.setDoc(fb.fs.doc(fb.db, 'feed', user.uid), { ...o, updatedAt: new Date().toISOString() }, { merge: true })
    .catch(err => setStatus('Speichern fehlgeschlagen: ' + (err.code === 'permission-denied' ? 'Firestore-Regel für feed/ fehlt' : err.message)));
}
let statusMsg = '';
function setStatus(m) {
  if (m !== undefined) statusMsg = m;
  const el = document.getElementById('status'); if (!el) return;
  el.textContent = statusMsg || (user ? '' : 'Nicht angemeldet · Tippe oben rechts auf das H');
}
/* Speicher-Anzeige am Profilbild statt Text */
let avWas = false, avT = 0;
function avSync(p) {
  const av = document.getElementById('setBtn'); if (!av) return;
  av.classList.toggle('sync', !!p);
  if (avWas && !p) { av.classList.add('ok'); clearTimeout(avT); avT = setTimeout(() => av.classList.remove('ok'), 900); }
  avWas = !!p;
}
function acctRender() {
  const el = document.getElementById('acct'), av = document.getElementById('setBtn'); if (!el) return;
  if (av) { av.textContent = user ? (user.displayName || user.email || 'H').trim()[0].toUpperCase() : 'H'; av.classList.toggle('pic', !!user); av.style.boxShadow = user ? 'inset 0 0 0 2px #86EFAC' : 'none'; }
  el.innerHTML = user
    ? `<div style="font-size:13px;color:var(--mute)">Angemeldet als</div><div style="font-weight:600;margin-top:2px;overflow-wrap:anywhere">${esc(user.email || user.displayName || 'Google-Konto')}</div><button type="button" id="logoutBtn" class="btn" style="background:#1C2631;color:var(--ink);height:44px">Abmelden</button>`
    : `<div style="font-size:14px;color:var(--mute)">Mit demselben Google-Konto wie Daily Companion und EnyaqStrom – dann gelten Training und Arbeitsbeginn auf allen Geräten.</div><button type="button" id="loginBtn" class="btn" style="background:#86EFAC;color:#06210F;height:44px">Mit Google anmelden</button>`;
}
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'loginBtn') { e.preventDefault(); if (!fb) { setStatus('Anmeldung lädt noch …'); return; }
    const pr = new fb.au.GoogleAuthProvider(); pr.setCustomParameters({ prompt: 'select_account' });
    try { await fb.au.signInWithPopup(fb.auth, pr); } catch (err) { setStatus(err.code === 'auth/unauthorized-domain' ? 'Diese Adresse ist in Firebase noch nicht freigegeben (Authentication › Einstellungen › Autorisierte Domains)' : 'Anmeldung abgebrochen'); } }
  if (t.id === 'logoutBtn') { e.preventDefault(); fb && fb.au.signOut(fb.auth); }
});


const $=id=>document.getElementById(id);
const DAYS=['So','Mo','Di','Mi','Do','Fr','Sa'],DAYL=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEF={p:null,az:{day:'',start:'',wk:35},train:{},qv:{lang:'Spanisch',list:{},cur:{},sol:false,rnd:false}};
let S;
try{S=Object.assign(structuredClone(DEF),JSON.parse(localStorage.getItem('feed.v1')||'{}'))}catch(e){S=structuredClone(DEF)}
if(!S.qv||!S.qv.cur)S.qv=structuredClone(DEF.qv); delete S.en;   // alte Beispiel-Fassung (lang/i, Häkchen Englisch)
if(S.qv.src){const m={neu:['Spanisch','Wortschatz Hendrik'],esS:['Spanisch','Schwierige Vokabel'],enS:['Englisch','Schwierige Vokabel']}[S.qv.src]||['Spanisch','Wortschatz Hendrik'];S.qv.lang=m[0];S.qv.list={[m[0]]:m[1]};S.qv.cur={};delete S.qv.src}   // v6–v10: feste Quellen
S.qv.list=S.qv.list||{};
const save=()=>{try{localStorage.setItem('feed.v1',JSON.stringify(S))}catch(e){}};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const azStart=()=>S.az.day===today()?S.az.start:'';

const now=()=>new Date();
const autoP=()=>{const h=now().getHours();return h<11?'m':h<17?'d':'e'};
const P=()=>{if(S.p&&S.pa&&S.pa!==today()+autoP()){S.p=null;save()}return S.p||autoP()};
const hm=d=>d.toTimeString().slice(0,5);


/* ===================== Etappe 2: echte Daten =====================
   L = Live-Daten aus den Apps (nur im Speicher; Fahrzeug + Wetter zusätzlich kurz in localStorage, damit der Start sofort etwas zeigt)
   - Daily Companion: userSettings/<uid> { reminders: [{id,title,due 'JJJJ-MM-TTTHH:MM',repeat,interval,anchorDay,done,doneAt,snoozeUntil,lastDoneAt}], waste, wastePlans }
   - EnyaqStrom: enyaqStrom/<uid>/reminders (nur lesen), Fahrzeugstatus über https://enyaqstromapp.vercel.app/api/vehicle (Firebase-Token, CORS dort freigegeben)
   - Wochenplaner (alte Version, eigenes Firebase-Projekt wochenplan-957ec): planung/wochenplan2026 { 'JJJJ-KWnn-Wochentag': {meal, mealId, chef H|J} },
     speisekammer/<mealId>.name, einkaufslisten/list-2026-KWnn-all { items: [{name, menge, einheit, mealName, checked}] } */
const L = { qvPool: null, qvHard: null, qvStat: null, qvErr: '', cal: null, calErr: '', calNeed: false, dc: null, evRem: null, veh: null, vehErr: '', wx: null, wp: null, wpMeals: {}, shop: undefined, wpErr: '' };
try { const c = JSON.parse(localStorage.getItem('feed.cache') || '{}'); if (c.veh) L.veh = c.veh; if (c.wx && Date.now() - c.wx.t < 3 * 36e5) L.wx = c.wx; if (c.cal && c.cal.d === today()) L.cal = c.cal; } catch (e) { }
const cacheSave = () => { try { localStorage.setItem('feed.cache', JSON.stringify({ veh: L.veh, wx: L.wx, cal: L.cal })) } catch (e) { } };
let liveUnsubs = [], wpFb = null, rerenderT = 0;
const rerender = () => { clearTimeout(rerenderT); rerenderT = setTimeout(() => { if (!document.querySelector('#azStart:focus, #trainFields input:focus')) render(); }, 60); };
const ENYAQ_URL = 'https://enyaqstromapp.vercel.app/', DC_URL = 'https://html-apps.github.io/DailyCompanion/', WP_URL = 'https://html-apps.github.io/Wochenplan/', QV_URL = 'https://html-apps.github.io/QuickVocab/';

function liveStop() { liveUnsubs.forEach(f => { try { f() } catch (e) { } }); liveUnsubs = []; L.dc = null; L.evRem = null; }
function liveStart(u) {
  const { fs, db } = fb;
  liveUnsubs.push(fs.onSnapshot(fs.doc(db, 'userSettings', u.uid), sn => { L.dc = sn.data() || {}; rerender(); }, err => { L.dc = { err: err.code }; rerender(); }));
  liveUnsubs.push(fs.onSnapshot(fs.collection(db, 'enyaqStrom', u.uid, 'reminders'), sn => { L.evRem = sn.docs.map(d => d.data()); rerender(); }, () => { L.evRem = []; }));
  qvStart();
  vehLoad(); wpStart(); calLoad();
}
/* Fahrzeug: höchstens alle 10 Min. neu (Škoda-API-Limit 20/h, EnyaqStrom puffert 60 s) */
async function vehLoad(force) {
  if (!user) return;
  if (!force && L.veh && Date.now() - (L.veh._t || 0) < 10 * 6e4) { wxLoad(); return; }
  try {
    const r = await fetch(ENYAQ_URL + 'api/vehicle', { headers: { Authorization: 'Bearer ' + await user.getIdToken() } });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.soc != null) { L.veh = { ...j, _t: Date.now() }; L.vehErr = ''; cacheSave(); }
    else L.vehErr = j.error || ('Fehler ' + r.status);
  } catch (e) { L.vehErr = 'nicht erreichbar'; }
  wxLoad(); rerender();
}
/* Wetter (Open-Meteo, ohne Schlüssel): Parkposition des Autos, sonst Neunkirchen; stündlich */
async function wxLoad() {
  if (L.wx && Date.now() - L.wx.t < 36e5) return;
  const lat = L.veh?.park?.lat ?? 49.35, lon = L.veh?.park?.lon ?? 7.18;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m&hourly=temperature_2m&forecast_days=2&timezone=Europe%2FBerlin`);
    const j = await r.json(); const H = j.hourly || {};
    const pick = (day, h0, h1) => { const v = []; (H.time || []).forEach((t, i) => { if (t.startsWith(day) && +t.slice(11, 13) >= h0 && +t.slice(11, 13) <= h1) v.push(H.temperature_2m[i]); }); return v.length ? Math.min(...v) : null; };
    const t0 = today(), t1 = ymd(new Date(Date.now() + 864e5));
    L.wx = { t: Date.now(), now: j.current?.temperature_2m ?? null, mornToday: pick(t0, 5, 9), mornTomorrow: pick(t1, 5, 9) };
    cacheSave(); rerender();
  } catch (e) { }
}
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const isoWeek = date => { const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); const ys = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return { week: Math.ceil(((d - ys) / 864e5 + 1) / 7), year: d.getUTCFullYear() }; };
const fmtDM = iso => { const [y, m, d] = iso.split('-'); return `${+d}.${+m}.`; };


/* ---------- Google Kalender (über EnyaqStrom api/google.js, gleiche dauerhafte Freigabe; 10 Min. zwischengespeichert) ---------- */
async function calLoad(force) {
  if (!user) return;
  if (!force && L.cal && L.cal.d === today() && Date.now() - L.cal.t < 10 * 6e4) return;
  const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(a); b.setDate(a.getDate() + 2);
  try {
    const r = await fetch(ENYAQ_URL + 'api/google?action=calendar&from=' + encodeURIComponent(a.toISOString()) + '&to=' + encodeURIComponent(b.toISOString()), { headers: { Authorization: 'Bearer ' + await user.getIdToken() } });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { L.cal = { d: today(), t: Date.now(), events: j.events || [] }; L.calErr = ''; L.calNeed = false; cacheSave(); }
    else { L.calNeed = !!j.needLink; L.calErr = j.error || ('Fehler ' + r.status); }
  } catch (e) { L.calErr = 'nicht erreichbar'; }
  rerender();
}
async function calLink() {
  if (!user) return;
  try {
    const r = await fetch(ENYAQ_URL + 'api/google?action=start&ret=feed', { headers: { Authorization: 'Bearer ' + await user.getIdToken() } });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error(j.error || 'Fehler ' + r.status);
    location.href = j.url;
  } catch (e) { setStatus('Kalender: ' + e.message); }
}
/** Termine eines Tages (0 = heute, 1 = morgen): ganztägige zuerst */
function calDay(off) {
  const d = new Date(); d.setDate(d.getDate() + off); const k = ymd(d);
  return (L.cal?.events || []).filter(e => e.allDay ? (e.start <= k && e.end > k) : ymd(new Date(e.start)) === k)
    .sort((x, y) => (y.allDay - x.allDay) || String(x.start).localeCompare(String(y.start)));
}


/* ---------- QuickVocab (Etappe 4) – gleiche Firestore-Sammlungen wie QuickVocab (Projekt daily-companion-24975) ----------
   vokabelpool (status 'aktiv' = vorne in „Wortschatz Hendrik“, Reihenfolge wie poolBlockOrdnen in QuickVocab),
   schwierigeVokabeln {sprache, fremdsprache, deutsch, liste}, lernstatistik/<JJJJ-MM-TT> (Zähler per increment, wie statSpeichern). */
/* Feste Listen (stehen in QuickVocab im HTML) kommen über /api/qv dieses Projekts: Liste der Listen + je Liste die Vokabeln.
   Pille = Sprache wechseln (ES ↔ EN), lange drücken = Auswahl von Sprache und Liste (Dialog #qvPick). Schwierige Vokabeln = Firestore. */
const QV_KURZ = { Spanisch: 'ES', Englisch: 'EN', Französisch: 'FR', Italienisch: 'IT', Holländisch: 'NL' };
const QV_START = { Spanisch: 'Wortschatz Hendrik', Englisch: 'Spezialwortschatz' };   // wie SPRACH_INFO.start in QuickVocab
const QV_HARD = 'Schwierige Vokabel', QV_HENDRIK = 'Wortschatz Hendrik';
L.qvL = {}; L.qvLangs = null;
try { const c = JSON.parse(localStorage.getItem('feed.qvlist') || 'null'); if (c && c.k && c.vok) L.qvL[c.k] = c.vok; } catch (e) { }
try { L.qvLangs = JSON.parse(localStorage.getItem('feed.qvidx') || 'null'); } catch (e) { }
const qvPend = {};
async function qvLoadList(lang, name) {
  const k = lang + '|' + name; if (qvPend[k]) return; qvPend[k] = 1;
  try {
    const r = await fetch('/api/qv?lang=' + encodeURIComponent(lang) + '&list=' + encodeURIComponent(name));
    const j = await r.json();
    if (r.ok) { L.qvL[k] = j.vok; try { localStorage.setItem('feed.qvlist', JSON.stringify({ k, vok: j.vok })); } catch (e) { } }
    else L.qvL[k] = { err: j.error || r.status };
  } catch (e) { if (!L.qvL[k]) L.qvL[k] = { err: 'offline' }; }
  setTimeout(() => delete qvPend[k], L.qvL[k]?.err ? 30e3 : 0);
  rerender();
}
async function qvLoadIdx() {
  try { const r = await fetch('/api/qv'); const j = await r.json(); if (r.ok) { L.qvLangs = j.langs; localStorage.setItem('feed.qvidx', JSON.stringify(j.langs)); } } catch (e) { }
  const d = document.getElementById('qvPick'); if (d && d.open) qvPickRender();
}
let qvStatDay = '', qvStatUnsub = null;
function qvStart() {
  const { fs, db } = fb;
  liveUnsubs.push(fs.onSnapshot(fs.query(fs.collection(db, 'vokabelpool'), fs.where('status', '==', 'aktiv')), sn => { L.qvPool = qvOrder(sn.docs.map(d => d.data())); rerender(); }, err => { L.qvErr = err.code; L.qvPool = L.qvPool || []; rerender(); }));
  liveUnsubs.push(fs.onSnapshot(fs.collection(db, 'schwierigeVokabeln'), sn => { L.qvHard = sn.docs.map(d => ({ ...d.data(), _id: d.id })); rerender(); }, err => { L.qvErr = err.code; L.qvHard = L.qvHard || []; rerender(); }));
  qvStatSub(); qvFlush();
}
function qvStatSub() {
  if (!fb || !user || qvStatDay === today()) return;
  if (qvStatUnsub) qvStatUnsub();
  qvStatDay = today(); L.qvStat = null;
  qvStatUnsub = fb.fs.onSnapshot(fb.fs.doc(fb.db, 'lernstatistik', qvStatDay), sn => { L.qvStat = sn.data() || {}; rerender(); }, () => { L.qvStat = {}; });
  liveUnsubs.push(() => { qvStatUnsub && qvStatUnsub(); qvStatUnsub = null; qvStatDay = ''; });
}
/** wie poolBlockOrdnen: Pool-Runden (Abstand > 3 Tage = neue Runde) und eigene Vokabeln einzeln, neueste zuerst */
function qvOrder(docs) {
  const ms = t => (t && t.toMillis) ? t.toMillis() : 0, seen = new Set();
  const b = docs.filter(d => d.fremdsprache && !seen.has(d.fremdsprache) && seen.add(d.fremdsprache))
    .map(d => ({ fremdsprache: d.fremdsprache, deutsch: d.deutsch || '', beispiel: d.beispiel || '', eig: !!d.eigene, z: ms(d.uebernommenAm), r: d.rang || 0 }));
  const g = [];
  b.filter(v => !v.eig).sort((x, y) => (x.z - y.z) || (x.r - y.r)).forEach(v => {
    const l = g[g.length - 1];
    if (l && !l.eig && v.z - l.ende < 3 * 864e5) { l.items.push(v); l.ende = v.z; } else g.push({ items: [v], ende: v.z });
  });
  b.filter(v => v.eig).forEach(v => g.push({ items: [v], ende: v.z, eig: true }));
  return g.sort((x, y) => y.ende - x.ende).flatMap(x => x.items);
}
function qvSrc() {
  const lang = S.qv.lang || 'Spanisch', liste = S.qv.list[lang] || QV_START[lang] || QV_HARD;
  return { sprache: lang, liste, k: lang + '|' + liste, hard: liste === QV_HARD, lbl: (QV_KURZ[lang] || lang.slice(0, 2).toUpperCase()) + ' · ' + (liste === QV_HARD ? '⚡ Schwierige' : liste) };
}
/** aktuelle Liste als [{fremdsprache, deutsch, beispiel}] oder null (lädt) bzw. {err} */
function qvList(s = qvSrc()) {
  if (s.hard) return L.qvHard && L.qvHard.filter(v => v.sprache === s.sprache);
  const f = L.qvL[s.k];
  if (!f || f.err) { qvLoadList(s.sprache, s.liste); if (f?.err) return f; if (!f) return null; }
  const fest = f.map(([fremdsprache, deutsch]) => ({ fremdsprache, deutsch, beispiel: '' }));
  if (s.k !== 'Spanisch|' + QV_HENDRIK) return fest;
  if (!L.qvPool) return null;
  const im = new Set(fest.map(v => v.fremdsprache));   // wie ladeAktivePoolVokabeln: Pool-Block vorne, ohne Wörter, die schon fest drinstehen
  return [...L.qvPool.filter(v => !im.has(v.fremdsprache)), ...fest];
}
function qvIdx(list) { const w = S.qv.cur[qvSrc().k]; const i = list.findIndex(v => v.fremdsprache === w); return i < 0 ? 0 : i; }
/* Auswahl-Dialog (lange auf die Pille drücken) */
let qvPickLang = null;
function qvPickOpen() {
  let d = document.getElementById('qvPick');
  if (!d) { d = document.createElement('dialog'); d.id = 'qvPick'; d.className = 'qvp'; document.body.appendChild(d);
    d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  qvPickLang = S.qv.lang; qvPickRender(); d.showModal(); qvLoadIdx();
}
function qvPickRender() {
  const d = document.getElementById('qvPick'); if (!d) return;
  const langs = L.qvLangs ? Object.keys(L.qvLangs) : Object.keys(QV_KURZ), cur = qvSrc(), ls = (L.qvLangs || {})[qvPickLang] || [];
  const hn = (L.qvHard || []).filter(v => v.sprache === qvPickLang).length;
  const row = (name, n, extra = '') => `<button type="button" class="qvp-r" data-qvpick="${esc(name)}" aria-pressed="${cur.sprache === qvPickLang && cur.liste === name}"><span>${extra}${esc(name)}</span><small>${n ?? ''}</small></button>`;
  d.innerHTML = `<div class="qvp-h"><b>Liste wählen</b><button type="button" data-qvpclose aria-label="Schließen">✕</button></div>
<div class="qvp-l">${langs.map(l => `<button type="button" data-qvplang="${esc(l)}" aria-pressed="${l === qvPickLang}">${esc(QV_KURZ[l] || l)}</button>`).join('')}</div>
<div class="qvp-list">${row(QV_HARD, hn, '⚡ ')}${L.qvLangs ? ls.map(l => row(l.name, l.n)).join('') : '<p style="color:#CFC6EE;font-size:14px;margin:12px 4px">Listen werden geladen …</p>'}</div>`;
}
/* lange drücken auf die Pille */
{ let tm = 0, long = false;
  document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-qv="src"]'); if (!b) return; long = false; clearTimeout(tm); tm = setTimeout(() => { long = true; navigator.vibrate && navigator.vibrate(15); qvPickOpen(); }, 480); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(tm)));
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-qv="src"]')) e.preventDefault(); });
  document.addEventListener('click', e => { if (long && e.target.closest('[data-qv="src"]')) { e.stopImmediatePropagation(); e.preventDefault(); long = false; } }, true);
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-qvplang],[data-qvpick],[data-qvpclose]'); if (!t) return;
    const d = document.getElementById('qvPick');
    if (t.dataset.qvplang) { qvPickLang = t.dataset.qvplang; qvPickRender(); return; }
    if (t.dataset.qvpick) { S.qv.lang = qvPickLang; S.qv.list[qvPickLang] = t.dataset.qvpick; S.qv.sol = false; qvSync(); save(); render(); }
    d && d.close();
  });
}
/* Lernstatistik: Puffer feed.qvstat je Tag, wie QuickVocab (Pausen > 120 s zählen nicht), Hochladen alle 20 Karten + beim Verlassen */
const qvBuf = () => { try { return JSON.parse(localStorage.getItem('feed.qvstat') || '{}') || {}; } catch (e) { return {}; } };
const qvBufSet = p => { try { localStorage.setItem('feed.qvstat', JSON.stringify(p)); } catch (e) { } };
let qvLast = 0, qvFl = false;
function qvLog(art, v) {
  const s = qvSrc(), t0 = Date.now(), tag = today(), p = qvBuf();
  const t = p[tag] || (p[tag] = { karten: 0, aufgedeckt: 0, sekunden: 0, stunden: {}, listen: {}, sprachen: {}, sprachSek: {}, woerter: [], sprachWoerter: {}, letzte: t0 });
  const pause = (t0 - qvLast) / 1000;
  if (qvLast && pause > 0 && pause <= 120) { t.sekunden = Math.round((t.sekunden + pause) * 10) / 10; t.sprachSek[s.sprache] = Math.round(((t.sprachSek[s.sprache] || 0) + pause) * 10) / 10; }
  qvLast = t0; t.letzte = t0;
  if (art === 'karte') {
    t.karten++; const h = String(new Date().getHours()).padStart(2, '0');
    t.stunden[h] = (t.stunden[h] || 0) + 1; t.listen[s.liste] = (t.listen[s.liste] || 0) + 1; t.sprachen[s.sprache] = (t.sprachen[s.sprache] || 0) + 1;
    if (v && !t.woerter.includes(v.fremdsprache)) t.woerter.push(v.fremdsprache);
    const sw = t.sprachWoerter[s.sprache] = t.sprachWoerter[s.sprache] || [];
    if (v && !sw.includes(v.fremdsprache)) sw.push(v.fremdsprache);
  } else t.aufgedeckt++;
  qvBufSet(p);
  if (art === 'karte' && t.karten % 20 === 0) qvFlush();
}
async function qvFlush() {
  if (qvFl || !fb || !user) return;
  const p = qvBuf(), tage = Object.keys(p); if (!tage.length) return;
  qvFl = true; const { fs, db } = fb;
  try {
    const b = fs.writeBatch(db), inc = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, fs.increment(v)]));
    tage.forEach(tag => {
      const t = p[tag];
      const d = { tag, karten: fs.increment(t.karten || 0), aufgedeckt: fs.increment(t.aufgedeckt || 0), sekunden: fs.increment(t.sekunden || 0),
        stunden: inc(t.stunden), listen: inc(t.listen), sprachen: inc(t.sprachen), sprachSek: inc(t.sprachSek), letzte: new Date(t.letzte || Date.now()), aktualisiert: fs.serverTimestamp() };
      if (t.woerter?.length) d.woerter = fs.arrayUnion(...t.woerter);
      const sw = Object.entries(t.sprachWoerter || {}).filter(([, l]) => l && l.length);
      if (sw.length) d.sprachWoerter = Object.fromEntries(sw.map(([k, l]) => [k, fs.arrayUnion(...l)]));
      b.set(fs.doc(db, 'lernstatistik', tag), d, { merge: true });
    });
    await b.commit();
    const cur = qvBuf();   // nur Übertragenes abziehen (währenddessen Erfasstes bleibt)
    tage.forEach(tag => {
      const o = p[tag], n = cur[tag]; if (!n) return;
      if (JSON.stringify(o) === JSON.stringify(n)) { delete cur[tag]; return; }
      ['karten', 'aufgedeckt', 'sekunden'].forEach(k => n[k] = (n[k] || 0) - (o[k] || 0));
      ['stunden', 'listen', 'sprachen', 'sprachSek'].forEach(k => Object.keys(n[k] || {}).forEach(x => { n[k][x] -= ((o[k] || {})[x] || 0); if (n[k][x] <= 0) delete n[k][x]; }));
      n.woerter = (n.woerter || []).filter(w => !(o.woerter || []).includes(w));
      Object.keys(n.sprachWoerter || {}).forEach(k => n.sprachWoerter[k] = n.sprachWoerter[k].filter(w => !((o.sprachWoerter || {})[k] || []).includes(w)));
    });
    qvBufSet(cur);
  } catch (e) { console.warn('[QuickVok] Statistik bleibt im Puffer', e); } finally { qvFl = false; }
}
/** Karten heute je Sprache (Cloud + noch nicht hochgeladen) */
function qvToday(sprache) {
  const b = qvBuf()[today()] || {}, c = (L.qvStat && qvStatDay === today()) ? L.qvStat : {};
  return sprache ? ((c.sprachen || {})[sprache] || 0) + ((b.sprachen || {})[sprache] || 0) : (c.karten || 0) + (b.karten || 0);
}
async function qvOwl(v) {
  if (!fb || !user || !v) return;
  const sp = qvSrc().sprache;
  if ((L.qvHard || []).some(h => h.sprache === sp && h.fremdsprache === v.fremdsprache)) { setStatus('Steht schon bei den schwierigen Vokabeln'); setTimeout(() => setStatus(''), 3000); return; }
  try { await fb.fs.addDoc(fb.fs.collection(fb.db, 'schwierigeVokabeln'), { sprache: sp, fremdsprache: v.fremdsprache, deutsch: v.deutsch, liste: QV_HARD });
    setStatus('🦉 ' + v.fremdsprache + ' gemerkt'); setTimeout(() => setStatus(''), 3000); }
  catch (e) { setStatus('QuickVok: ' + (e.code || e.message)); }
}

/* ---------- Wochenplaner (alte Version) ---------- */
async function wpStart() {
  try {
    if (!wpFb) {
      const [{ initializeApp }, au] = await Promise.all([import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'), import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')]);
      const app = initializeApp({ apiKey: "AIzaSyCdK5VgOqwS2qZCcL0dzjEX6l21YxTkDM8", authDomain: "wochenplan-957ec.firebaseapp.com", projectId: "wochenplan-957ec", storageBucket: "wochenplan-957ec.firebasestorage.app", messagingSenderId: "662198750456", appId: "1:662198750456:web:31d9a7f2f6e21efa7f7f0d" }, 'wochenplan');
      wpFb = { db: fb.fs.getFirestore(app), auth: au.getAuth(app), au };
    }
    const { fs } = fb, db = wpFb.db, { week } = isoWeek(now());
    liveUnsubs.push(fs.onSnapshot(fs.doc(db, 'planung', 'wochenplan2026'), sn => { L.wp = sn.data() || {}; L.wpErr = ''; wpMealNames(); rerender(); }, err => { L.wpErr = err.code; rerender(); }));
    liveUnsubs.push(fs.onSnapshot(fs.doc(db, 'einkaufslisten', `list-2026-KW${week}-all`), sn => { L.shop = sn.exists() ? sn.data() : null; rerender(); }, () => { L.shop = null; }));
  } catch (e) { L.wpErr = 'nicht erreichbar'; rerender(); }
}
const wpKey = d => { const { week, year } = isoWeek(d); return `${year}-KW${week}-${DAYL[d.getDay()]}`; };
const wpEntry = d => (L.wp || {})[wpKey(d)] || null;
function wpMealName(e) { if (!e) return ''; const n = String((e.mealId && L.wpMeals[e.mealId]) || e.meal || '').trim(); return /^[-–—.\s]*$/.test(n) ? '' : n; }   // „---“ = Platzhalter im Wochenplaner
async function wpMealNames() {
  const ids = new Set(); for (let i = -1; i < 8; i++) { const e = wpEntry(new Date(Date.now() + i * 864e5)); if (e?.mealId && !(e.mealId in L.wpMeals)) ids.add(e.mealId); }
  for (const id of ids) { L.wpMeals[id] = ''; try { const sn = await fb.fs.getDoc(fb.fs.doc(wpFb.db, 'speisekammer', id)); L.wpMeals[id] = sn.exists() ? (sn.data().name || '') : ''; } catch (e) { } }
  if (ids.size) rerender();
}
/* Einkaufsliste abhaken wie im Wochenplaner (Transaktion, danach gleich sortieren); braucht dort ggf. eine Anmeldung */
async function shopToggle(idx, name) {
  const { fs } = fb, { week } = isoWeek(now()), ref = fs.doc(wpFb.db, 'einkaufslisten', `list-2026-KW${week}-all`);
  try {
    await fs.runTransaction(wpFb.db, async tx => {
      const sn = await tx.get(ref); if (!sn.exists()) return;
      const items = sn.data().items || []; const it = items[idx] && items[idx].name === name ? items[idx] : items.find(x => x.name === name); if (!it) return;
      it.checked = !it.checked;
      items.sort((a, b) => (a.mealName && b.mealName) ? (a.mealName === b.mealName ? a.checked - b.checked : a.mealName.localeCompare(b.mealName)) : a.checked - b.checked);
      tx.update(ref, { items, updatedAt: Date.now() });
    });
  } catch (err) {
    if (err.code === 'permission-denied' && !wpFb.auth.currentUser) { L.wpErr = 'login'; rerender(); }
    else setStatus('Einkaufsliste: ' + err.message);
  }
}

/* ---------- Daily Companion: Erinnerungen + Müllplan ---------- */
const parseDue = str => { const [dp, tp = '00:00'] = String(str).split('T'); const [y, m, d] = dp.split('-').map(Number); const [h, mi] = tp.split(':').map(Number); return new Date(y, m - 1, d, h || 0, mi || 0); };
const toDue = d => `${ymd(d)}T${hm(d)}`;
function nextOccurrence(rem) {        // wie im Daily Companion
  const n = new Date(); let d = parseDue(rem.due); const anchor = rem.anchorDay || d.getDate(); let g = 0;
  do {
    if (rem.repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (rem.repeat === 'ndays') d.setDate(d.getDate() + (parseInt(rem.interval) || 2));
    else if (rem.repeat === 'weekly') d.setDate(d.getDate() + 7);
    else if (rem.repeat === 'nweeks') d.setDate(d.getDate() + 7 * (parseInt(rem.interval) || 2));
    else if (rem.repeat === 'monthly') { const y = d.getFullYear(), m = d.getMonth() + 1; d = new Date(y, m, Math.min(anchor, new Date(y, m + 1, 0).getDate()), d.getHours(), d.getMinutes()); }
    else if (rem.repeat === 'monthEnd') d = new Date(d.getFullYear(), d.getMonth() + 2, 0, d.getHours(), d.getMinutes());
    else return null;
    g++;
  } while (d <= n && g < 2000);
  return d;
}
/* Erledigt markieren wie markReminderDone im Daily Companion – als Transaktion auf userSettings, damit nichts anderes überschrieben wird */
async function dcDone(id) {
  if (!fb || !user) return;
  const { fs, db } = fb, ref = fs.doc(db, 'userSettings', user.uid);
  try {
    await fs.runTransaction(db, async tx => {
      const sn = await tx.get(ref), list = (sn.data()?.reminders || []).map(r => ({ ...r })), rem = list.find(r => r.id === id); if (!rem) return;
      if (rem.repeat === 'once' || !rem.repeat) { rem.done = true; rem.doneAt = new Date().toISOString(); }
      else { rem.due = toDue(nextOccurrence(rem)); rem.lastDoneAt = new Date().toISOString(); }
      rem.snoozeUntil = null;
      tx.set(ref, { reminders: list }, { merge: true });
    });
  } catch (err) { setStatus('Erinnerung: ' + (err.code === 'permission-denied' ? 'keine Berechtigung' : err.message)); }
}
const dcRems = () => (L.dc?.reminders || []).filter(r => r && r.due);
/** offene Erinnerungen bis Ende des Tages (dayOff 0 = heute, 1 = morgen), ohne Müll */
function dcOpen(dayOff) {
  const end = new Date(); end.setHours(23, 59, 59, 999); end.setDate(end.getDate() + dayOff);
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() + dayOff);
  return dcRems().filter(r => !r.done && !String(r.id).startsWith('waste-') && parseDue(r.due) <= end && (dayOff === 0 || parseDue(r.due) >= start))
    .sort((a, b) => parseDue(a.due) - parseDue(b.due));
}
const WASTE_PLAN_2026 = '0102:IJK:r::;0103:LMN:r::;0105:ABC:b:1:;0106:DEF:b:2:;0107:GH:b:3:;0108:IJK:b:4:;0109:LMN:b::;0112:ABC:r::;0113:DEF:r::1;0114:GH:r:5:;0115:IJK:r::2;0116:LMN:r::3;0119:ABC:b:1:;0120:DEF:b:2:;0121:GH:b:3:;0122:IJK:b:4:;0123:LMN:b::6;0126:ABC:r::4;0127:DEF:r::5;0128:GH:r:5:;0129:IJK:r::;0130:LMN:r::;0202:ABC:b:1:;0203:DEF:b:2:;0204:GH:b:3:;0205:IJK:b:4:;0206:LMN:b::;0209:ABC:r::;0210:DEF:r::1;0211:GH:r:5:;0212:IJK:r::2;0213:LMN:r::3;0216:::1:;0217:ABCDEF:r:2:;0218:GH:b:3:;0219:IJK:b:4:;0220:LMN:b::6;0223:ABC:r::4;0224:DEF:r::5;0225:GH:r:5:;0226:IJK:r::;0227:LMN:r::;0302:ABC:b:1:;0303:DEF:b:2:;0304:GH:b:3:;0305:IJK:b:4:;0306:LMN:b::;0309:ABC:r::;0310:DEF:r::1;0311:GH:r:5:;0312:IJK:r::2;0313:LMN:r::3;0316:ABC:b:1:;0317:DEF:b:2:;0318:GH:b:3:;0319:IJK:b:4:;0320:LMN:b::6;0323:ABC:r::4;0324:DEF:r::5;0325:GH:r:5:;0326:IJK:r::;0327:LMN:r::;0330:ABC:b:1:;0331:DEF:b:2:;0401:GH:b:3:;0402:IJKLMN:b:4:;0407:ABC:r::;0408:DEF:r::1;0409:GH:r:5:;0410:IJK:r::2;0411:LMN:r::3;0413:ABC:b:1:;0414:DEF:b:2:;0415:GH:b:3:;0416:IJK:b:4:;0417:LMN:b::6;0420:ABC:r::4;0421:DEF:r::5;0422:GH:r:5:;0423:IJK:r::;0424:LMN:r::;0427:ABC:b:1:;0428:DEF:b:2:;0429:GH:b:3:;0430:IJKLMN:b:4:;0504:ABC:r::;0505:DEF:r::1;0506:GH:r:5:;0507:IJK:r::2;0508:LMN:r::3;0511:ABC:b:1:;0512:DEF:b:2:;0513:GHIJK:b:3:;0515:LMN:b:4:;0516::::6;0518:ABC:r::4;0519:DEF:r::5;0520:GH:r:5:;0521:IJK:r::;0522:LMN:r::;0526:ABCDEF:r:1:;0527:GH:b:2:;0528:IJK:b:3:;0529:LMN:b:4:;0601:ABC:r::;0602:DEF:r::1;0603:GH:r:5:;0605:IJK:r::2;0606:LMN:r::3;0608:ABC:b:1:;0609:DEF:b:2:;0610:GH:b:3:;0611:IJKLMN:b:4:;0612::::6;0615:ABC:r::4;0616:DEF:r::5;0617:GH:r:5:;0618:IJK:r::;0619:LMN:r::;0622:ABC:b:1:;0623:DEF:b:2:;0624:GH:b:3:;0625:IJK:b:4:;0626:LMN:b::;0629:ABC:r::;0630:DEF:r::1;0701:GH:r:5:;0702:IJK:r::2;0703:LMN:r::3;0706:ABC:b:1:;0707:DEF:b:2:;0708:GH:b:3:;0709:IJK:b:4:;0710:LMN:b::6;0713:ABC:r::4;0714:DEF:r::5;0715:GH:r:5:;0716:IJK:r::;0717:LMN:r::;0720:ABC:b:1:;0721:DEF:b:2:;0722:GH:b:3:;0723:IJK:b:4:;0724:LMN:b::;0727:ABC:r::;0728:DEF:r::1;0729:GH:r:5:;0730:IJK:r::2;0731:LMN:r::3;0803:ABC:b:1:;0804:DEF:b:2:;0805:GH:b:3:;0806:IJK:b:4:;0807:LMN:b::6;0810:ABC:r::4;0811:DEF:r::5;0812:GH:r:5:;0813:IJK:r::;0814:LMN:r::;0817:ABC:b:1:;0818:DEF:b:2:;0819:GH:b:3:;0820:IJK:b:4:;0821:LMN:b::;0824:ABC:r::;0825:DEF:r::1;0826:GH:r:5:;0827:IJK:r::2;0828:LMN:r::3;0831:ABC:b:1:;0901:DEF:b:2:;0902:GH:b:3:;0903:IJK:b:4:;0904:LMN:b::6;0907:ABC:r::4;0908:DEF:r::5;0909:GH:r:5:;0910:IJK:r::;0911:LMN:r::;0914:ABC:b:1:;0915:DEF:b:2:;0916:GH:b:3:;0917:IJK:b:4:;0918:LMN:b::;0921:ABC:r::;0922:DEF:r::1;0923:GH:r:5:;0924:IJK:r::2;0925:LMN:r::3;0928:ABC:b:1:;0929:DEF:b:2:;0930:GH:b:3:;1001:IJK:b:4:;1002:LMN:b::6;1005:ABC:r::4;1006:DEF:r::5;1007:GH:r:5:;1008:IJK:r::;1009:LMN:r::;1012:ABC:b:1:;1013:DEF:b:2:;1014:GH:b:3:;1015:IJK:b:4:;1016:LMN:b::;1019:ABC:r::;1020:DEF:r::1;1021:GH:r:5:;1022:IJK:r::2;1023:LMN:r::3;1026:ABC:b:1:;1027:DEF:b:2:;1028:GH:b:3:;1029:IJK:b:4:;1030:LMN:b::6;1102:ABC:r::4;1103:DEF:r::5;1104:GH:r:5:;1105:IJK:r::;1106:LMN:r::;1109:ABC:b:1:;1110:DEF:b:2:;1111:GH:b:3:;1112:IJK:b:4:;1113:LMN:b::;1116:ABC:r::;1117:DEF:r::1;1118:GH:r:5:;1119:IJK:r::2;1120:LMN:r::3;1123:ABC:b:1:;1124:DEF:b:2:;1125:GH:b:3:;1126:IJK:b:4:;1127:LMN:b::6;1130:ABC:r::4;1201:DEF:r::5;1202:GH:r:5:;1203:IJK:r::;1204:LMN:r::;1207:ABC:b:1:;1208:DEF:b:2:;1209:GH:b:3:;1210:IJK:b:4:;1211:LMN:b::;1214:ABC:r::;1215:DEF:r::1;1216:GH:r:5:;1217:IJK:r::2;1218:LMN:r:1:3;1221:ABC:b:2:;1222:DEF:b:3:;1223:GH:b:4:;1224:IJKLMN:b::6;1228:ABC:r::4;1229:DEF:r::5;1230:GH:r:5:;1231:IJK:r::'
;
const WASTE = { rest: ['Restabfall', '#A3A3B8'], bio: ['Biogut', '#6CBF3A'], wert: ['Wertstoffe', '#F5C518'], papier: ['Papier', '#2F8FE8'] };
function wastePickups() {
  const w = L.dc?.waste || {}, zones = { rest: 'K', wert: 1, papier: 6, ...(w.zones || {}) }, plans = { '2026': WASTE_PLAN_2026, ...(L.dc?.wastePlans || {}) }, out = [];
  Object.entries(plans).forEach(([y, str]) => String(str || '').split(';').forEach(part => {
    const [md, letters = '', bin, wert = '', pap = ''] = part.split(':'); if (!md || md.length !== 4) return;
    const t = [], z = String(zones.rest || '').toUpperCase();
    if (z && letters.includes(z)) { if (bin === 'r') t.push('rest'); if (bin === 'b' && w.bio) t.push('bio'); }
    if (wert.split('').map(Number).includes(parseInt(zones.wert))) t.push('wert');
    if (pap.split('').map(Number).includes(parseInt(zones.papier))) t.push('papier');
    if (t.length) out.push({ date: `${y}-${md.slice(0, 2)}-${md.slice(2)}`, types: t });
  }));
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function isDutyMonth(ym) {
  const d = L.dc?.waste?.duty; if (!d || !d.next) return false; const every = Math.max(1, parseInt(d.every) || 7);
  const mi = s => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; }, diff = mi(ym) - mi(d.next);
  return ((diff % every) + every) % every === 0;
}


function azCard(){
  const st=azStart();
  const head=`<div class="ch"><b>Arbeitszeit</b><span>${S.az.wk} h/Woche · 45 min Pause</span></div>
<div class="tin"><label for="azStart">Beginn der Arbeit</label><input type="time" id="azStart" value="${esc(st)}"></div>
<div class="seg2" role="group" aria-label="Wochenstunden">${[35,37,40].map(w=>`<button data-wk="${w}" aria-pressed="${S.az.wk==w}">${w} h</button>`).join('')}</div>`;
  if(!st) return `<section class="c az" id="arbeitszeit" aria-label="Arbeitszeitrechner">${head}<button class="btn" data-aznow style="background:var(--az);color:#06210F">Jetzt angefangen (${hm(now())})</button></section>`;
  const [h,m]=st.split(':').map(Number),b=now();b.setHours(h,m,0,0);
  const soll={35:7,37:7.4,40:8}[S.az.wk],pause=45*6e4;
  const end=new Date(+b+soll*36e5+pause),max=new Date(+b+10*36e5+pause);
  const diff=Math.round((now()-end)/6e4),sg=diff>=0?'+':'−',a=Math.abs(diff);
  const pct=Math.max(0,Math.min(100,(now()-b)/(end-b)*100));
  return `<section class="c az" id="arbeitszeit" aria-label="Arbeitszeitrechner">${head}
<div style="display:flex;align-items:baseline;gap:10px;margin-top:18px"><span class="num big" style="font-size:44px">${hm(end)}</span><small style="font-size:15px">Feierabend (Soll)</small></div>
<div class="bar" style="background:#0A1C11"><i style="width:${pct}%;background:var(--az)"></i></div>
<div class="g2"><div class="tile"><small>Obergrenze 10 h</small><b>${hm(max)} Uhr</b></div><div class="tile"><small>Abweichung jetzt</small><b style="color:${diff>=0?'#86EFAC':'#FDBA74'}">${sg}${Math.floor(a/60)} h ${a%60} min</b></div></div>
</section>`;
}
function evCard(p){
  const v=L.veh, sub=v?.capturedAt?('Stand '+hm(new Date(v.capturedAt))):'';
  if(!user) return `<section class="c ev" aria-label="EnyaqStrom"><div class="ch"><b>EnyaqStrom</b></div><p style="margin:12px 0 0;color:#A7D8CF">Nach der Anmeldung siehst du hier Akku, Reichweite und fällige Erinnerungen.</p></section>`;
  const soc=v?.soc, km=v?.rangeKm;
  const charging=v&&/CHARGING$/.test(v.chargeState||'')&&v.chargeState!=='READY_FOR_CHARGING';
  const t=p==='m'?L.wx?.mornToday:L.wx?.mornTomorrow, cold=t!=null&&t<=1;
  const wx=(p==='m'||p==='e')&&L.wx?`<div class="wx tile"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="${cold?'#7DD3FC':'#A7D8CF'}" stroke-width="2" stroke-linecap="round" aria-hidden="true">${cold?'<path d="M12 2v20M5 6l14 12M5 18L19 6"/>':'<path d="M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0z"/>'}</svg><div style="flex:1"><b style="font-size:15px">${p==='m'?'Jetzt':'Morgen früh'} ${fmtT(p==='m'?L.wx.now:t)}${cold?' · Scheibe wohl vereist':''}</b><small>${cold?(p==='m'?'Vorklimatisieren lohnt sich':'Morgen früh vorklimatisieren'):'kein Frost erwartet'}</small></div></div>`:'';
  const rems=evRemOpen(), r0=rems[0];
  const remTile=`<div class="tile"><small>Erinnerung</small><b style="color:${r0?(r0.s==='over'?'#FDBA74':'#E7EDF3'):'#86EFAC'};display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r0?esc(r0.r.title):'nichts fällig'}</b></div>`;
  const second=charging?`<div class="tile"><small>Lädt gerade</small><b>${v.chargePowerKw?String(v.chargePowerKw).replace('.',',')+' kW':'ja'}${v.fullAt?' · voll '+hm(new Date(v.fullAt)):''}</b></div>`
    :`<div class="tile"><small>${v?.locked==='NO'||v?.doorsLocked==='NO'?'Achtung':'Ladeziel'}</small><b style="${v?.locked==='NO'||v?.doorsLocked==='NO'?'color:#FDBA74':''}">${v?.locked==='NO'||v?.doorsLocked==='NO'?'nicht abgeschlossen':(v?.targetSoc!=null?v.targetSoc+' %':'–')}</b></div>`;
  return `<section class="c ev" aria-label="EnyaqStrom"><div class="ch"><b>EnyaqStrom</b><span>${esc(sub||L.vehErr||'lädt …')}</span></div>
<div style="display:flex;align-items:baseline;gap:10px;margin-top:12px"><span class="num big">${soc!=null?soc+' %':'–'}</span><small style="font-size:17px">${km!=null?km+' km':''}</small></div>
<div class="bar" style="background:#0B1F1C"><i style="width:${soc||0}%;background:var(--ev)"></i></div>${wx}
<div class="g2">${second}${remTile}</div>
<div class="row2"><a class="btn" href="${ENYAQ_URL}" style="background:var(--ev);color:#06211D">EnyaqStrom öffnen</a><button class="btn" data-vehref style="background:#0B1F1C;color:#CCFBF1;flex:0 0 120px">Aktualisieren</button></div></section>`;
}
const fmtT=t=>t==null?'':(Math.round(t*10)/10).toString().replace('.',',').replace('-','−')+' °C';
function evRemOpen(){
  const km=L.veh?.odometerKm, t0=new Date();t0.setHours(0,0,0,0);
  return (L.evRem||[]).filter(r=>r&&!r.doneAt&&r.title&&(r.dueDate||r.dueKm)).map(r=>{
    const dl=r.dueDate?Math.round((new Date(r.dueDate+'T00:00')-t0)/864e5):null, kl=r.dueKm>0&&km!=null?r.dueKm-km:null;
    const s=(dl!=null&&dl<=0)||(kl!=null&&kl<=0)?'over':(dl!=null&&dl<=14)||(kl!=null&&kl<=500)?'soon':'ok';
    return {r,s,dl:dl??9999};}).filter(x=>x.s!=='ok').sort((a,b)=>(a.s===b.s?0:a.s==='over'?-1:1)||a.dl-b.dl);
}
function trainTile(note){
  const d=now().getDay();
  return `<div class="wx tile" style="margin-top:12px"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/></svg><div style="flex:1"><small>Training heute · ${DAYL[d]}</small><b style="font-size:18px">${esc(S.train[d]||'Kein Training eingetragen')}</b><small style="${S.train[d]?note[1]:''}">${S.train[d]?note[0]:'Festlegen über das H oben rechts'}</small></div></div>`;
}
function calBlock(off){
  const t=off?'Termine morgen':'Termine heute', head=`<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:16px"><b style="font-size:17px">${t}</b><small>Google Kalender</small></div>`;
  if(!user) return '';
  if(L.calNeed) return head+`<p style="margin:6px 0 0;font-size:14px;color:#A8CBE0">Einmal bei Google zustimmen, dann erscheinen hier deine Termine.</p><button class="btn" data-callink style="background:#16324A;color:#E0F2FE">Google Kalender verbinden</button>`;
  if(!L.cal) return head+`<p style="margin:6px 0 0;font-size:14px;color:#A8CBE0">${L.calErr?esc(L.calErr):'lädt …'}</p>`;
  const ev=calDay(off), nowT=Date.now();
  if(!ev.length) return head+`<p style="margin:6px 0 0;font-size:14px;color:#A8CBE0">Keine Termine.</p>`;
  return head+`<div style="margin-top:6px">${ev.slice(0,8).map(e=>{const past=!e.allDay&&!off&&new Date(e.end)<nowT;
    return `<div class="cal" style="${past?'opacity:.45':''}"><span${e.allDay?' class="ad"':''}>${e.allDay?'ganztägig':hm(new Date(e.start))}</span><i style="background:${esc(e.color||'#7DD3FC')}"></i><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.title)}</span></div>`}).join('')}</div>`;
}
function remList(list,empty){
  if(!user) return `<p style="margin:8px 0 0;font-size:14px;color:#A8CBE0">Nach der Anmeldung erscheinen hier deine Erinnerungen.</p>`;
  if(!L.dc) return `<p style="margin:8px 0 0;font-size:14px;color:#A8CBE0">lädt …</p>`;
  if(!list.length) return `<p style="margin:8px 0 0;font-size:14px;color:#A8CBE0">${empty}</p>`;
  const t0=new Date();t0.setHours(0,0,0,0);
  return `<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${list.slice(0,6).map(r=>{const d=parseDue(r.due),over=d<t0;
    return `<label class="chk tile"><input type="checkbox" data-dcdone="${esc(r.id)}" style="accent-color:#7DD3FC"><span style="flex:1">${esc(r.title)}</span><small style="${over?'color:#FDBA74':''}">${over?'seit '+fmtDM(ymd(d)):hm(d)}</small></label>`}).join('')}</div>`;
}
function dcCard(p){
  const head=`<section class="c dc" aria-label="Daily Companion"><div class="ch"><b>Daily Companion</b><span>${DAYL[now().getDay()]}</span></div>`;
  if(p==='m') return head+trainTile(['aus deinem Wochenplan',''])+`<b style="display:block;font-size:17px;margin-top:16px">Heute fällig</b>${remList(dcOpen(0),'Heute steht nichts an.')}`+calBlock(0)+`<a class="btn" href="${DC_URL}" style="background:var(--dc);color:#0B1117">Daily Companion öffnen</a></section>`;
  return head+`<b style="display:block;font-size:17px;margin-top:12px">Erinnerungen</b>${remList(dcOpen(0),'Für heute ist alles erledigt.')}`
    +trainTile(['heute laut Wochenplan',''])
    +(dcOpen(1).length?`<b style="display:block;font-size:17px;margin-top:16px">Morgen</b>${remList(dcOpen(1),'')}`:'')
    +calBlock(1)+`<a class="btn" href="${DC_URL}" style="background:#16324A;color:#E0F2FE">Tagebuch öffnen</a></section>`;
}
function nextPickup(){const t=today();return wastePickups().find(x=>x.date>t)||null}
function trashCard(){
  const head=`<section class="c" style="background:#10283A" aria-label="Müllplan"><div class="ch"><b style="color:var(--dc)">Müllplan</b>`;
  if(!user||!L.dc) return head+`</div><p style="margin:12px 0 0;color:#A8CBE0">${user?'lädt …':'Nach der Anmeldung siehst du hier die nächste Abfuhr.'}</p></section>`;
  const pk=nextPickup(); if(!pk) return head+`</div><p style="margin:12px 0 0;color:#A8CBE0">Kein Abfuhrtermin mehr im Plan – neuen Jahresplan im Daily Companion einlesen.</p></section>`;
  const tmr=ymd(new Date(Date.now()+864e5)), isTmr=pk.date===tmr, duty=isDutyMonth(pk.date.slice(0,7));
  const rem=dcRems().find(r=>r.id==='waste-'+pk.date), out=!!rem?.done, lbl=pk.types.map(x=>WASTE[x][0]).join(' + ');
  const days=Math.round((new Date(pk.date+'T00:00')-new Date(today()+'T00:00'))/864e5);
  const bins=pk.types.map(x=>`<span style="width:${isTmr?34:26}px;height:${isTmr?40:30}px;border-radius:6px;background:${WASTE[x][1]};display:inline-block"></span>`).join('');
  const after=wastePickups().filter(x=>x.date>pk.date).slice(0,2).map(x=>`${x.types.map(y=>WASTE[y][0]).join(' + ')} ${['So','Mo','Di','Mi','Do','Fr','Sa'][new Date(x.date+'T00:00').getDay()]} ${fmtDM(x.date)}`);
  const big=isTmr&&duty;
  return head+`<span style="color:#A8CBE0">${isTmr?'Abfuhr morgen früh':days+' Tage bis zur Abfuhr'}</span></div>
<div style="display:flex;gap:16px;align-items:center;margin-top:14px"><div style="display:flex;gap:6px;flex:none">${out?'<span style="width:72px;height:72px;border-radius:20px;background:#166534;display:flex;align-items:center;justify-content:center"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></span>':bins}</div>
<div><h2 style="margin:0;font-size:${big?25:21}px;line-height:1.15">${big?(out?'Steht draußen':esc(lbl)+' raus'):esc(lbl)+(isTmr?' morgen':' am '+fmtDM(pk.date))}</h2><small style="color:#A8CBE0;font-size:14px">${duty?'Du hast Mülldienst · Abfuhr sehr früh':'Diesmal kein Mülldienst für dich'}</small></div></div>
${big&&rem&&!out?`<button class="btn" data-dcdone="${esc(rem.id)}" style="background:var(--dc);color:#0B1117">Steht draußen</button>`:''}
<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:13px;color:#A8CBE0;margin-top:14px"><span>Danach: ${esc(after.join(' · ')||'–')}</span></div></section>`;
}
let wpSel=null;   // angetippter Wochentag (Datum JJJJ-MM-TT), nur im Speicher; null = heute
function wpCard(){
  const head=`<section class="c wp" aria-label="Wochenplaner"><div class="ch"><b>Wochenplaner</b><span>KW ${isoWeek(now()).week}</span></div>`;
  if(L.wpErr&&L.wpErr!=='login'&&!L.wp) return head+`<p style="margin:12px 0 0;color:#E5CB8E">Wochenplan nicht erreichbar (${esc(L.wpErr)}).</p></section>`;
  if(!L.wp) return head+`<p style="margin:12px 0 0;color:#E5CB8E">${user?'lädt …':'Nach der Anmeldung siehst du hier euren Wochenplan.'}</p></section>`;
  const t0=now(), sd=wpSel&&wpSel!==today()?new Date(wpSel+'T12:00'):null, n=sd||t0, e=wpEntry(n), name=wpMealName(e), who={H:'Hendrik kocht',J:'Julia kocht'}[e?.chef]||'';
  const mon=new Date(t0);mon.setDate(t0.getDate()-((t0.getDay()+6)%7));
  const dl=!sd?'Heute':ymd(sd)===ymd(new Date(Date.now()+864e5))?'Morgen':`${DAYL[sd.getDay()]}, ${sd.getDate()}.${sd.getMonth()+1}.`;
  const wk=[0,1,2,3,4,5,6].map(i=>{const d=new Date(mon);d.setDate(mon.getDate()+i);const x=wpEntry(d),has=!!wpMealName(x)||!!(x&&x.mealId&&!(x.mealId in L.wpMeals)),cur=ymd(d)===today(),sel=sd&&ymd(d)===ymd(sd);
    return `<button type="button" data-wpday="${ymd(d)}" aria-pressed="${!!(sel||(!sd&&cur))}" title="${esc(wpMealName(x)||'offen')}" style="background:${cur?'#FBBF24':has?'#45361A':'#1F180A'};color:${cur?'#1A1305':has?'#FDE68A':'#C9B27E'};font-weight:${cur||sel?700:400};box-shadow:${sel?'0 0 0 2px #FBBF24':has||cur?'none':'inset 0 0 0 1px #5A4620'}">${DAYS[d.getDay()]}<br>${has?esc(x.chef||'·'):'?'}</button>`}).join('');
  const items=L.shop?.items||[], open=items.filter(x=>!x.checked);
  const shop=L.shop===undefined?'<small>lädt …</small>':!items.length?`<p style="margin:6px 0 0;font-size:14px;color:#E5CB8E">Für diese Woche gibt es noch keine Einkaufsliste – im Wochenplaner erzeugen.</p>`
    :`<div style="margin-top:4px">${items.map((x,k)=>x.checked?'':`<label class="chk" style="border-top:1px solid #45361A"><input type="checkbox" data-shopi="${k}" data-shopn="${esc(x.name)}" style="accent-color:#FBBF24"><span style="flex:1">${x.menge>0?`<b>${esc(String(x.menge).replace('.',','))} ${esc(x.einheit||'')}</b> `:''}${esc(x.name)}${x.mealName?` <small>· ${esc(x.mealName)}</small>`:''}</span></label>`).join('')}</div>`;
  return head+`<small style="display:block;font-size:14px;margin-top:12px">${name?dl+' · '+esc(who||'wer kocht, ist offen'):dl}</small><h2 style="margin:2px 0 0;font-size:26px;line-height:1.15">${esc(name||'Noch kein Gericht geplant')}</h2>
<div class="wk">${wk}</div>
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:20px"><b style="font-size:17px">Einkaufsliste</b><small>${items.length?open.length+' von '+items.length+' offen':''}</small></div>${shop}
${L.wpErr==='login'?`<button class="btn" data-wplogin style="background:#45361A;color:#FDE68A">Zum Abhaken beim Wochenplaner anmelden</button>`:''}
<div class="row2"><a class="btn" href="${WP_URL}" style="background:#FBBF24;color:#1A1305">Wochenplaner öffnen</a></div></section>`;
}
function qvCard(p){
  const q=S.qv,s=qvSrc(),list=qvList(),sub={m:'5 Minuten zum Wachwerden',d:'Mittagspause',e:'Tagesabschluss'}[p];
  const n=qvToday(), head=`<div class="ch"><b>QuickVocab</b><span>${user&&L.qvStat?(n?`heute ${n} Karten`:sub):sub}</span></div>`;
  let body;
  if(!user) body=`<div class="qvc"><div class="w" style="margin-top:8px;font-weight:500;font-size:15px;color:#CFC6EE">Anmelden (oben rechts), dann kommen hier deine Vokabeln aus QuickVocab.</div></div>`;
  else if(!list||list.err) body=`<div class="qvc"><button class="pill" data-qv="src" title="Tippen: Sprache · lange drücken: Liste wählen">${esc(s.lbl)}</button><div class="w" style="font-weight:500;font-size:15px;color:#BDBDBD">${list?.err?'Liste nicht erreichbar ('+esc(list.err)+')':'lädt …'}</div><div class="ans hid"></div></div>`;
  else{
    const i=qvIdx(list),v=list[i],nn=list.length;
    body=`<div class="qvc"><button class="pill" data-qv="src" title="Tippen: Sprache · lange drücken: Liste wählen">${esc(s.lbl)}</button>
${v?`<div class="w">${esc(v.deutsch)}</div><div class="ans${q.sol?'':' hid'}" aria-hidden="${!q.sol}"><div class="s">${esc(v.fremdsprache)}</div>${v.beispiel?`<div class="ex">💬 ${esc(v.beispiel)}</div>`:''}</div>`
   :`<div class="w" style="font-weight:500;font-size:15px;color:#BDBDBD">${L.qvErr==='permission-denied'?'Keine Berechtigung für QuickVocab-Daten':'Keine Vokabeln in dieser Liste'}</div>`}
<div class="qvb"><button data-qv="rnd" aria-pressed="${q.rnd}" aria-label="Zufall">🎲</button><button data-qv="lst" aria-pressed="${!q.rnd}" aria-label="Liste">📋</button>${!s.hard&&v&&q.sol?`<button data-qv="owl" aria-label="Als schwierig merken">🦉</button>`:''}<span>${nn?`${i+1} / ${nn}`:''}</span><span style="flex:1"></span>
<button data-qv="prev" aria-label="Zurück" ${nn?'':'disabled'}>&lt;</button><button data-qv="sol" aria-label="Lösung zeigen" ${v?'':'disabled'}>L</button><button data-qv="next" aria-label="Weiter" ${nn?'':'disabled'}>&gt;</button></div></div>`;
  }
  const en=qvToday('Englisch');
  const extra=p==='e'&&user&&L.qvStat?`<a class="chk" href="${QV_URL}" style="background:#2E2648;border-radius:14px;padding:12px 14px;margin-top:10px;text-decoration:none;color:inherit"><span style="width:20px;text-align:center">${en?'✓':'○'}</span><span style="flex:1">Englisch · Spezialwortschatz</span><small style="color:${en?'#86EFAC':'#FDBA74'}">${en?en+' Karten heute':'heute offen'}</small></a>`:'';
  return `<section class="c qv" aria-label="QuickVocab">${head}${body}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><small style="font-size:12px">${user&&list?(s.hard?'Deine ⚡-Liste aus QuickVocab':s.k==='Spanisch|'+QV_HENDRIK?'Neueste zuerst · lange drücken für Listen':'Lange auf die Liste drücken zum Wechseln'):''}</small><a href="${QV_URL}" style="font-size:12px;color:#C4B5FD">QuickVocab öffnen ›</a></div>${extra}</section>`;
}
function moreRows(p){
  const r=[], v=L.veh, n=now(), e=wpEntry(n), pk=L.dc?nextPickup():null;
  if(p!=='m'&&v&&v.soc!=null) r.push(['#5EEAD4',`Enyaq · ${v.soc} % · ${v.rangeKm??'–'} km`,ENYAQ_URL]);
  if(p==='d') r.push(['#86EFAC','Arbeitszeit · Feierabend '+azEnd(),'#']);
  if(p!=='d'&&L.wp) r.push(['#FBBF24',`Wochenplaner · ${p==='e'?'morgen':'heute'}: ${wpMealName(p==='e'?wpEntry(new Date(Date.now()+864e5)):e)||'noch offen'}`,WP_URL]);
  if(p==='m'&&pk) r.push(['#7DD3FC',`Müllplan · ${pk.types.map(x=>WASTE[x][0]).join(' + ')} ${fmtDM(pk.date)}`,DC_URL]);
  if(p==='d'&&L.cal){const nx=calDay(0).find(e=>!e.allDay&&new Date(e.start)>now()); if(nx) r.push(['#C4B5FD',`Termin ${hm(new Date(nx.start))} · ${nx.title}`,'https://calendar.google.com/']);}
  if(p==='d'&&L.dc){const k=dcOpen(0).length; r.push(['#7DD3FC',`Daily · ${k?k+' Erinnerung'+(k>1?'en':'')+' heute':'heute nichts fällig'}`,DC_URL]);}
  return r;
}
const WIDE=matchMedia('(min-width: 1100px) and (orientation: landscape)');
WIDE.addEventListener('change',()=>render());
function render(){
  const p=P(),n=now(),h=n.getHours();
  $('date').textContent=`${DAYL[n.getDay()]}, ${n.getDate()}. ${n.toLocaleDateString('de-DE',{month:'long'})} · ${hm(n)}`;
  $('hello').textContent=(h<11?'Guten Morgen':h<17?'Mahlzeit':'Guten Abend')+', Hendrik';
  document.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===p));
  const sec=(x,qv)=>x==='m'?evCard(x)+azCard()+dcCard(x)+(qv?qvCard(x):''):x==='d'?wpCard()+(qv?qvCard(x):''):trashCard()+dcCard(x)+(qv?qvCard(x):'');
  document.body.classList.toggle('wide',WIDE.matches);
  if(WIDE.matches){   // PC quer: Morgen · Mittag · Abend nebeneinander, QuickVocab nur im aktuellen Abschnitt, aktueller Abschnitt hervorgehoben
    $('feed').innerHTML=`<div class="cols">${['m','d','e'].map(x=>`<div class="col${x===p?' cur':''}" data-col="${x}"><div class="colh">${{m:'Morgen',d:'Mittag',e:'Abend'}[x]}${x===autoP()?' <small>jetzt</small>':''}</div>${sec(x,x===p)}</div>`).join('')}</div>`;
  } else $('feed').innerHTML=sec(p,true);
  const more=WIDE.matches?[]:moreRows(p);
  $('more').innerHTML=more.length?`<nav class="more" aria-label="Weitere Apps">${more.map(([c,t,u])=>`<a href="${u}"><i style="background:${c}"></i><span>${esc(t)}</span><span aria-hidden="true" style="flex:none;color:var(--mute)">›</span></a>`).join('')}</nav>`:'';
}
function azEnd(){const st=azStart();if(!st)return 'noch offen';const [h,m]=st.split(':').map(Number),b=now();b.setHours(h,m,0,0);return hm(new Date(+b+({35:7,37:7.4,40:8}[S.az.wk])*36e5+45*6e4))}

document.addEventListener('click',e=>{
  const t=e.target.closest('button,a');if(!t)return;
  if(t.tagName==='A'&&t.getAttribute('href')==='#'){e.preventDefault();return}
  if(t.dataset.p){S.p=t.dataset.p===autoP()?null:t.dataset.p;S.pa=today()+autoP()}
  else if(t.dataset.wk){S.az.wk=+t.dataset.wk;cloudSet({az:S.az})}
  else if('aznow' in t.dataset){S.az={...S.az,day:today(),start:hm(now())};cloudSet({az:S.az})}
  else if('vehref' in t.dataset){vehLoad(true);return}
  else if(t.dataset.dcdone){dcDone(t.dataset.dcdone);return}
  else if('wplogin' in t.dataset){wpLogin();return}
  else if('callink' in t.dataset){calLink();return}
  else if(t.dataset.wpday){wpSel=t.dataset.wpday===today()||t.dataset.wpday===wpSel?null:t.dataset.wpday;render();return}
  else if(t.dataset.qv){const q=S.qv,a=t.dataset.qv,ql=qvList(),list=Array.isArray(ql)?ql:[],n=list.length,i=n?qvIdx(list):0,go=k=>{q.cur[qvSrc().k]=list[k].fremdsprache;q.sol=false;qvLog('karte',list[k])};
    if(a==='next'&&n)go(q.rnd&&n>1?(i+1+Math.floor(Math.random()*(n-1)))%n:(i+1)%n);
    if(a==='prev'&&n)go((i-1+n)%n);
    if(a==='sol'&&n){q.sol=!q.sol;if(q.sol)qvLog('auf',list[i])}
    if(a==='rnd'){q.rnd=true;if(n>1)go((i+1+Math.floor(Math.random()*(n-1)))%n)}   // Würfel: Zufallsmodus + sofort ein zufälliges Wort
    if(a==='lst'){if(!q.rnd&&n)go(0);q.rnd=false}   // Liste: in den Listenmodus; ist er schon aktiv, zurück zum Anfang (neueste)
    if(a==='owl'){qvOwl(list[i]);return}
    if(a!=='sol')qvSync();
    if(a==='src'){q.lang=q.lang==='Spanisch'?'Englisch':'Spanisch';q.sol=false}}   // kurz tippen: Sprache wie die Pille in QuickVocab
  else if(t.id==='setBtn'){openSet();return}
  else return;
  save();render();
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='azStart'){S.az={...S.az,day:today(),start:t.value};cloudSet({az:S.az})}
  else if(t.dataset.shopi!==undefined){shopToggle(+t.dataset.shopi,t.dataset.shopn);return}
  else if(t.dataset.dcdone){t.disabled=true;dcDone(t.dataset.dcdone);return}
  else if(t.dataset.tr!==undefined){S.train[t.dataset.tr]=t.value;save();cloudSet({train:S.train});return}
  else return;
  save();render();
});
function openSet(){
  acctRender();
  $('trainFields').innerHTML=[1,2,3,4,5,6,0].map(d=>`<label style="display:flex;align-items:center;gap:10px;font-size:15px"><span style="width:92px;color:var(--mute)">${DAYL[d]}</span><input id="tr${d}" data-tr="${d}" value="${esc(S.train[d]||'')}" placeholder="Ruhetag" style="flex:1;height:44px;border-radius:12px;border:1px solid #2A3644;background:#0B1117;padding:0 12px;font-size:16px"></label>`).join('');
  const d=$('set');d.showModal?d.showModal():d.setAttribute('open','');
}
$('set').addEventListener('close',render);
render();
setInterval(()=>{qvStatSub();if(!document.querySelector('#azStart:focus'))render()},60000);

/* Start: ?p=m|d|e öffnet einen Abschnitt (Kurzbefehl), Version, Service Worker, Firebase */
const qs = new URLSearchParams(location.search), qp = qs.get('p'), qc = qs.get('cal');
if (qc) { statusMsg = qc === 'ok' ? 'Google Kalender verbunden' : 'Kalender nicht verbunden: ' + (qs.get('m') || 'abgebrochen'); history.replaceState(null, '', location.pathname); setTimeout(() => { setStatus(''); }, 8000); }
if (qp && ['m', 'd', 'e'].includes(qp)) { S.p = qp === autoP() ? null : qp; history.replaceState(null, '', location.pathname + location.hash); render(); }
document.getElementById('ver').textContent = 'Feed v' + APP_V;
acctRender(); setStatus();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { qvStatSub(); render(); vehLoad(); calLoad(); } else { qvFlush(); if (qvSyncT) qvSync(true); } });
window.addEventListener('pagehide', qvFlush);
/* Wischen zwischen Morgen · Mittag · Abend (nicht auf Eingabefeldern, waagerecht deutlich > senkrecht) */
{ let sx = 0, sy = 0, ok = false;
  const app = document.getElementById('app');
  app.addEventListener('touchstart', e => { const t = e.touches[0]; ok = e.touches.length === 1 && !e.target.closest('input,textarea,select,.qvc,dialog'); sx = t.clientX; sy = t.clientY; }, { passive: true });
  app.addEventListener('touchend', e => {
    if (!ok) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    goSection(dx < 0 ? 1 : -1);
  }, { passive: true });
}
function goSection(step) {
  const order = ['m', 'd', 'e'], i = order.indexOf(P()), n = order[i + step]; if (!n) return;
  S.p = n === autoP() ? null : n; S.pa = today() + autoP(); save(); render();
  const f = document.getElementById('feed'); f.classList.remove('sl-l', 'sl-r'); void f.offsetWidth; f.classList.add(step > 0 ? 'sl-l' : 'sl-r');
  window.scrollTo({ top: 0 });
}
async function wpLogin() {
  if (!wpFb) return; const pr = new wpFb.au.GoogleAuthProvider(); pr.setCustomParameters({ prompt: 'select_account' });
  try { await wpFb.au.signInWithPopup(wpFb.auth, pr); L.wpErr = ''; rerender(); } catch (e) { setStatus(e.code === 'auth/unauthorized-domain' ? 'Wochenplaner: feed-omega-nine.vercel.app ist dort noch keine autorisierte Domain' : 'Anmeldung abgebrochen'); }
}
fbInit();
