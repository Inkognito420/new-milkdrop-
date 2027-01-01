// new-milkdrop- · Teil 10b: Mix (ab Build 115). Zwei Presets werden zu einem neuen Bild gekreuzt (Knopf ab Build 128: das laufende Visual bleibt Anker).
// Alle Teile teilen sich einen gemeinsamen Bereich (wie vorher der eine große Block in index.html).
// Dieser Teil ändert window.__AM_STEP NICHT: bricht er ab, fehlt nur der Mix-Knopf, alles andere läuft weiter.
if (window.__AM_STEP !== 10) throw new Error('new-milkdrop-: Teil 10b (mix) nicht gestartet, ein früherer Teil ist abgebrochen');

// ===== Idee (Emmo, Build 114): neue Bilder aus zwei vorhandenen, wie die „mash“-Presets der Milkdrop-Szene =====
// Ein Milkdrop-Preset besteht aus Bausteinen. Der Mix nimmt
//   BEWEGUNG von Elternteil A: Grundwerte (Zoom, Drehen, Verschiebung, Wellen …), Formeln (init/frame/pixel) und den Warp-Shader,
//   LOOK von Elternteil B:     den Comp-Shader (wie das Bild „angemalt“ wird) und die Look-Grundwerte (MIX_LOOK_KEYS),
//   FORMEN (Shapes, Waves) von A oder B.
// q-Werte: Comp-Shader lesen oft q1..q32, die die Formeln ihres eigenen Presets setzen. Braucht B's Comp q-Werte, laufen B's Formeln mit
// (vor A's Formeln), die q-Werte, die B's Comp braucht, werden gesichert und nach A's Formeln zurückgeschrieben. Liest A's Warp oder
// A's Pixel-Formel dieselben q-Werte, passt das Paar nicht zusammen (wird gar nicht erst versucht).
// Jeder Mix wird vorher unsichtbar geprüft (kleiner zweiter Visualizer, 128×72): nicht schwarz, nicht weiß, bewegt sich, keine Fehler.
// Ein Mix mit Stern wird als Rezept gespeichert (nmd:mixe, nur Namen der Eltern und Formen-Seite) und beim Start neu gebaut.
const MIX_LOOK_KEYS = ['gammaadj', 'echo_zoom', 'echo_alpha', 'echo_orient', 'red_blue', 'brighten', 'darken', 'solarize', 'invert',
  'b1n', 'b2n', 'b3n', 'b1x', 'b2x', 'b3x', 'b1ed'];
const MIXCFG = {
  tries: 12,                   // so viele Paare höchstens pro Suche (Build 120: 8 → 12, in der Sandbox fand jede 12. Suche mit 12 Favoriten in 8 Versuchen nichts)
  w: 128, h: 72,               // Größe des Prüf-Visualizers
  frames: 40, perTick: 4,      // so viele Prüf-Bilder (je 1/30 s Musikzeit), so viele pro Bildschirm-Bild (verteilt die Arbeit)
  lumaMin: 16, lumaMax: 220,   // mittlere Helligkeit (0-255): darunter schwarz bzw. trüb, darüber zu hell. Build 119 nach Emmos Sternen (Bildbogen + Protokoll Build 117):
                               // gesternt bei Helligkeit 20, 24, 71, 210; nicht gesternt und fast weiß bei 227-234 (Build 118 hatte 205, das hätte den 210er verworfen)
  washLuma: 185, washStd: 35,  // Build 120 (zweiter Bildbogen vom iPhone): blass = hell UND wenig Kontrast (Streuung der Helligkeit über das Bild).
                               // Gemessen an Emmos Bildbögen (Helligkeit/Kontrast): verworfen gehörten 220/30, 215/20, 213/26, 242/7, 229/32; gut waren z. B. 97/38, 70/76
  flatStd: 15, flatSat: 12,
  flatAny: 10,                 // Build 121: flach = kaum Kontrast, auch wenn farbig (dritter Bildbogen: „cartune × splatter effects“ war nur eine Farbfläche, Kontrast 3-7, Farbe 34-186)    // grau = kaum Kontrast UND kaum Farbe (gemessen 86/4 bzw. 89/14 bei Farbigkeit 0-10); dunkel, aber farbig (26/12, Farbigkeit 44) bleibt
  moveMin: 5,                  // mittlere Änderung zwischen Bild 20 und 40 (0-255): darunter steht das Bild. Build 119: 0,4 → 5 (gesternt bei Bewegung 15-74,
                               // die fast stehenden mit 0,5 und 4 sahen im Bildbogen wie ein Standbild aus)
  blend: 2,                    // Überblenden zum Mix in Sekunden
  share: 0.35,                 // Auto-Mix (Build 118): so viele automatische Bildwechsel (Abschnitt, Phrase, Zeit) werden ein frischer Mix (Build 126: fest, kein Regler mehr)
  prepEveryMs: 3000,           // so oft wird nachgesehen, ob ein Mix vorbereitet werden muss
  prepAfterSwitchMs: 3500      // ... aber erst so lange nach einem Bildwechsel (Überblenden ist dann durch, das Prüfen stört nichts)
};
const MIX = { bad: new Set(), recipes: [], busy: false, viz: null, vizFail: false, ready: null, share: MIXCFG.share, st: { made: 0, rejected: 0, auto: 0, why: {} } };
const isMix = n => typeof n === 'string' && n.indexOf('Mix · ') === 0;
const isOwn = n => EIGEN.has(n) || !!(presets[n] && (presets[n].lens || presets[n].bk));   // eigene Visuals, ihre Linsen-Varianten (129) und Baukasten-Visuals (130): nie Mix-Eltern
const mixQs = s => { const o = new Set(); String(s || '').replace(/\bq(\d+)\b/g, (m, d) => { o.add(+d); return m; }); return o; };
const mixShort = n => { const s = String(n).replace(/^[_$\s]+/, '').split(/ - | · /).pop().replace(/\s*[\[(].*$/, '').trim() || String(n); return s.length > 22 ? s.slice(0, 21) + '…' : s; };
const mixFormsQ = p => [].concat(p.shapes || [], p.waves || []).filter(x => x && x.baseVals && x.baseVals.enabled !== 0)
  .map(x => (x.init_eqs_str || '') + (x.frame_eqs_str || '') + (x.point_eqs_str || '')).join(';');

// Ein Kind bauen. r = { a, b, f } (f: 'a' oder 'b' = woher die Formen kommen). Gibt null zurück, wenn das Paar nicht passt.
function mixBuild(r) {
  if (r && r.f === 'plus') return plusBuild(r);                    // Build 129: „Formen dazu“ (unten)
  const A = presets[r.a], B = presets[r.b];
  if (!A || !B || r.a === r.b || isMix(r.a) || isMix(r.b) || isOwn(r.a) || isOwn(r.b)) return null;   // Build 126: eigene Visuals zeichnen ihr Bild ganz im Comp, als Mix-Partner taugen sie nicht
  if (!B.comp) return null;                                         // ohne eigenen Look bringt B nichts mit
  const need = mixQs(B.comp), aUse = mixQs((A.warp || '') + ';' + (A.pixel_eqs_str || ''));
  for (const q of need) if (aUse.has(q)) return null;               // A und B brauchen dieselben q-Werte: passt nicht zusammen
  const withB = need.size > 0;
  let f = r.f === 'b' ? 'b' : 'a';
  if (f === 'b' && !withB && mixQs(mixFormsQ(B)).size) f = 'a';     // B's Formen brauchen B's q-Werte, die laufen aber nicht mit
  const qs = [...need], save = qs.map(q => 'a._mixq' + q + '=a.q' + q + ';').join(''), back = qs.map(q => 'a.q' + q + '=a._mixq' + q + ';').join('');
  const look = {}; for (const k of MIX_LOOK_KEYS) if (B.baseVals && k in B.baseVals) look[k] = B.baseVals[k];
  const F = f === 'b' ? B : A;
  return {
    baseVals: Object.assign({}, A.baseVals || {}, look),
    init_eqs_str: (withB ? (B.init_eqs_str || '') + ';\n' : '') + (A.init_eqs_str || ''),
    frame_eqs_str: withB ? (B.frame_eqs_str || '') + ';\n' + save + '\n' + (A.frame_eqs_str || '') + ';\n' + back : (A.frame_eqs_str || ''),
    pixel_eqs_str: A.pixel_eqs_str || '',
    warp: A.warp || '', comp: B.comp,
    shapes: (F.shapes || []).map(x => Object.assign({}, x)), waves: (F.waves || []).map(x => Object.assign({}, x)),
    mix: { a: r.a, b: r.b, f }
  };
}
function mixName(r) {
  const base = 'Mix · ' + mixShort(r.a) + (r.f === 'plus' ? ' + ' : ' × ') + mixShort(r.b);
  for (let i = 1; i < 99; i++) { const n = i === 1 ? base : base + ' ' + i; const p = presets[n]; if (!p || (p.mix && p.mix.a === r.a && p.mix.b === r.b && p.mix.f === r.f) || (r.f === 'plus' && !favs.has(n))) return n; }
  return base + ' ' + Date.now();
}
// Eltern: Favoriten (Milkdrop-Presets, keine eigenen Shader, keine Mixe). Zu wenige Sterne: alle brauchbaren Presets.
function mixParents() {
  const ok = n => presets[n] && !isOwn(n) && !isMix(n) && usable(n);
  const fav = [...favs].filter(ok);
  return fav.length >= 2 ? { pool: fav, fav: true } : { pool: names.filter(ok), fav: false };
}

// ===== Prüfen: kleiner zweiter Visualizer, unsichtbar =====
function mixViz() {
  if (MIX.viz || MIX.vizFail) return MIX.viz;
  try {
    const c = document.createElement('canvas'); c.width = MIXCFG.w; c.height = MIXCFG.h;
    MIX.viz = BC.createVisualizer(ctx, c, { width: MIXCFG.w, height: MIXCFG.h, pixelRatio: 1, textureRatio: 1 });
    MIX.viz.connectAudio(delayNode);
    try { if (window.ACID_IMAGES) MIX.viz.loadExtraImages(window.ACID_IMAGES); } catch (e) {}
    if (!(MIX.viz.renderer && MIX.viz.renderer.gl)) { MIX.viz = null; MIX.vizFail = true; }
  } catch (e) { MIX.viz = null; MIX.vizFail = true; err('Mix: Prüf-Grafik startet nicht (' + (e && e.message || e) + '), Mixe laufen ungeprüft'); }
  return MIX.viz;
}
// Bewertung eines Prüfbilds: '' = gut, sonst der Grund (Helligkeit, Kontrast = Streuung der Helligkeit, Farbe = max-min je Punkt, Bewegung; alles 0-255)
function mixJudge(l, sd, sat, d) {
  const C = MIXCFG;
  return l < C.lumaMin ? 'schwarz' : l > C.lumaMax ? 'weiß' : d < C.moveMin ? 'steht' : (l >= C.washLuma && sd < C.washStd) ? 'blass' : (sd < C.flatStd && sat < C.flatSat) ? 'grau' : sd < C.flatAny ? 'flach' : '';
}
const mixTick = () => new Promise(res => requestAnimationFrame(() => res()));
async function mixCheck(p, keepPx) {                                // keepPx (Build 129): das letzte Prüfbild mitgeben (Linsen-Vergleich)
  const V = mixViz(); if (!V) return { ok: true, skip: true };
  const gl = V.renderer.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4 * W * H);
  const read = () => { gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.slice(); };
  let f20 = null, f40 = null, h0 = performance.now(), hMax = 0;      // Build 125: wie lange die Prüfung die Seite am Stück anhält (Laden + je perTick Prüfbilder)
  const held = () => { const ms = performance.now() - h0; if (ms > hMax) hMax = ms; };
  try {
    V.loadPreset(p, 0);
    for (let i = 1; i <= MIXCFG.frames; i++) {
      V.render({ elapsedTime: 1 / 30 });
      if (i === 20) f20 = read(); else if (i === MIXCFG.frames) f40 = read();
      if (i % MIXCFG.perTick === 0) { held(); await mixTick(); h0 = performance.now(); }
    }
  } catch (e) { return { ok: false, why: 'Fehler' }; }
  held(); { const S = MIX.st; S.chkN = (S.chkN || 0) + 1; S.chkSum = (S.chkSum || 0) + hMax; if (hMax > (S.chkMax || 0)) S.chkMax = hMax; }
  let l = 0, l2 = 0, d = 0, sat = 0; const n = W * H;
  for (let i = 0; i < px.length; i += 4) {
    const r = f40[i], g = f40[i + 1], b = f40[i + 2], y = 0.3 * r + 0.59 * g + 0.11 * b;
    l += y; l2 += y * y; sat += Math.max(r, g, b) - Math.min(r, g, b);
    d += Math.abs(r - f20[i]) + Math.abs(g - f20[i + 1]) + Math.abs(b - f20[i + 2]);
  }
  l /= n; d /= 3 * n; sat /= n; const sd = Math.sqrt(Math.max(0, l2 / n - l * l));
  const out = { luma: +l.toFixed(1), move: +d.toFixed(2), kontrast: +sd.toFixed(1), farbe: +sat.toFixed(1) };
  out.why = mixJudge(l, sd, sat, d); out.ok = !out.why;
  if (keepPx) out.px = f40;
  return out;
}

// ===== Paar suchen und prüfen (für Knopf und Auto-Mix) =====
// Ein Rezept bauen und prüfen. Gibt { r, p, c } zurück oder null (dann ist die Paarung bis zum Neuladen gesperrt).
async function mixTry(r, tag) {
  const key = r.a + '|' + r.b;
  if (MIX.bad.has(key)) return null;                                // Build 120: schon einmal durchgefallen (bis zum Neuladen gemerkt)
  const p = mixBuild(r);
  if (!p) { MIX.bad.add(key); MIX.st.why.passt = (MIX.st.why.passt || 0) + 1; return null; }
  const c = await mixCheck(p);
  if (c.ok && !c.skip) {                                            // Build 129 (Emmo: „ab und zu sind die Kombinationen einfach tot“): Lebendigkeit gegen die Eltern
    const ma = await mixMove(r.a), mb = await mixMove(r.b);
    if (ma >= 0 && mb >= 0 && c.move < LIVE.share * (ma + mb) / 2) { c.ok = false; c.why = 'tot'; c.eltern = +((ma + mb) / 2).toFixed(1); }
  }
  if (!c.ok) { MIX.bad.add(key); MIX.st.rejected++; MIX.st.why[c.why] = (MIX.st.why[c.why] || 0) + 1; rea(tag + ' verworfen (' + c.why + (c.luma !== undefined ? ', Helligkeit ' + c.luma + ', Kontrast ' + c.kontrast + ', Farbe ' + c.farbe + ', Bewegung ' + c.move + (c.eltern !== undefined ? ' statt Ø ' + c.eltern + ' bei den Eltern' : '') : '') + '): ' + r.a + ' × ' + r.b); return null; }
  return { r, p, c };
}
async function mixFind(tag) {
  const P = mixParents();
  if (P.pool.length < 2) { rea('Mix: zu wenige Presets'); return null; }
  for (let t = 0; t < MIXCFG.tries; t++) {
    const a = P.pool[Math.floor(Math.random() * P.pool.length)], b = P.pool[Math.floor(Math.random() * P.pool.length)];
    const m = await mixTry({ a, b, f: Math.random() < 0.5 ? 'a' : 'b' }, tag);
    if (m) { m.fav = P.fav; return m; }
  }
  rea(tag + ': in ' + MIXCFG.tries + ' Versuchen kein passendes Paar gefunden');
  return null;
}

// ===== Build 129 (Emmo, Punkt 2): Lebendigkeit =====
// Ein Mix darf sich nicht deutlich weniger bewegen als seine Eltern: Bewegung (mittlere Änderung zwischen Prüfbild 20 und 40, 0-255) mindestens
// LIVE.share × Durchschnitt der Eltern. Die Bewegung eines Presets wird je Sitzung gemerkt (LIVE.cacheMs), damit nicht jedes Mal alles neu gezeichnet wird.
// Vorher (Build 115-128) galt nur die feste Grenze moveMin 5: Mixe, die viel ruhiger waren als ihre Eltern, kamen durch.
const LIVE = { share: 0.5, cacheMs: 120000 };
const MOVE_CACHE = {};
async function mixMove(n) {
  const k = MOVE_CACHE[n];
  if (k && performance.now() - k.t < LIVE.cacheMs) return k.move;
  if (!presets[n]) return -1;
  const c = await mixCheck(presets[n]);
  if (c.skip || c.why === 'Fehler') return -1;
  MOVE_CACHE[n] = { t: performance.now(), move: c.move };
  return c.move;
}

// ===== Build 129 (Emmo, Punkt 1): Mix-Knopf = „Formen dazu“ =====
// Emmo zum Mix aus Build 128 (Hälfte getauscht): „ab und zu sind die Kombinationen einfach tot, es überlagert sich schlecht, anders als erwartet“.
// Jetzt bleibt das laufende Visual KOMPLETT (Bewegung, Formeln, Warp, Comp, Farben). Der Partner bringt nur seine Formen mit (Shapes und Waves),
// und zwar nur solche, die keine q-Werte brauchen (die laufen für sich; gezählt: 144 von 367 Presets haben welche). Sie kommen in freie Plätze
// (Milkdrop hat je 4), die Formen des Visuals bleiben. Gezeichnet werden sie wie eigene Formen: mit der Spur und dem Look des Visuals.
// Nochmal drücken = andere Formen (Grundlage bleibt das Visual ohne die vorigen Formen). Rezept { a, b, f: 'plus' } wie jeder Mix (Stern = behalten).
// Prüfung gegen das Visual ohne Formen: nicht dunkler (PLUS.dark), sichtbar anders (mittlere Änderung ab PLUS.diffMin), nicht toter (LIVE).
const PLUS = { dark: 0.6, diffMin: 2, diffLuma: 4, favShare: 0.6 };
const formOn = x => !!(x && x.baseVals && x.baseVals.enabled);
const formFree = x => formOn(x) && mixQs((x.init_eqs_str || '') + (x.frame_eqs_str || '') + (x.point_eqs_str || '')).size === 0;
const hasFreeForms = n => { const p = presets[n]; return !!p && [].concat(p.shapes || [], p.waves || []).some(formFree); };
function plusBuild(r) {
  const A = presets[r.a], B = presets[r.b];
  if (!A || !B || r.a === r.b || isOwn(r.a) || isOwn(r.b) || isMix(r.b) || (A.mix && A.mix.f === 'plus')) return null;
  const put = (mine, theirs) => {
    const out = (mine || []).map(x => Object.assign({}, x));
    const give = (theirs || []).filter(formFree).map(x => Object.assign({}, x, { baseVals: Object.assign({}, x.baseVals) }));
    let n = 0; for (let i = 0; i < out.length && give.length; i++) if (!formOn(out[i])) { out[i] = give.shift(); n++; }
    return [out, n];
  };
  const [shapes, ns] = put(A.shapes, B.shapes), [waves, nw] = put(A.waves, B.waves);
  if (!ns && !nw) return null;
  return Object.assign({}, A, { baseVals: Object.assign({}, A.baseVals || {}), shapes, waves, mix: { a: r.a, b: r.b, f: 'plus', formen: ns + nw } });
}
function plusDiff(a, b) { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (3 * a.length / 4); }
async function plusFind(base, from, tag) {
  const prev = presets[from] && presets[from].mix && presets[from].mix.f === 'plus' ? presets[from].mix.b : '';
  const ok = x => x !== base && x !== prev && presets[x] && !isOwn(x) && !isMix(x) && usable(x) && hasFreeForms(x) && !MIX.bad.has(base + '|' + x);
  const fav = [...favs].filter(ok), all = names.filter(ok);
  if (!all.length) { rea(tag + ': kein Preset mit passenden Formen übrig'); return null; }
  const b0 = await mixCheck(presets[base], true);                  // das Visual selbst, zum Vergleichen
  for (let t = 0; t < MIXCFG.tries; t++) {
    const pool = fav.length && Math.random() < PLUS.favShare ? fav : all;
    const x = pool[Math.floor(Math.random() * pool.length)], r = { a: base, b: x, f: 'plus' }, p = plusBuild(r);
    if (!p) { MIX.bad.add(base + '|' + x); continue; }
    if (b0.skip) return { r, p, c: { ok: true, skip: true } };
    const c = await mixCheck(p, true);
    const d = b0.px && c.px ? plusDiff(c.px, b0.px) : 99; delete c.px;
    c.base = b0.luma; c.diff = +d.toFixed(1); c.baseMove = b0.move;
    c.why = c.why === 'Fehler' ? 'Fehler' : c.luma < Math.max(3, PLUS.dark * b0.luma) ? 'dunkler' : c.move < LIVE.share * b0.move ? 'tot'
      : (b0.luma >= PLUS.diffLuma && d < PLUS.diffMin) ? 'Formen kaum zu sehen' : '';
    c.ok = !c.why;
    if (!c.ok) { MIX.bad.add(base + '|' + x); MIX.st.rejected++; MIX.st.why[c.why] = (MIX.st.why[c.why] || 0) + 1; rea(tag + ' verworfen (' + c.why + ', Helligkeit ' + c.luma + ' statt ' + c.base + ', Bewegung ' + c.move + ' statt ' + c.baseMove + ', Änderung ' + c.diff + '): Formen von „' + x + '“'); continue; }
    return { r, p, c };
  }
  rea(tag + ': in ' + MIXCFG.tries + ' Versuchen keine passenden Formen für „' + base + '“ gefunden');
  return null;
}

// Einen gefundenen Mix zeigen
function mixShow(m, blend, why, tag) {
  const n = mixName(m.r); presets[n] = m.p; tunedCache.delete(n);
  if (!loadByName(n, blend, true, why)) { MIX.st.why.laden = (MIX.st.why.laden || 0) + 1; return false; }
  MIX.st.made++;
  if (m.p.mix.f === 'plus') { erg(tag + ': ' + n + ' · „' + m.r.a + '“ bleibt ganz, ' + m.p.mix.formen + ' Formen von „' + m.r.b + '“ dazu' + (m.c.skip ? ' · ungeprüft' : ' · geprüft (Helligkeit ' + m.c.luma + ' statt ' + m.c.base + ', Bewegung ' + m.c.move + ' statt ' + m.c.baseMove + ', Änderung ' + m.c.diff + ')')); return true; }
  erg(tag + ': ' + n + ' · Bewegung „' + m.r.a + '“, Look „' + m.r.b + '“, Formen von ' + (m.p.mix.f === 'a' ? 'Bewegung' : 'Look') + (m.c.skip ? ' · ungeprüft' : ' · geprüft (Helligkeit ' + m.c.luma + ', Kontrast ' + m.c.kontrast + ', Farbe ' + m.c.farbe + ', Bewegung ' + m.c.move + ')') + (m.fav ? '' : ' · Eltern zufällig (weniger als 2 Favoriten)'));
  return true;
}
// Vorbereiten: ein geprüfter Mix liegt bereit, damit der nächste Wechsel (z. B. der Drop) ohne Wartezeit genau auf dem Takt kommt
async function mixPrepare() {
  if (MIX.busy || MIX.ready || !viz) return;
  MIX.busy = true;
  try { const m = await mixFind('Auto-Mix'); if (m) MIX.ready = m; }
  finally { MIX.busy = false; }
}
setInterval(() => {
  const playing = micOn || (curFile && !audio.paused);
  if (MIX.share > 0 && playing && !frozen && document.visibilityState === 'visible' && performance.now() - lastSwitch > MIXCFG.prepAfterSwitchMs) mixPrepare();
}, MIXCFG.prepEveryMs);
// Auto-Mix: aus nextPreset (js/08) für automatische Wechsel. true = ein Mix wurde gezeigt.
function mixAuto(blend, why) {
  if (!auto || MIX.share <= 0 || !MIX.ready || 'stf'.indexOf(why) < 0 || Math.random() >= MIX.share) return false;
  const m = MIX.ready; MIX.ready = null;
  if (!mixShow(m, blend, why, 'Auto-Mix · ' + sectionKey())) return false;
  MIX.st.auto++; return true;
}
window.mixAuto = mixAuto;

// ===== Build 129 (Emmo, A + B): Mix bei eigenen Visuals = neue Variante + zufällige Linse =====
// Eigene Visuals lassen sich nicht kreuzen (sie malen alles im Comp, der Warp ist schwarz). Stattdessen:
//   A Variante: die Zufallswerte (rand_preset, im Shader u_v, u_w, u_hue) werden fest neu gewürfelt: andere Farben, Anordnung, Muster-Tempo.
//   B Linse:    die Bildkoordinaten laufen durch eine zufällige Linse (Kaleidoskop, Spiegel, Kacheln, Fischauge, Wirbel, Pixel, Drehung).
//               Eingesetzt am Bildpunkt selbst (gl_FragCoord, darüber auch eiUvc() aus eigene-visuals.js) und für uv (Spur aus dem Warp, Blur-Bilder). Nur im Comp:
//               der Warp (Rückkopplung) bleibt unverändert, die Spur erscheint durch die Linse. Kostet nur ein paar Rechenschritte pro Punkt.
// Das Ergebnis ist ein eigenes Preset „<Visual> + <Linse>“ mit p.lens = { base, lens, seed }. Stern = Rezept (nmd:linsen), nach dem Neustart gleich.
// Geprüft wird wie beim Mix im kleinen Prüf-Visualizer, aber relativ: die Linse darf das Bild nicht deutlich dunkler machen als das Visual ohne Linse
// (eigene Visuals sind oft dunkel, die festen Mix-Grenzen würden sie verwerfen). Passt keine Linse, kommt nur die neue Variante.
const EIUVC = window.BK.EIUVC, LENS = window.BK.LINSEN;              // Build 130: Linsen stehen im Baukasten (baukasten.js), hier dieselben
const LENSCFG = { tries: 4, darkShare: 0.5, darkMin: 3, diffMin: 2, diffLuma: 4 };
// tries: so viele Linsen höchstens pro Druck; darkShare/darkMin: mit Linse mindestens halb so hell wie ohne (und über 3 von 255);
// diffMin: mittlere Änderung gegenüber ohne Linse (0-255), sonst sieht man die Linse nicht (gemessen: das Phrasen-Mandala ist am Phrasenanfang
// rund, Drehen und Spiegeln ändern dort nichts); gilt nur, wenn das Bild ohne Linse überhaupt Inhalt hat (Helligkeit ab diffLuma).
const lensSeed = () => [0, 0, 0, 0].map(() => +Math.random().toFixed(4));
function lensBuild(r) {
  const B = presets[r.base];
  if (!B || !EIGEN.has(r.base) || !Array.isArray(r.seed) || r.seed.length !== 4 || !r.seed.every(x => isFinite(+x))) return null;
  const v = 'vec4(' + r.seed.map(x => (+x).toFixed(4)).join(', ') + ')';
  let comp = String(B.comp || '').split('rand_preset').join(v);
  const warp = String(B.warp || '').split('rand_preset').join(v);
  if (r.lens) {
    if (!LENS[r.lens] || comp.indexOf(EIUVC) < 0 || !/shader_body\s*\{/.test(comp)) return null;
    // Jeder Bildpunkt (gl_FragCoord.xy, auch in eiUvc() und z. B. der Lichtwand) und uv laufen durch die Linse
    comp = comp.replace(EIUVC, '@@NMDLINSE@@' + EIUVC).split('gl_FragCoord.xy').join('nmdFC()').replace('@@NMDLINSE@@',
      'vec2 nmdLens(vec2 c) { ' + LENS[r.lens] + ' }\n' +
      'vec2 nmdFC() { return nmdLens((gl_FragCoord.xy - 0.5 * u_res) / u_res.y) * u_res.y + 0.5 * u_res; }\n' +
      'vec2 nmdLensUv(vec2 t) { float as = u_res.x / u_res.y; vec2 c = nmdLens(vec2((t.x - 0.5) * as, 0.5 - t.y)); return vec2(c.x / as + 0.5, 0.5 - c.y); }\n')
      .replace(/shader_body\s*\{/, 'shader_body {\n  uv = nmdLensUv(uv);');
  }
  return Object.assign({}, B, { comp, warp, baseVals: Object.assign({}, B.baseVals || {}),
    shapes: (B.shapes || []).map(x => Object.assign({}, x)), waves: (B.waves || []).map(x => Object.assign({}, x)),
    lens: { base: r.base, lens: r.lens || '', seed: r.seed.map(x => +x) } });
}
function lensName(r) {
  const base = r.base + ' + ' + (r.lens || 'Variante');
  for (let i = 1; i < 99; i++) {
    const n = i === 1 ? base : base + ' ' + i, p = presets[n];
    if (!p || !favs.has(n) || (p.lens && p.lens.seed.join() === r.seed.join())) return n;   // ohne Stern wird die alte Fassung ersetzt
  }
  return base + ' ' + Date.now();
}
async function lensCheck(p, base) {
  const b = await mixCheck(lensBuild({ base, lens: '', seed: p.lens.seed }), true);   // dieselbe Variante ohne Linse
  if (b.skip) return b;
  const c = await mixCheck(p, true);
  if (c.why === 'Fehler') return c;
  let d = 0; if (b.px && c.px) { for (let i = 0; i < c.px.length; i += 4) d += Math.abs(c.px[i] - b.px[i]) + Math.abs(c.px[i + 1] - b.px[i + 1]) + Math.abs(c.px[i + 2] - b.px[i + 2]); d /= 3 * c.px.length / 4; }
  c.base = b.luma; c.diff = +d.toFixed(1); delete c.px;
  c.why = c.luma < Math.max(LENSCFG.darkMin, LENSCFG.darkShare * b.luma) ? 'dunkler' : (b.luma >= LENSCFG.diffLuma && d < LENSCFG.diffMin) ? 'kaum anders' : '';
  c.ok = !c.why;
  return c;
}
async function lensFind(base, from, tag) {
  const cur = presets[from] && presets[from].lens ? presets[from].lens.lens : '';
  const keys = Object.keys(LENS).filter(k => k !== cur);
  for (let t = 0; t < LENSCFG.tries && keys.length; t++) {
    const lens = keys.splice(Math.floor(Math.random() * keys.length), 1)[0];
    const r = { base, lens, seed: lensSeed() }, p = lensBuild(r);
    if (!p) { rea(tag + ': Linse „' + lens + '“ passt nicht zu „' + base + '“'); continue; }
    const c = await lensCheck(p, base);
    if (!c.ok) { MIX.st.why.linse = (MIX.st.why.linse || 0) + 1; rea(tag + ': Linse „' + lens + '“ verworfen (' + c.why + ', Helligkeit ' + c.luma + ' statt ' + c.base + ', Änderung ' + c.diff + ')'); continue; }
    return { r, p, c };
  }
  const r = { base, lens: '', seed: lensSeed() };                   // keine Linse passt: nur eine neue Variante
  return { r, p: lensBuild(r), c: { ok: true, nurVariante: true } };
}
function lensShow(m, tag) {
  if (!m || !m.p) return false;
  const n = lensName(m.r); presets[n] = m.p; tunedCache.delete(n);
  if (!loadByName(n, MIXCFG.blend, true, 'm')) { MIX.st.why.laden = (MIX.st.why.laden || 0) + 1; return false; }
  MIX.st.lens = (MIX.st.lens || 0) + 1;
  erg(tag + ': ' + n + ' · neue Variante (' + m.r.seed.join(', ') + ')' + (m.r.lens ? ', Linse „' + m.r.lens + '“' : ', ohne Linse (keine passte)') +
    (m.c.skip ? ' · ungeprüft' : m.c.nurVariante ? '' : ' · geprüft (Helligkeit ' + m.c.luma + ', ohne Linse ' + m.c.base + ', Änderung ' + m.c.diff + ')'));
  if (window.toast) toast(m.r.lens ? 'Neue Variante mit Linse: ' + m.r.lens : 'Neue Variante', 2600);
  return true;
}
// ===== Build 130 (Emmo: Baukasten): Mix auf einem Baukasten-Visual = „Geschwister“ =====
// Visuals aus Bausteinen (p.bk, baukasten.js) tauschen beim Mix 1 oder 2 Bausteine gegen andere: Farbe (35 %), Raum (30 %, die Linsen),
// Licht (20 %), Form (15 %), dazu eine neue Variante (Zufallswerte). Geprüft gegen das laufende Visual wie „Formen dazu“: nicht dunkler (50 %),
// nicht toter (LIVE), sichtbar anders (Änderung ab 2). Bis 6 Versuche, sonst nur eine neue Variante. Name „Bau · Form · Farbe · Raum · Licht“.
const BKCFG = { tries: 6, slots: [['farbe', 0.35], ['raum', 0.30], ['licht', 0.20], ['form', 0.15]], dark: 0.5, diffMin: 2, diffLuma: 4 };
const BK_TAB = { form: window.BK.FORM, farbe: window.BK.FARBE, raum: window.BK.RAUM, licht: window.BK.LICHT };
const BK_WORT = { form: 'Form', farbe: 'Farbe', raum: 'Raum', licht: 'Licht' };
function bkSlots() {
  const pool = BKCFG.slots.slice(), out = [], n = Math.random() < 0.5 ? 1 : 2;
  while (out.length < n && pool.length) {
    let x = Math.random() * pool.reduce((a, q) => a + q[1], 0), i = 0;
    while (i < pool.length - 1 && (x -= pool[i][1]) > 0) i++;
    out.push(pool.splice(i, 1)[0][0]);
  }
  return out;
}
function bkMutate(cur) {
  const r = { form: cur.form, farbe: cur.farbe, raum: cur.raum || 'normal', licht: cur.licht, seed: lensSeed() }, changed = [];
  for (const k of bkSlots()) { const opts = Object.keys(BK_TAB[k]).filter(v => v !== r[k]); if (!opts.length) continue; r[k] = opts[Math.floor(Math.random() * opts.length)]; changed.push(k); }
  return { r, changed };
}
const bkWas = (k, v) => BK_WORT[k] + ' ' + BK_TAB[k][v].name;
function bkName(r) {
  const base = window.BK.name(r);
  for (let i = 1; i < 99; i++) {
    const n = i === 1 ? base : base + ' ' + i, p = presets[n];
    if (!p || !favs.has(n) || (p.bk && p.bk.seed && p.bk.seed.join() === r.seed.join())) return n;   // ohne Stern wird die alte Fassung ersetzt
  }
  return base + ' ' + Date.now();
}
async function bkFind(from, tag) {
  const cur = presets[from].bk, b0 = await mixCheck(presets[from], true);
  for (let t = 0; t < BKCFG.tries; t++) {
    const { r, changed } = bkMutate(cur), p = window.BK.visual(r);
    if (!p || !changed.length) continue;
    if (b0.skip) return { r, p, changed, c: { ok: true, skip: true } };
    const c = await mixCheck(p, true);
    const d = b0.px && c.px ? plusDiff(c.px, b0.px) : 99; delete c.px;
    c.base = b0.luma; c.baseMove = b0.move; c.diff = +d.toFixed(1);
    c.why = c.why === 'Fehler' ? 'Fehler' : c.luma < Math.max(3, BKCFG.dark * b0.luma) ? 'dunkler' : c.move < LIVE.share * b0.move ? 'tot'
      : (b0.luma >= BKCFG.diffLuma && d < BKCFG.diffMin) ? 'kaum anders' : '';
    c.ok = !c.why;
    if (!c.ok) { MIX.st.why['bau-' + c.why] = (MIX.st.why['bau-' + c.why] || 0) + 1; rea(tag + ' verworfen (' + c.why + ', Helligkeit ' + c.luma + ' statt ' + c.base + ', Bewegung ' + c.move + ' statt ' + c.baseMove + ', Änderung ' + c.diff + '): ' + changed.map(k => bkWas(k, r[k])).join(', ')); continue; }
    return { r, p, changed, c };
  }
  const r = { form: cur.form, farbe: cur.farbe, raum: cur.raum || 'normal', licht: cur.licht, seed: lensSeed() };   // nichts passte: nur neue Variante
  return { r, p: window.BK.visual(r), changed: [], c: { ok: true, nurVariante: true } };
}
function bkShow(m, tag) {
  if (!m || !m.p) return false;
  const n = bkName(m.r); presets[n] = m.p; tunedCache.delete(n);
  if (!loadByName(n, MIXCFG.blend, true, 'm')) { MIX.st.why.laden = (MIX.st.why.laden || 0) + 1; return false; }
  MIX.st.bau = (MIX.st.bau || 0) + 1;
  const was = m.changed.map(k => bkWas(k, m.r[k]));
  erg(tag + ': ' + n + (was.length ? ' · getauscht: ' + was.join(', ') : ' · nur neue Variante (kein Tausch passte)') + ' · Variante ' + m.r.seed.join(', ') +
    (m.c.skip ? ' · ungeprüft' : m.c.nurVariante ? '' : ' · geprüft (Helligkeit ' + m.c.luma + ' statt ' + m.c.base + ', Bewegung ' + m.c.move + ' statt ' + m.c.baseMove + ', Änderung ' + m.c.diff + ')'));
  if (window.toast) toast(was.length ? 'Neu gebaut: ' + was.join(', ') : 'Neue Variante', 2600);
  return true;
}
// Rezepte: Baukasten-Visuals mit Stern bleiben (nmd:baukasten: Name und Rezept mit Zufallswerten)
const bkKeep = () => { const keep = []; for (const n of favs) { const p = presets[n]; if (p && p.bk && !p.lens && !EIGEN.has(n)) keep.push({ n, bk: p.bk }); } return keep; };
const bkSave = () => store.set('baukasten', bkKeep());
{ const saved = store.get('baukasten', []); let ok = 0, lost = 0;
  if (Array.isArray(saved)) for (const x of saved) {
    if (!x || typeof x.n !== 'string' || !x.bk || typeof x.bk !== 'object') continue;
    const p = window.BK.visual(x.bk); if (p) { presets[x.n] = p; ok++; } else { lost++; favs.delete(x.n); }
  }
  if (ok || lost) rea('Baukasten-Visuals mit Stern: ' + ok + ' gebaut' + (lost ? ', ' + lost + ' mit unbekanntem Baustein (entfernt)' : '')); }
$('fav').addEventListener('click', () => { if ((presets[curName] && presets[curName].bk && !EIGEN.has(curName)) || store.get('baukasten', []).some(x => x && !favs.has(x.n))) bkSave(); });

// Rezepte: Varianten mit Stern bleiben (nmd:linsen, nur Name, Visual, Linse und die vier Zufallswerte)
const lensKeep = () => { const keep = []; for (const n of favs) { const p = presets[n]; if (p && p.lens) keep.push({ n, base: p.lens.base, lens: p.lens.lens, seed: p.lens.seed }); } return keep; };
const lensSave = () => store.set('linsen', lensKeep());
{ const saved = store.get('linsen', []); let ok = 0, lost = 0;
  if (Array.isArray(saved)) for (const r of saved) {
    if (!r || typeof r.n !== 'string' || typeof r.base !== 'string') continue;
    const p = lensBuild({ base: r.base, lens: typeof r.lens === 'string' ? r.lens : '', seed: r.seed });
    if (p) { presets[r.n] = p; ok++; } else { lost++; favs.delete(r.n); }
  }
  if (ok || lost) rea('Varianten mit Stern: ' + ok + ' gebaut' + (lost ? ', ' + lost + ' ohne Visual (entfernt)' : '')); }
$('fav').addEventListener('click', () => { if ((presets[curName] && presets[curName].lens) || store.get('linsen', []).some(r => r && !favs.has(r.n))) lensSave(); });

// ===== Knopf „Mix“ und Zwei-Finger-Tipp: das laufende Visual erweitern (Build 129: Formen dazu; eigene Visuals: Variante + Linse) =====
// Der vorbereitete Auto-Mix (MIX.ready) bleibt für die automatischen Wechsel, er hat mit dem laufenden Bild nichts zu tun.
async function mixNow() {
  if (!viz) return false;
  const btn = $('mixBtn');
  const busy = on => { if (btn) { btn.disabled = on; btn.textContent = on ? 'Mix …' : 'Mix'; } };
  if (MIX.busy) {                                                    // gerade wird einer vorbereitet (oder ein zweiter Tipp): abwarten
    busy(true);
    for (let i = 0; i < 600 && MIX.busy; i++) await mixTick();
    busy(false);
    if (MIX.busy) return false;
  }
  const from = curName;
  if (from && isOwn(from) && presets[from].bk) {                     // Build 130: Baukasten-Visual → Geschwister (Bausteine tauschen)
    MIX.busy = true; busy(true);
    try { return bkShow(await bkFind(from, 'Mix · Baukasten'), 'Mix · Baukasten'); }
    finally { MIX.busy = false; busy(false); }
  }
  if (from && isOwn(from)) {                                         // Build 129: übrige eigene Visuals → neue Variante + Linse
    const base = EIGEN.has(from) ? from : presets[from].lens.base;
    MIX.busy = true; busy(true);
    try { return lensShow(await lensFind(base, from, 'Mix · Linse'), 'Mix · Linse'); }
    finally { MIX.busy = false; busy(false); }
  }
  const base = from && presets[from] && presets[from].mix && presets[from].mix.f === 'plus' ? presets[from].mix.a : from;
  if (!base || !presets[base]) {
    const why = 'Dieses Visual lässt sich nicht mischen';
    rea('Mix: ' + why + ' (' + (from || 'nichts geladen') + ')'); if (window.toast) toast(why, 2600);
    return false;
  }
  MIX.busy = true; busy(true);
  try {
    const m = await plusFind(base, from, 'Mix · Formen');
    if (!m) { if (window.toast) toast('Keine passenden Formen gefunden, nochmal versuchen', 2600); return false; }
    if (curName !== from) { rea('Mix: inzwischen lief ein anderes Visual, der Mix wird trotzdem gezeigt'); }
    const ok = mixShow(m, MIXCFG.blend, 'm', 'Mix · Formen');
    if (ok && window.toast) toast('Formen dazu von: ' + mixShort(m.r.b), 2600);
    return ok;
  }
  finally { MIX.busy = false; busy(false); }
}

// Protokoll: einmal pro Minute, wenn Mixe kamen
setInterval(() => { const S = MIX.st; if (!S.made && !S.rejected && !S.lens && !S.bau) return; erg('Mix (letzte Minute): ' + S.made + ' gezeigt, davon ' + S.auto + ' automatisch, ' + S.rejected + ' verworfen' + (S.lens ? ', ' + S.lens + ' Varianten eigener Visuals' : '') + (S.bau ? ', ' + S.bau + ' aus dem Baukasten' : '') + (Object.keys(S.why).length ? ' (' + Object.entries(S.why).map(([k, n]) => k + ' ' + n).join(', ') + ')' : '') + ' · Anteil ' + Math.round(MIX.share * 100) + ' %' + (S.chkN ? ' · Prüfen hielt die Seite Ø ' + Math.round(S.chkSum / S.chkN) + ' ms an, längstes ' + Math.round(S.chkMax) + ' ms (' + S.chkN + ' Prüfungen)' : '')); MIX.st = { made: 0, rejected: 0, auto: 0, why: {} }; }, 60000);

// ===== Rezepte: Mixe mit Stern bleiben =====
// Build 131: „Formen dazu“ auf einem Auto-Mix braucht dessen Rezept mit (basis). Der Auto-Mix selbst hat meist keinen Stern und fehlte darum nach dem Neustart:
// der gesternte Mix ließ sich nicht mehr bauen, Stern und Mix waren weg („ohne Eltern (entfernt)“, in Build 129/130 nachgestellt).
function mixKeep() {
  const keep = [];
  for (const n of favs) {
    const p = presets[n]; if (!isMix(n) || !p || !p.mix) continue;
    const r = { n, a: p.mix.a, b: p.mix.b, f: p.mix.f }, A = presets[r.a];
    if (r.f === 'plus' && A && A.mix) r.basis = { a: A.mix.a, b: A.mix.b, f: A.mix.f };
    keep.push(r);
  }
  return keep;
}
function mixSave() { MIX.recipes = mixKeep(); store.set('mixe', MIX.recipes); }
const mixSame = (p, r) => !!(p && p.mix && p.mix.a === r.a && p.mix.b === r.b && p.mix.f === r.f);
// Rezepte aus Build 129/130 haben keine basis. Die Eltern stehen dann nur als Kurznamen im Namen der Grundlage („Mix · Kurzname × Kurzname“): sind beide eindeutig
// (311 von 367 Presets), wird sie daraus nachgebaut. Ob ihre Formen von der Bewegung oder vom Look kamen, steht nirgends: genommen wird die Bewegung.
function mixBasisAusName(n) {
  const m = /^Mix · (.+) × (.+)$/.exec(n || ''); if (!m) return null;
  const find = s => { const t = names.filter(x => !isOwn(x) && mixShort(x) === s); return t.length === 1 ? t[0] : ''; };
  const a = find(m[1]), b = find(m[2]) || find(m[2].replace(/ \d+$/, ''));   // „… 2“ am Ende kann der Zähler für gleiche Namen sein
  return a && b ? { a, b, f: 'a' } : null;
}
// Mix aus einem gespeicherten Rezept. Fehlt die Grundlage (oder heißt hier etwas anderes so), wird sie zuerst gebaut, ohne Stern. neu: Namen der so gebauten Grundlagen.
function mixFromRecipe(r, neu) {
  let a = r.a;
  if (r.f === 'plus' && r.basis && !mixSame(presets[a], r.basis)) {
    const A = mixBuild(r.basis); if (!A || A.mix.f === 'plus') return null;
    a = presets[a] ? mixName(r.basis) : a;
    if (!presets[a]) { presets[a] = A; if (neu) neu.push(a); }
  }
  return mixBuild({ a, b: r.b, f: r.f });
}
{ const saved = store.get('mixe', []); let ok = 0, lost = 0, alt = 0;
  if (Array.isArray(saved)) for (const pass of [0, 1]) for (const r of saved) {   // Build 129: erst Kreuzungen, dann „Formen dazu“ (kann auf einer Kreuzung aufbauen)
    if (!r || typeof r.n !== 'string' || !isMix(r.n) || (r.f === 'plus') !== (pass === 1)) continue;
    const nachbau = r.f === 'plus' && isMix(r.a) && !r.basis && !presets[r.a] && !!(r.basis = mixBasisAusName(r.a));
    const p = mixFromRecipe(r);
    // Ein Rezept im Speicher hatte immer einen Stern (Stern weg = Rezept sofort gelöscht). Fehlt er hier, hat ihn der Fehler beim letzten Start gelöscht: zurückgeben
    if (p && nachbau) { alt++; favs.add(r.n); }
    if (p) { presets[r.n] = p; ok++; if (WEG.has(r.n)) MIX.bad.add(p.mix.a + '|' + p.mix.b); } else { lost++; favs.delete(r.n); }
  }
  MIX.recipes = Array.isArray(saved) ? saved.filter(r => r && presets[r.n]) : [];
  if (alt) { store.set('am-favs', [...favs]); mixSave(); rea('Verlorene Mixe mit Stern (Build 129/130): ' + alt + ' gerettet, Grundlage aus dem Namen nachgebaut (Formen können abweichen)'); }
  if (ok || lost) rea('Mixe mit Stern: ' + ok + ' gebaut' + (lost ? ', ' + lost + ' ohne Eltern (entfernt)' : '')); }
$('fav').addEventListener('click', () => { if (isMix(curName) || MIX.recipes.some(r => !favs.has(r.n))) mixSave(); });   // läuft nach dem Stern-Knopf (js/05): Stern gesetzt = Rezept speichern, weg = löschen

// ===== Build 131: Rezepte in „Sichern/Laden“ (js/07) =====
// Eine Sicherung nennt Sterne nur beim Namen. Mixe, Linsen-Varianten und Baukasten-Visuals gibt es im anderen Speicher (Safari und Icon teilen sich auf dem
// iPhone keinen, neues Handy) aber nicht: ihre Sterne fielen beim Laden still weg. Darum wandern ihre Rezepte mit und werden dort neu gebaut.
function rezeptPack() { return { mixe: mixKeep(), linsen: lensKeep(), baukasten: bkKeep() }; }
const REZEPT = {                                                     // bau: Preset oder null; gleich: dasselbe Rezept?; name: freier Name, wenn hier schon etwas anderes so heißt
  mixe: { ok: r => isMix(r.n), bau: (r, neu) => mixFromRecipe(r, neu), gleich: (p, q) => mixSame(p, q.mix), name: p => mixName(p.mix) },
  linsen: { ok: r => typeof r.base === 'string' && r.n.indexOf(r.base + ' + ') === 0, bau: r => lensBuild({ base: r.base, lens: typeof r.lens === 'string' ? r.lens : '', seed: r.seed }),
    gleich: (p, q) => !!p.lens && p.lens.base === q.lens.base && p.lens.lens === q.lens.lens && p.lens.seed.join() === q.lens.seed.join(), name: p => lensName(p.lens) },
  baukasten: { ok: r => r.n.indexOf('Bau · ') === 0 && !!r.bk && typeof r.bk === 'object' && window.BK.okSeed(r.bk.seed), bau: r => window.BK.visual(r.bk),
    gleich: (p, q) => !!p.bk && !p.lens && ['form', 'farbe', 'raum', 'licht'].every(k => p.bk[k] === q.bk[k]) && String(p.bk.seed) === String(q.bk.seed), name: p => bkName(p.bk) }
};
// Führt die Rezepte einer Sicherung mit den Sternen hier zusammen. apply = false: nur zählen, danach ist alles wie vorher.
// Ergebnis: neu = Zahl neuer Sterne, namen = Name in der Sicherung → Name hier, kaputt = nicht baubar (Eltern hier unbekannt oder Rezept beschädigt).
function rezeptMerge(R, apply) {
  const out = { neu: 0, namen: new Map(), kaputt: new Set() }, probe = [];
  if (!R || typeof R !== 'object') return out;
  for (const art in REZEPT) {
    const Z = REZEPT[art], L = (Array.isArray(R[art]) ? R[art] : []).filter(r => r && typeof r === 'object' && typeof r.n === 'string' && r.n.length < 300 && Z.ok(r));
    if (art === 'mixe') L.sort((x, y) => (x.f === 'plus') - (y.f === 'plus'));   // erst Kreuzungen, dann „Formen dazu“
    for (const r of L) {
      let p = null; try { p = Z.bau(r, probe); } catch (e) {}
      if (!p) { out.kaputt.add(r.n); continue; }
      const da = [...favs].find(n => presets[n] && Z.gleich(presets[n], p));
      if (da) { out.namen.set(r.n, da); continue; }                   // hat hier schon einen Stern
      const n = !presets[r.n] || Z.gleich(presets[r.n], p) ? r.n : Z.name(p);
      out.namen.set(r.n, n); out.neu++;
      if (!apply) continue;
      presets[n] = p; tunedCache.delete(n); favs.add(n);
    }
  }
  if (!apply) for (const n of probe) delete presets[n];
  else if (out.neu) { mixSave(); lensSave(); bkSave(); }
  return out;
}
window.rezeptPack = rezeptPack; window.rezeptMerge = rezeptMerge;

{ const b = $('mixBtn'); if (b) { b.hidden = false; b.addEventListener('click', () => { mixNow(); }); } }
window.__MIX = MIX; window.mixNow = mixNow; window.mixBuild = mixBuild; window.plusBuild = plusBuild; window.mixMove = mixMove; window.lensBuild = lensBuild; window.bkFind = bkFind; window.bkMutate = bkMutate; window.lensFind = lensFind; window.LENS = LENS; window.mixPrepare = mixPrepare; window.mixJudge = mixJudge;
