// Neue Welt · Teil 1: Hülle für das Ohr
// Die Track-Analyse ist dieselbe wie in New Milkdrop: ../js/analyse.js, 08b (Klangrollen), 14 (Track-Scan), 14b (Partitur). An diesen Dateien ist nichts geändert.
// Sie erwarten ein paar Namen aus der alten App. Genau die stehen hier, mehr nicht. Live wird nichts mehr mitgehört: der Ton läuft nur durch ein <audio>-Element.

// ===== Protokoll (gleiche Zeilenarten wie in New Milkdrop) =====
const LOG = [], LOG_MAX = 600, LOG_T0 = performance.now();
const LOG_ART = { a: 'AUSLÖSER', r: 'REAKTION', e: 'ERGEBNIS', x: 'FEHLER  ' };
function logZeile(art, text) {
  const s = (performance.now() - LOG_T0) / 1000, m = Math.floor(s / 60);
  LOG.push(String(m).padStart(2, '0') + ':' + (s - 60 * m).toFixed(1).padStart(4, '0') + '  ' + LOG_ART[art] + '  ' + text);
  if (LOG.length > LOG_MAX) LOG.splice(40, 1);         // der Anfang (Gerät, Grafik) bleibt immer stehen
}
const trg = t => logZeile('a', t), rea = t => logZeile('r', t), erg = t => logZeile('e', t), err = t => logZeile('x', t);
window.addEventListener('error', e => err('Skript: ' + (e.message || e) + (e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : '')));
window.addEventListener('unhandledrejection', e => err('Skript: ' + (e.reason && e.reason.message || e.reason)));

// ===== Namen, die das Ohr erwartet =====
const $ = id => document.getElementById(id);
const audio = $('ton');
const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, 48000);   // nur zum Dekodieren und für leere Puffer, gibt nie Ton aus
const delayNode = ctx.createGain(), srcNode = null, latEl = { value: 0 };
const micOn = false, queue = [], scanCache = new Map();
let curFile = null, curAnalysis = null, qi = 0, scanBusyUntil = 0;
const PHRASE_BEATS = 64;
let ohrFortschritt = null;                                // Rückruf (0..1), solange ein Track gehört wird
const setTrackInfo = t => { const m = /(\d+) %/.exec(t); if (m && ohrFortschritt) ohrFortschritt(m[1] / 100); };
// wie in ../js/12-erkennung.js
function sectionAt(A, ts) {
  const S = A.sections; let lo = 0, hi = S.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m].t0 <= ts) lo = m; else hi = m - 1; }
  return S[lo];
}
window.__AM_STEP = 8;                                     // Stufen-Zähler der alten App: 08b prüft auf 8, 14 auf 13, 14b auf 14 (siehe index.html)
