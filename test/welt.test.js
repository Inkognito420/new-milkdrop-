// Prüft die Testseite „Neue Welt“ (welt/) ohne Browser: alle Dateien da, Regie mit 200 ausgedachten Tracks.
// Aufruf: node test/welt.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const W = path.join(__dirname, '..', 'welt'), html = fs.readFileSync(path.join(W, 'index.html'), 'utf8');

// 1) Jedes Skript der Seite gibt es, und die geliehenen Teile des Ohrs tragen die Build-Nummer der App (sonst liefert der Offline-Speicher alte Dateien)
const skripte = [...html.matchAll(/<script src="([^"?]+)(?:\?([^"]*))?"/g)].map(m => [m[1], m[2] || '']);
assert.ok(skripte.length >= 10, 'Skripte nicht gefunden');
const B = /var B=(\d+)/.exec(fs.readFileSync(path.join(W, '..', 'index.html'), 'utf8'))[1];
for (const [f, v] of skripte) { assert.ok(fs.existsSync(path.join(W, f)), 'fehlt: ' + f); if (f.startsWith('../js/')) assert.strictEqual(v, 'b=' + B, f + ' braucht ?b=' + B); else assert.ok(/^v=\d+$/.test(v), f + ' braucht ?v=Zahl (bei jeder Änderung hochzählen)'); }
for (const id of ['ton', 'schirm', 'datei', 'lade', 'los', 'spiel', 'weiter', 'wuerfel', 'mehr', 'kopie', 'kopie2', 'kopie3', 'panne', 'bt', 'streifen', 'kopf']) assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);

// 2) Regie: nie ungültige Werte, Kapitel lückenlos und nicht zu lang, direkt hintereinander nie dieselbe Form (außer in den Aufbau hinein), gleiche Saat = gleiches Drehbuch, nichts springt
const R = require(path.join(W, 'regie.js')); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
const um = x => Math.abs(((x % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);   // kleinster Winkel
const typ = ['intro', 'groove', 'break', 'buildup', 'drop', 'groove', 'break', 'drop', 'groove', 'outro'], formen = new Set(); let kap = 0;
for (let q = 0; q < 200; q++) {
  const bpm = 125 + 35 * r(), beatS = 60 / bpm, bar = 4 * beatS, beat0 = r() * 0.4, eins = Math.floor(r() * 4), T = []; let t = 0;
  for (let i = 0, n = 3 + Math.floor(r() * 8); i < n; i++) { const d = (i ? 0 : beat0 + eins * beatS) + bar * [1, 2, 4, 8, 16, 16, 32, 64][Math.floor(r() * 8)]; T.push({ typ: typ[i], t0: t, t1: t + d }); t += d; }
  const N = Math.ceil(t * 60) + 2, d = new Uint8Array(N * 16); for (let i = 0; i < d.length; i += 7) d[i] = r() * 255;
  const K = [], H = []; for (let x = beat0; x < t; x += beatS) { K.push(x, r()); H.push(x + beatS / 2, r(), r() * 2 - 1); }
  const D = { name: 'T' + q, dauer: t, bpm, beatS, beat0, eins, teile: T, aufbau: null, fps: 60, ch: 16, n: N, d, spN: N >> 1, kicks: Float32Array.from(K), hats: Float32Array.from(H) }, B = R.bauen(D, q * 7919 + 3);
  assert.strictEqual(R.bauen(D, q * 7919 + 3).text, B.text, 'gleiche Saat, anderes Drehbuch'); assert.notStrictEqual(R.bauen(D, q * 7919 + 4).text.slice(12), B.text.slice(12), 'andere Saat, gleiches Drehbuch');
  B.K.forEach((k, i) => { kap++; formen.add(k.form); assert.ok(k.v.length && k.v.every(v => v.length === 4 && v.every(Number.isFinite)) && k.ord.k.every(Number.isFinite) && k.farbe.f.length === 4 && k.farbe.f.flat().every(x => x >= 0 && x <= 1), 'Werte des Kapitels: ' + k.form); assert.ok(k.t1 - k.t0 < 22 * bar, 'Kapitel zu lang'); if (i) { assert.ok(Math.abs(k.t0 - B.K[i - 1].t1) < 1e-6, 'Lücke'); assert.ok(k.form !== B.K[i - 1].form || k.typ === 'buildup', 'zweimal dieselbe Form'); } });
  for (let x = 0; x < t; x += 0.37) { const o = R.bild(B, x, 1 / 60, x, q % 2 ? 0.46 : 2.16, 1e5); for (const k in o) if (Array.isArray(o[k])) assert.ok(o[k].every(Number.isFinite), 'ungültiger Wert: ' + k + ' bei ' + x); }
  if (q < 12) { let v = null; for (let x = 0; x < Math.min(t, 120); x += 1 / 60) { const o = R.bild(B, x, 1 / 60, x, 0.46, 1e5).dreh; if (v) for (let c = 0; c < 3; c++) assert.ok(um(o[c] - v[c]) < 0.3, 'Drehung springt bei ' + x.toFixed(2) + ' s um ' + um(o[c] - v[c]).toFixed(2) + ', Show ' + q); v = o; } }
}
assert.strictEqual(formen.size, Object.keys(R.FORM).length, 'nicht jede Form kommt vor');

// 3) Auslosung: derselbe Track 400 Mal hintereinander. Kein Anfang gleicht den letzten sechs, Farbe und Hauptrolle wechseln auch
{
  const N = 60 * 200, D = { name: 'immer derselbe', dauer: 200, beatS: 0.4, beat0: 0, eins: 0, teile: [['intro', 0, 32], ['groove', 32, 64], ['break', 64, 83.2], ['buildup', 83.2, 96], ['drop', 96, 128], ['groove', 128, 180], ['outro', 180, 200]].map(([typ, t0, t1]) => ({ typ, t0, t1 })), aufbau: null, fps: 60, ch: 16, n: N, d: new Uint8Array(N * 16).fill(120), spN: N >> 1, kicks: new Float32Array(0), hats: new Float32Array(0) };
  let alt = []; const erste = new Set(), rollen = new Set(), toene = new Set();
  for (let i = 0; i < 400; i++) {
    const B = R.bauen(D, (i * 2654435761) >>> 0, alt), m = B.merke; assert.strictEqual(m.f, B.K[0].form); assert.ok(!alt.slice(0, 6).some(z => z.f === m.f), 'gleicher Anfang wie kürzlich: ' + m.f); assert.ok(!alt.slice(0, 3).some(z => z.d === m.d), 'gleiche Hauptrolle wie kürzlich: ' + m.d);
    if (alt[0]) { assert.ok(Math.abs(((m.h - alt[0].h) % 360 + 540) % 360 - 180) > 60, 'gleiche Farbe wie eben'); assert.ok(m.a !== 'silber' || alt[0].a !== 'silber', 'zweimal Silber'); assert.notStrictEqual(m.p, alt[0].p, 'gleicher Pinsel wie eben'); } erste.add(m.f); rollen.add(m.d); toene.add(B.K[0].farbe.name); assert.ok(B.K.some(k => k.typ === 'drop' && k.form === m.d)); alt = [m, ...alt].slice(0, 8);
  }
  assert.ok(erste.size >= 14, 'nur ' + erste.size + ' verschiedene Anfänge'); assert.ok(rollen.size >= 13, 'nur ' + rollen.size + ' Hauptrollen'); assert.ok(toene.size >= 10, 'nur ' + toene.size + ' Farben');
  // Ruhebild: vier Kapitel, jedes Mal andere
  const a = R.ruhe(1, []), b = R.ruhe(2, [a.merke]); assert.strictEqual(a.K.length, 4); assert.notStrictEqual(a.K[0].form, b.K[0].form);
}
// 4) Abschnitte gegen Kicks: Aufbau wie in Emmos Protokoll vom 02.01.2027 (Abschnitt „drop“ bei 15 s, gehört hat das Ohr den Drop bei 28 s). Der Knall gehört dahin, wo der Kick einsetzt
{
  const beat = 60 / 145, S = [['intro', 0], ['drop', 14.9], ['groove', 28.1], ['break', 81.1], ['drop', 107.6], ['break', 120.8], ['drop', 134.1], ['groove', 147.3]], N = 60 * 180;
  const track = (ab, drops) => { const K = []; for (let t = 1.66; t < 180; t += beat) if (t >= ab - 0.05 && !(t >= 81.05 && t < 107.55) && !(t >= 120.75 && t < 134.05)) K.push(t, 1);
    return { name: 'acid', dauer: 180, beatS: beat, beat0: 1.66, eins: 0, teile: S.map(([typ, t0], i) => ({ typ, t0, t1: i + 1 < S.length ? S[i + 1][1] : 180 })), aufbau: { drops: drops.map(t => ({ t, staerke: 0.7 })) }, fps: 60, ch: 16, n: N, d: new Uint8Array(N * 16).fill(90), spN: N >> 1, kicks: Float32Array.from(K), hats: new Float32Array(0) }; };
  const knalle = D => R.bauen(D, 5, []).drops.map(d => Math.round(d.t));
  assert.deepStrictEqual(knalle(track(28.1, [28.1, 107.6, 134.1])), [28, 108, 134], 'Drop ohne Kick darf nicht knallen'); assert.deepStrictEqual(knalle(track(28.1, [107.6, 134.1])), [28, 108, 134], 'Kick-Einsatz nach langer Pause ist ein Drop, auch wenn ihn sonst nichts meldet');
  assert.deepStrictEqual(knalle(track(14.9, [28.1, 107.6, 134.1])), [15, 28, 108, 134], 'gehörter Drop mitten im Groove fehlt'); assert.deepStrictEqual(knalle(track(14.9, [107.6, 134.1])), [15, 108, 134], 'Groove ohne gehörten Drop darf nicht knallen');
  const B = R.bauen(track(28.1, [28.1]), 5, []); assert.strictEqual(B.K.find(k => Math.abs(k.t0 - 14.9) < 0.1).typ, 'buildup'); const d = B.drops[0]; assert.ok(d.echt && Math.abs(d.von - 14.9) < 0.1, 'Aufbau vor dem ersten Drop fehlt');
}
console.log('welt.test.js: ok (' + skripte.length + ' Skripte, ' + kap + ' Kapitel geprüft)');
