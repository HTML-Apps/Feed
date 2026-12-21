# Feed – Hinweise für die Arbeit am Code

- Tages-Feed als PWA (Vercel), kein Build-Schritt: `index.html` (HTML + CSS), `app.js` (ES-Modul, gesamte Logik), `sw.js`, `manifest.json`, `icons/`.
- Bei jeder Auslieferung Version erhöhen: `APP_V` in app.js, `app.js?v=` in index.html und sw.js (`SHELL`), `CACHE` in sw.js.
- Abschnitte: `P()` = gewählter (`S.p`) oder automatischer Abschnitt (`autoP`: < 11 Uhr Morgen, < 17 Uhr Mittag, sonst Abend). Morgen: Enyaq, Arbeitszeit, Daily Companion, QuickVocab; Mittag: Wochenplaner, QuickVocab; Abend: Müllplan, Daily Companion, QuickVocab. „Außerdem“ = `MORE`.
- Firebase: Projekt `daily-companion-24975` (gleiches wie Daily Companion, QuickVocab, EnyaqStrom), Google-Anmeldung per Pop-up. Eigenes Dokument `feed/<uid>` = { train: {0–6: Text, 0 = Sonntag}, az: {day JJJJ-MM-TT, start HH:MM, wk 35|37|40}, updatedAt }. Firestore-Regel für `feed/{uid}` nötig (nur eigener uid). Lokal zusätzlich `localStorage feed.v1`.
- Arbeitszeitrechner wie HTML-Apps/Arbeitszeit: Soll 7 / 7,4 / 8 h + 45 min Pause, Obergrenze 10 h + Pause, Abweichung = jetzt − Soll-Ende. Beginn gilt nur für den Tag (`az.day`), am nächsten Tag leer mit Knopf „Jetzt angefangen“.
- Etappe 1 (v1): Enyaq, Termine, Erinnerungen, Wochenplaner, Müllplan, QuickVok sind noch Beispieldaten (Etikett „Beispiel“, `.ex-tag`). Geplant: 2 echte Daten (enyaqStrom/<uid>, Daily Companion, Wochenplan-Firebase `wochenplan-957ec`), 3 Google Kalender (Server-Teil wie EnyaqStrom api/google.js), 4 QuickVok-Kompaktansicht eingebettet, 5 Push.
- Keine `alert()`/`confirm()`; Werte aus Firebase immer über `esc()` in HTML.
