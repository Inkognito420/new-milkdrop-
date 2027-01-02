// Prüft die Testseite „Neue Welt“ (welt/) ohne Browser: alle Dateien da, Regie mit 200 ausgedachten Tracks.
// Aufruf: node test/welt.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const W = path.join(__dirname, '..', 'welt'), html = fs.readFileSync(path.join(W, 'index.html'), 'utf8');

// 1) Jedes Skript der Seite gibt es, und die geliehenen Teile des Ohrs tragen die Build-Nummer der App (sonst liefert der Offline-Speicher alte Dateien)
const skripte = [...html.matchAll(/<script src="([^"?]+)(?:\?([^"]*))?"/g)].map(m => [m[1], m[2] || '']);
assert.ok(skripte.length >= 10, 'Skripte nicht gefunden');
const B = /var B=(\d+)/.exec(fs.readFileSync(path.join(W, '..', 'index.html'), 'utf8'))[1];
for (const [f, v] of skripte) { assert.ok(fs.existsSync(path.join(W, f)), 'fehlt: ' + f); if (f.startsWith('../js/')) assert.strictEqual(v, 'b=' + B, f + ' braucht ?b=' + B); else assert.ok(/^v=\d+$/.test(v), f + ' braucht ?v=Zahl (bei jeder Änderung hochzählen)'); }
for (const id of ['ton', 'schirm', 'datei', 'lade', 'los', 'spiel', 'weiter', 'mehr', 'kopie', 'kopie2', 'kopie3', 'panne', 'bt', 'streifen', 'kopf']) assert.ok(html.includes('id="' + id + '"'), 'Element fehlt: ' + id);

// 2) Regie: nie ungültige Werte, Kapitel lückenlos und nicht zu lang, direkt hintereinander nie dieselbe Form (außer in den Aufbau hinein), gleicher Track = gleiches Drehbuch
const R = require(path.join(W, 'regie.js')); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
const typ = ['intro', 'groove', 'break', 'buildup', 'drop', 'groove', 'break', 'drop', 'groove', 'outro'], formen = new Set(); let kap = 0;
for (let q = 0; q < 200; q++) {
  const bpm = 125 + 35 * r(), beatS = 60 / bpm, bar = 4 * beatS, beat0 = r() * 0.4, eins = Math.floor(r() * 4), T = []; let t = 0;
  for (let i = 0, n = 3 + Math.floor(r() * 8); i < n; i++) { const d = (i ? 0 : beat0 + eins * beatS) + bar * [1, 2, 4, 8, 16, 16, 32, 64][Math.floor(r() * 8)]; T.push({ typ: typ[i], t0: t, t1: t + d }); t += d; }
  const N = Math.ceil(t * 60) + 2, d = new Uint8Array(N * 16); for (let i = 0; i < d.length; i += 7) d[i] = r() * 255;
  const K = [], H = []; for (let x = beat0; x < t; x += beatS) { K.push(x, r()); H.push(x + beatS / 2, r(), r() * 2 - 1); }
  const D = { name: 'T' + q, dauer: t, bpm, beatS, beat0, eins, teile: T, aufbau: null, fps: 60, ch: 16, n: N, d, spN: N >> 1, kicks: Float32Array.from(K), hats: Float32Array.from(H) }, B = R.bauen(D);
  assert.deepStrictEqual(R.bauen(D).text, B.text, 'gleicher Track, anderes Drehbuch');
  B.K.forEach((k, i) => { kap++; formen.add(k.form); assert.ok(k.t1 - k.t0 < 22 * bar, 'Kapitel zu lang'); if (i) { assert.ok(Math.abs(k.t0 - B.K[i - 1].t1) < 1e-6, 'Lücke'); assert.ok(k.form !== B.K[i - 1].form || k.typ === 'buildup', 'zweimal dieselbe Form'); } });
  for (let x = 0; x < t; x += 0.37) { const o = R.bild(B, x, 1 / 60, x, q % 2 ? 0.46 : 2.16, 1e5); for (const k in o) if (Array.isArray(o[k])) assert.ok(o[k].every(Number.isFinite), 'ungültiger Wert: ' + k + ' bei ' + x); }
}
assert.strictEqual(formen.size, Object.keys(R.FORM).length, 'nicht jede Form kommt vor');
console.log('welt.test.js: ok (' + skripte.length + ' Skripte, ' + kap + ' Kapitel geprüft)');
