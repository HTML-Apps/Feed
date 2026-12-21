// QuickVocab-Listen für den Feed. Die festen Vokabellisten stehen in QuickVocab direkt im HTML (`let vokabellisten = {…}`);
// dieser Server-Teil holt die Datei aus dem öffentlichen Repo, liest das Objekt (vm, ohne Zugriff auf irgendetwas) und gibt aus:
//   GET /api/qv                      -> { langs: { Spanisch: [{ name, n }], … } }
//   GET /api/qv?lang=…&list=…        -> { lang, list, vok: [[fremdsprache, deutsch], …] }
// Zwischenspeicher: 15 Min. im Speicher der Funktion + CDN (s-maxage 1 h, danach bis 1 Tag alter Stand während des Neuladens).
const vm = require('vm');
const SRC = 'https://raw.githubusercontent.com/HTML-Apps/QuickVocab/main/index.html';
let memo = null, memoT = 0;

async function lists() {
  if (memo && Date.now() - memoT < 15 * 60e3) return memo;
  const r = await fetch(SRC);
  if (!r.ok) throw new Error('QuickVocab nicht erreichbar (' + r.status + ')');
  const html = await r.text();
  const a = html.indexOf('let vokabellisten = {');
  if (a < 0) throw new Error('Vokabellisten nicht gefunden');
  const b = html.indexOf('\n        };', a);
  const src = html.slice(html.indexOf('{', a), b + 10).replace(/;\s*$/, '');
  const o = vm.runInNewContext('(' + src + ')', Object.create(null), { timeout: 5000 });
  const out = {};
  for (const [lang, ls] of Object.entries(o || {})) {
    if (!Array.isArray(ls)) continue;
    out[lang] = ls.filter(l => l && l.name && Array.isArray(l.vokabeln))
      .map(l => ({ name: String(l.name), vok: l.vokabeln.filter(v => v && v.fremdsprache).map(v => [String(v.fremdsprache), String(v.deutsch || '')]) }));
  }
  memo = out; memoT = Date.now();
  return out;
}

module.exports = async (req, res) => {
  try {
    const all = await lists(), { lang, list } = req.query || {};
    res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
    if (!lang) return res.status(200).json({ langs: Object.fromEntries(Object.entries(all).map(([k, ls]) => [k, ls.map(l => ({ name: l.name, n: l.vok.length }))])) });
    const l = (all[lang] || []).find(x => x.name === list);
    if (!l) return res.status(404).json({ error: 'Liste nicht gefunden' });
    return res.status(200).json({ lang, list: l.name, vok: l.vok });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: e.message });
  }
};
