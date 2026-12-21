/* Feed – Tages-Übersicht (PWA). Reines ES-Modul ohne Build-Schritt.
   Daten: Firebase-Projekt daily-companion-24975 (gleiches wie Daily Companion, QuickVocab, EnyaqStrom), Dokument feed/<uid>
   { train: {0..6: Text}, az: {day, start, wk}, updatedAt }. Lokal zusätzlich localStorage 'feed.v1' (sofort sichtbar, offline). */
const APP_V = '1';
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
      user = u; if (unsub) { unsub(); unsub = null; }
      acctRender(); setStatus();
      if (!u) return;
      unsub = fs.onSnapshot(fs.doc(db, 'feed', u.uid), sn => {
        const d = sn.data(); if (!d) { cloudSet({ train: S.train, az: S.az }); return; }   // erstes Anmelden: lokalen Stand hochladen
        if (d.train) S.train = { ...S.train, ...d.train };
        if (d.az && (!S.az.day || d.az.day >= S.az.day)) S.az = { ...S.az, ...d.az };
        save(); if (!document.querySelector('#azStart:focus, #trainFields input:focus')) render();
        setStatus(sn.metadata.hasPendingWrites ? 'Wird gespeichert …' : '');
      }, err => setStatus('Cloud: ' + (err.code === 'permission-denied' ? 'keine Berechtigung (Firestore-Regel für feed/ fehlt)' : err.message)));
    });
  } catch (e) { setStatus('Offline – Anmeldung gerade nicht möglich'); }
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
  el.textContent = statusMsg || (user ? 'Angemeldet · Abschnitt wechselt um 11 und 17 Uhr' : 'Nicht angemeldet · Tippe oben rechts auf das H');
}
function acctRender() {
  const el = document.getElementById('acct'), av = document.getElementById('setBtn'); if (!el) return;
  if (av) { av.textContent = user ? (user.displayName || user.email || 'H').trim()[0].toUpperCase() : 'H'; av.style.boxShadow = user ? 'inset 0 0 0 2px #86EFAC' : 'none'; }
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
const VOC={es:[['despertarse','aufwachen','Me despierto a las seis.'],['la receta','das Rezept','Esta receta es fácil.'],['el contenedor','die Tonne','Saca el contenedor esta noche.'],['hacer (hago, haces, hecho)','machen, tun',''],['la cita','der Termin','Tengo una cita a las tres.'],['cargar','laden','El coche está cargando.'],['el hielo','das Eis','Hay hielo en el parabrisas.'],['la compra','der Einkauf','Hago la compra al mediodía.']],
en:[['lead time','Durchlaufzeit, Vorlaufzeit',''],['bill of materials','Stückliste',''],['work order','Fertigungsauftrag',''],['throughput','Durchsatz',''],['shortage','Fehlteil, Engpass','']]};
const DEF={p:null,az:{day:'',start:'',wk:35},train:{},shop:{},rem:{r3:true},trash:false,qv:{lang:'es',i:0,sol:false,rnd:false},en:false};
let S;
try{S=Object.assign(structuredClone(DEF),JSON.parse(localStorage.getItem('feed.v1')||'{}'))}catch(e){S=structuredClone(DEF)}
const save=()=>{try{localStorage.setItem('feed.v1',JSON.stringify(S))}catch(e){}};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const azStart=()=>S.az.day===today()?S.az.start:'';

const now=()=>new Date();
const autoP=()=>{const h=now().getHours();return h<11?'m':h<17?'d':'e'};
const P=()=>S.p||autoP();
const hm=d=>d.toTimeString().slice(0,5);

const SHOP=[['s1','Hähnchenbrust','für heute Abend'],['s2','Paprika, 3 Stück','für heute Abend'],['s3','Reis','Mittwoch'],['s4','Haferflocken','Vorrat'],['s5','Milch','Vorrat']];
const REM=[['r1','Geschenk für Papa abholen','heute'],['r2','Nebenkosten-Belege sortieren','diese Woche'],['r3','Ausgaben eingetragen','heute']];
const CAL_TODAY=[['08:30','#7DD3FC','SE-Team Tankventil'],['13:00','#FBBF24','Abstimmung Lieferungen'],['18:30','#C4B5FD','Friseur']];
const CAL_TMR=[['07:30','#7DD3FC','Frühbesprechung'],['16:00','#FBBF24','Paket abholen']];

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
  const soc=p==='m'?74:p==='d'?68:61,km=Math.round(soc*3.88);
  const top=p==='m'?`<div class="wx tile"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M5 6l14 12M5 18L19 6"/></svg><div style="flex:1"><b style="font-size:15px">−3 °C · Scheibe wohl vereist</b><small>15 Min. vorklimatisieren</small></div></div>`:'';
  return `<section class="c ev" aria-label="EnyaqStrom"><div class="ch"><b>EnyaqStrom <span class="ex-tag">Beispiel</span></b><span>${p==='m'?'Abfahrt ca. 07:15':'vor 12 min'}</span></div>
<div style="display:flex;align-items:baseline;gap:10px;margin-top:12px"><span class="num big">${soc} %</span><small style="font-size:17px">${km} km</small></div>
<div class="bar" style="background:#0B1F1C"><i style="width:${soc}%;background:var(--ev)"></i></div>${top}
<div class="g2"><div class="tile"><small>Prognose heute</small><b>22,1 kWh/100</b></div><div class="tile"><small>Erinnerung</small><b style="color:#FDBA74">Wischwasser</b></div></div>
<a class="btn" href="#" style="background:var(--ev);color:#06211D">Jetzt vorklimatisieren</a></section>`;
}
function trainTile(note){
  const d=now().getDay();
  return `<div class="wx tile" style="margin-top:12px"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/></svg><div style="flex:1"><small>Training heute · ${DAYL[d]}</small><b style="font-size:18px">${esc(S.train[d]||'Kein Training eingetragen')}</b><small style="${S.train[d]?note[1]:''}">${S.train[d]?note[0]:'Festlegen über das H oben rechts'}</small></div></div>`;
}
const calList=(t,list)=>`<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:16px"><b style="font-size:17px">${t}</b><small>Google Kalender</small></div><div style="margin-top:6px">${list.map(([a,c,x])=>`<div class="cal"><span>${a}</span><i style="background:${c}"></i><span>${esc(x)}</span></div>`).join('')}</div>`;
function dcCard(p){
  if(p==='m') return `<section class="c dc" aria-label="Daily Companion"><div class="ch"><b>Daily Companion</b><span>${DAYL[now().getDay()]}</span></div>${trainTile(['aus deinem Wochenplan',''])}${calList('Termine heute <span class="ex-tag">Beispiel</span>',CAL_TODAY)}<a class="btn" href="#" style="background:var(--dc);color:#0B1117">Training starten</a></section>`;
  const open=REM.filter(r=>!S.rem[r[0]]).length;
  return `<section class="c dc" aria-label="Daily Companion"><div class="ch"><b>Daily Companion</b><span>${open} offen</span></div>
<b style="display:block;font-size:17px;margin-top:12px">Erinnerungen <span class="ex-tag">Beispiel</span></b>
<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${REM.map(([id,t,w])=>`<label class="chk tile ${S.rem[id]?'done':''}"><input type="checkbox" data-rem="${id}" ${S.rem[id]?'checked':''} style="accent-color:#7DD3FC"><span style="flex:1">${esc(t)}</span><small>${w}</small></label>`).join('')}</div>
${trainTile(S.rem.tr?['erledigt','color:#86EFAC']:['noch nicht erledigt','color:#FDBA74'])}
${calList('Termine morgen <span class="ex-tag">Beispiel</span>',CAL_TMR)}<a class="btn" href="#" style="background:#16324A;color:#E0F2FE">Tagebuch öffnen</a></section>`;
}
function trashCard(){
  return `<section class="c" style="background:#10283A" aria-label="Müllplan"><div class="ch"><b style="color:var(--dc)">Müllplan <span class="ex-tag">Beispiel</span></b><span style="color:#A8CBE0">Abfuhr morgen früh</span></div>
<div style="display:flex;gap:16px;align-items:center;margin-top:14px"><div style="width:72px;height:72px;flex:none;border-radius:20px;background:${S.trash?'#166534':'#1D4ED8'};display:flex;align-items:center;justify-content:center"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${S.trash?'<path d="M5 12l5 5 9-10"/>':'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'}</svg></div>
<div><h2 style="margin:0;font-size:25px;line-height:1.1">${S.trash?'Tonne steht draußen':'Papiertonne raus'}</h2><small style="color:#A8CBE0;font-size:14px">Du hast Mülldienst · Abfuhr sehr früh</small></div></div>
<div class="row2"><button class="btn" data-trash style="background:${S.trash?'#16324A':'var(--dc)'};color:${S.trash?'#E0F2FE':'#0B1117'}">${S.trash?'Rückgängig':'Steht draußen'}</button></div>
<div style="display:flex;justify-content:space-between;font-size:13px;color:#A8CBE0;margin-top:14px"><span>Danach: Restabfall in 9 Tagen</span><span>Wertstoffe in 14 Tagen</span></div></section>`;
}
function wpCard(){
  const open=SHOP.filter(s=>!S.shop[s[0]]).length,d=now().getDay();
  const wk=['Mo','Di','Mi','Do','Fr'].map((x,i)=>{const cur=(i+1)===d,o=i>=3;return `<span style="background:${cur?'#FBBF24':o?'#1F180A':'#45361A'};color:${cur?'#1A1305':o?'#C9B27E':'#FDE68A'};font-weight:${cur?700:400};${o?'box-shadow:inset 0 0 0 1px #5A4620':''}">${x}${o?' ?':''}</span>`}).join('');
  return `<section class="c wp" aria-label="Wochenplaner"><div class="ch"><b>Wochenplaner <span class="ex-tag">Beispiel</span></b><span>Woche</span></div>
<small style="display:block;font-size:14px;margin-top:12px">Heute Abend kocht deine Freundin</small><h2 style="margin:2px 0 0;font-size:26px">Paprika-Hähnchen mit Reis</h2>
<div class="wk">${wk}</div>
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:20px"><b style="font-size:17px">Einkaufsliste</b><small>${open} von ${SHOP.length} offen</small></div>
<div style="margin-top:4px">${SHOP.map(([id,t,w])=>`<label class="chk ${S.shop[id]?'done':''}" style="border-top:1px solid #45361A"><input type="checkbox" data-shop="${id}" ${S.shop[id]?'checked':''} style="accent-color:#FBBF24"><span style="flex:1">${esc(t)} <small>· ${w}</small></span></label>`).join('')}</div>
<div class="row2"><a class="btn" href="#" style="background:#FBBF24;color:#1A1305">+ Zutat</a><a class="btn" href="#" style="background:#45361A;color:#FDE68A">Do + Fr planen</a></div></section>`;
}
function qvCard(p){
  const q=S.qv,L=VOC[q.lang],v=L[q.i%L.length];
  const sub={m:'5 Minuten zum Wachwerden',d:'Mittagspause',e:'Tagesabschluss'}[p];
  const extra=p==='e'?`<label class="chk" style="background:#2E2648;border-radius:14px;padding:12px 14px;margin-top:10px"><input type="checkbox" data-en ${S.en?'checked':''} style="accent-color:#C4B5FD"><span style="flex:1">Englisch · Spezialwortschatz</span><small style="color:${S.en?'#86EFAC':'#FDBA74'}">${S.en?'erledigt':'heute offen'}</small></label>`:'';
  return `<section class="c qv" aria-label="QuickVocab"><div class="ch"><b>QuickVocab <span class="ex-tag">Beispiel</span></b><span>${sub}</span></div>
<div class="qvc"><button class="pill" data-qv="lang" title="Sprache wechseln">${q.lang==='es'?'ES · Wortschatz Hendrik':'EN · Spezialwortschatz'}</button>
<div class="w">${esc(v[0])}</div>${q.sol?`<div class="s">${esc(v[1])}</div>${v[2]?`<div class="ex">${esc(v[2])}</div>`:''}`:''}
<div class="qvb"><button data-qv="rnd" aria-pressed="${q.rnd}" aria-label="Zufall">Zuf</button><button data-qv="lst" aria-pressed="${!q.rnd}" aria-label="Liste">Lst</button><span>${q.i%L.length+1} / ${L.length}</span><span style="flex:1"></span>
<button data-qv="prev" aria-label="Zurück">&lt;</button><button data-qv="sol" aria-label="Lösung zeigen">L</button><button data-qv="next" aria-label="Weiter">&gt;</button></div></div>
<small style="display:block;font-size:12px;margin-top:8px">QuickVok-Kompaktansicht (kommt in Etappe 4 live aus QuickVocab)</small>${extra}</section>`;
}
const MORE={m:[['#FBBF24','Wochenplaner · heute Paprika-Hähnchen'],['#7DD3FC','Müllplan · Papier morgen früh']],d:[['#5EEAD4','Enyaq · 68 % · reicht bis Do'],['#86EFAC','Arbeitszeit · Feierabend '+'—'],['#7DD3FC','Daily · nächster Termin 13:00']],e:[['#5EEAD4','Enyaq · Laden bis 80 % ab 22:00'],['#FBBF24','Wochenplaner · morgen noch offen']]};

function render(){
  const p=P(),n=now(),h=n.getHours();
  $('date').textContent=`${DAYL[n.getDay()]}, ${n.getDate()}. ${n.toLocaleDateString('de-DE',{month:'long'})} · ${hm(n)}`;
  $('hello').textContent=(h<11?'Guten Morgen':h<17?'Mahlzeit':'Guten Abend')+', Hendrik';
  document.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===p));
  $('focusLbl').innerHTML=`<span>Im Fokus ${{m:'heute Morgen',d:'heute Mittag',e:'heute Abend'}[p]}</span>${S.p?'<button id="autoBtn" style="background:none;color:var(--mute);font-size:13px;text-decoration:underline">wieder automatisch</button>':''}`;
  $('feed').innerHTML=p==='m'?evCard(p)+azCard()+dcCard(p)+qvCard(p):p==='d'?wpCard()+qvCard(p):trashCard()+dcCard(p)+qvCard(p);
  const more=MORE[p].map(x=>x[1].includes('Feierabend')?[x[0],'Arbeitszeit · Feierabend '+azEnd()]:x);
  $('more').innerHTML=`<nav class="more" aria-label="Weitere Apps">${more.map(([c,t])=>`<a href="#"><i style="background:${c}"></i><span>${esc(t)}</span><span aria-hidden="true" style="flex:none;color:var(--mute)">›</span></a>`).join('')}</nav>`;
}
function azEnd(){const st=azStart();if(!st)return 'noch offen';const [h,m]=st.split(':').map(Number),b=now();b.setHours(h,m,0,0);return hm(new Date(+b+({35:7,37:7.4,40:8}[S.az.wk])*36e5+45*6e4))}

document.addEventListener('click',e=>{
  const t=e.target.closest('button,a');if(!t)return;
  if(t.tagName==='A'&&t.getAttribute('href')==='#'){e.preventDefault();return}
  if(t.dataset.p){S.p=t.dataset.p===autoP()?null:t.dataset.p}
  else if(t.id==='autoBtn'){S.p=null}
  else if(t.dataset.wk){S.az.wk=+t.dataset.wk;cloudSet({az:S.az})}
  else if('aznow' in t.dataset){S.az={...S.az,day:today(),start:hm(now())};cloudSet({az:S.az})}
  else if('trash' in t.dataset){S.trash=!S.trash}
  else if(t.dataset.qv){const q=S.qv,L=VOC[q.lang].length;
    if(t.dataset.qv==='next'){q.i=q.rnd?Math.floor(Math.random()*L):(q.i+1)%L;q.sol=false}
    if(t.dataset.qv==='prev'){q.i=(q.i-1+L)%L;q.sol=false}
    if(t.dataset.qv==='sol')q.sol=!q.sol;
    if(t.dataset.qv==='rnd')q.rnd=true;if(t.dataset.qv==='lst')q.rnd=false;
    if(t.dataset.qv==='lang'){q.lang=q.lang==='es'?'en':'es';q.i=0;q.sol=false}}
  else if(t.id==='setBtn'){openSet();return}
  else return;
  save();render();
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='azStart'){S.az={...S.az,day:today(),start:t.value};cloudSet({az:S.az})}
  else if(t.dataset.shop){S.shop[t.dataset.shop]=t.checked}
  else if(t.dataset.rem){S.rem[t.dataset.rem]=t.checked}
  else if('en' in t.dataset){S.en=t.checked}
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
setInterval(()=>{if(!document.querySelector('#azStart:focus'))render()},60000);

/* Start: ?p=m|d|e öffnet einen Abschnitt (Kurzbefehl), Version, Service Worker, Firebase */
const qp = new URLSearchParams(location.search).get('p');
if (qp && ['m', 'd', 'e'].includes(qp)) { S.p = qp === autoP() ? null : qp; history.replaceState(null, '', location.pathname + location.hash); render(); }
document.getElementById('ver').textContent = 'Feed v' + APP_V;
acctRender(); setStatus();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
fbInit();
