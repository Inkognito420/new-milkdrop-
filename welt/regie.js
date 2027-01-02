// Neue Welt · Teil 3: Regie
// Macht aus der Mitschrift eines Tracks ein Drehbuch (Kapitel mit Form, Farbe, Kamera) und sagt für jeden Zeitpunkt, was das Bild tut.
// Reine Rechnung, kein Zufall beim Abspielen: derselbe Track bekommt immer dieselbe Show, und Springen im Track geht jederzeit.
const REGIE = (() => {
  const FORM = { galaxie: 0, kugel: 1, knoten: 2, tunnel: 3, gitter: 4, hopf: 5, land: 6, auge: 7, helix: 8, blume: 9 };
  // Kamera je Form: hell = Ausgleich der Helligkeit, r = so weit muss sie hinein passen, d = fester Abstand (nur Tunnel und Landschaft), fov in Grad, neig = Kippung, gier = wie viel von der großen Drehung sie mitmacht
  const KAMERA = {
    galaxie: { hell: 1.9, r: 1.25, fov: 52, neig: 0.95, gier: 1 }, kugel: { hell: 1.0, r: 1.42, fov: 48, neig: 0.32, gier: 1 }, knoten: { hell: 0.85, r: 1.38, fov: 52, neig: 0.45, gier: 1 }, tunnel: { hell: 2.1, d: 1.12, fov: 88, neig: 0, gier: 0 },
    gitter: { hell: 0.85, r: 1.50, fov: 60, neig: 0.42, gier: 1 }, hopf: { hell: 1.05, r: 1.38, fov: 52, neig: 0.35, gier: 1 }, land: { hell: 2.0, d: 2.25, fov: 66, neig: 0, gier: 0 }, auge: { hell: 1.0, r: 1.22, fov: 46, neig: 0, gier: 0 },
    helix: { hell: 1.1, r: 1.02, fov: 56, neig: 0.10, gier: 1 }, blume: { hell: 1.7, r: 1.24, fov: 58, neig: 0.22, gier: 0 }
  };
  // Farben (sRGB): tief, mittel, heiß, 303
  const FARBEN = {
    saeure: ['#04301f', '#00d878', '#d4ff1e', '#ff2fd0'], glut: ['#3a0408', '#ff3d0d', '#ffc46b', '#22e0ff'], ultra: ['#12064a', '#6b22ff', '#ff6ae6', '#c9ff1f'],
    eis: ['#031a3a', '#0a8dff', '#c8f1ff', '#ff6a1c'], rose: ['#2a0618', '#ff2358', '#ffb08f', '#6dffe4'], gold: ['#1c0d02', '#d9760a', '#fff0b8', '#5b7bff'], mond: ['#070b1c', '#4d5f96', '#f4f7ff', '#ff1e2d']
  };
  const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)), PAL = {}; for (const k in FARBEN) PAL[k] = FARBEN[k].map(lin);
  // Benehmen je Abschnitt. mix: Teilchen, Spur, Leuchten, Belichtung
  const ART = {
    intro:   { feder: 22, daempf: 5.5, strom: 0.6, sg: 1.2, kick: 0.60, ikick: 0.012, mix: [1.0, 0.62, 0.080, 1.02], weit: 1.04, spur: 0.9 },
    groove:  { feder: 44, daempf: 7.5, strom: 0.8, sg: 1.5, kick: 1.00, ikick: 0.028, mix: [1.0, 0.66, 0.070, 0.84], weit: 1.0, spur: 1.0 },
    break:   { feder: 20, daempf: 5.2, strom: 0.6, sg: 1.1, kick: 0.40, ikick: 0.006, mix: [1.0, 0.70, 0.095, 1.15], weit: 1.08, spur: 0.9 },
    buildup: { feder: 34, daempf: 6.0, strom: 0.8, sg: 1.8, kick: 0.50, ikick: 0.006, mix: [0.95, 0.66, 0.080, 0.90], weit: 1.02, spur: 1.0 },
    drop:    { feder: 54, daempf: 8.0, strom: 1.0, sg: 1.7, kick: 1.35, ikick: 0.042, mix: [1.05, 0.80, 0.090, 0.95], weit: 0.94, spur: 1.25 },
    outro:   { feder: 16, daempf: 4.8, strom: 0.8, sg: 1.1, kick: 0.55, ikick: 0.010, mix: [0.95, 0.60, 0.080, 0.90], weit: 1.12, spur: 0.9 }
  };
  // Spur-Stile. ink: Zoom, Drehung, Strömung, Ätzen pro Bild · ab: so viel bleibt pro Bild stehen · fr: Anteil des frischen Bildes · sg: Größe der Strömung
  const SPUR = {
    flamme:  { ink: [1.012, 0.0022, 0.0016, 0.08], ab: 0.955, fr: 0.110, sg: 8.0, sw: 0.34 },
    seide:   { ink: [1.008, 0.0016, 0.0062, 0.17], ab: 0.974, fr: 0.072, sg: 6.5, sw: 0.24 },
    saeure:  { ink: [1.017, 0.0055, 0.0013, 0.30], ab: 0.962, fr: 0.080, sg: 9.0, sw: 0.42 },
    strudel: { ink: [1.006, 0.0190, 0.0012, 0.15], ab: 0.970, fr: 0.070, sg: 5.0, sw: 0.30 },
    sog:     { ink: [0.986, 0.0120, 0.0022, 0.16], ab: 0.966, fr: 0.085, sg: 7.0, sw: 0.34 },
    nebel:   { ink: [1.004, -0.0010, 0.0034, 0.03], ab: 0.980, fr: 0.045, sg: 4.5, sw: 0.16 }
  };
  const SPUR_WAHL = { intro: ['nebel', 'seide', 'flamme'], groove: ['flamme', 'seide', 'saeure', 'strudel'], break: ['nebel', 'seide'], buildup: ['sog'], drop: ['saeure', 'flamme', 'strudel'], outro: ['seide', 'nebel'] };
  const WAHL = {
    intro: ['galaxie', 'auge', 'helix', 'hopf'], groove: ['kugel', 'knoten', 'tunnel', 'auge', 'blume', 'helix', 'gitter', 'hopf'], break: ['land', 'hopf', 'galaxie', 'blume'],
    buildup: ['auge', 'galaxie', 'kugel'], drop: ['tunnel', 'gitter', 'knoten', 'kugel', 'hopf'], outro: ['galaxie', 'helix', 'land']
  };

  const zahl = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const wuerfel = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sat = x => x < 0 ? 0 : x > 1 ? 1 : x, weich = x => { x = sat(x); return x * x * (3 - 2 * x); }, mix = (a, b, x) => a + (b - a) * x, mixA = (a, b, x) => a.map((v, i) => v + (b[i] - v) * x);

  // ===== Drehbuch =====
  function bauen(D) {
    const r = wuerfel(zahl(D.name + '|' + D.dauer.toFixed(1))), bar = 4 * D.beatS, eins = D.beat0 + D.eins * D.beatS, K = [], benutzt = {}, farben = Object.keys(FARBEN);
    // Abschnitte auf höchstens 16 Takte teilen: länger bleibt keine Form unverändert stehen
    const teile = [], roh = [];
    for (const s of D.teile) { if (s.typ === 'buildup' && s.t1 - s.t0 > 18 * bar) { roh.push({ typ: 'break', t0: s.t0, t1: s.t1 - 16 * bar }, { typ: 'buildup', t0: s.t1 - 16 * bar, t1: s.t1 }); } else roh.push(s); }   // ein Aufbau dauert höchstens 16 Takte, davor ist es noch Break
    for (const s of roh) {
      const takte = Math.max(1, Math.round((s.t1 - s.t0) / bar)), st = s.typ === 'buildup' ? 1 : Math.max(1, Math.ceil((takte - 4) / 16)); let a = s.t0;
      for (let i = 0; i < st; i++) { const e = i === st - 1 ? s.t1 : eins + bar * Math.round((s.t0 + (i + 1) * 16 * bar - eins) / bar); if (e - a < 2 * bar && teile.length) { teile[teile.length - 1].t1 = e; } else teile.push({ typ: ART[s.typ] ? s.typ : 'groove', t0: a, t1: e, nr: i }); a = e; }
    }
    for (let i = farben.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [farben[i], farben[j]] = [farben[j], farben[i]]; }
    let fi = 0, vor = null;
    teile.forEach((s, i) => {
      const nimm = WAHL[s.typ].filter(f => !vor || f !== vor.form), rang = nimm.map(f => [(benutzt[f] || 0) * 10 + r() * 6 + WAHL[s.typ].indexOf(f) * 0.25, f]).sort((a, b) => a[0] - b[0]);
      let form = rang[0][1]; if (s.typ === 'break' && !benutzt.land && (!vor || vor.form !== 'land') && r() < 0.65) form = 'land'; if (s.typ === 'buildup' && vor && r() < 0.5) form = vor.form;
      benutzt[form] = (benutzt[form] || 0) + 1;
      if (vor && s.typ !== 'buildup') fi++;
      const k = { t0: s.t0, t1: s.t1, typ: s.typ, form, farbe: farben[fi % farben.length], saat: r(), dir: r() < 0.5 ? -1 : 1 };
      { const w = SPUR_WAHL[s.typ].filter(x => !vor || x !== vor.spur || SPUR_WAHL[s.typ].length < 2); k.spur = form === 'tunnel' || form === 'land' ? 'flamme' : w[Math.floor(r() * w.length)]; }
      // Umbau: normal beginnt er einen Takt vorher und rastet auf der Eins ein; beim Drop erst mit dem Knall, in den Break hinein langsam
      k.vor = s.typ === 'drop' || s.typ === 'break' ? 0 : i ? bar : 0; k.nach = s.typ === 'drop' ? 1.0 * bar : s.typ === 'break' ? 2 * bar : 0.5 * bar;
      K.push(k); vor = k;
    });
    if (!K.length) K.push({ t0: 0, t1: D.dauer, typ: 'groove', form: 'kugel', farbe: farben[0], spur: 'flamme', saat: 0.3, dir: 1, vor: 0, nach: 1 });
    // Aufbau vor jedem Drop: vom Beginn des Buildups (sonst die letzten 4 Takte) bis zum Drop
    const drops = []; K.forEach((k, i) => { if (k.typ !== 'drop' || (i && K[i - 1].typ === 'drop')) return; const v = K[i - 1], t0 = v && v.typ === 'buildup' ? v.t0 : k.t0 - 4 * bar; let st = 0.6; if (D.aufbau) for (const d of D.aufbau.drops) if (Math.abs(d.t - k.t0) < 2 * bar) st = Math.max(st, d.staerke); drops.push({ t: k.t0, von: Math.max(0, t0), staerke: st, echt: !!v && (v.typ === 'buildup' || v.typ === 'break') }); });
    return { D, K, drops, bar, eins, text: K.map(k => Math.floor(k.t0 / 60) + ':' + String(Math.floor(k.t0 % 60)).padStart(2, '0') + ' ' + k.typ + ' = ' + k.form + '/' + k.farbe + '/' + k.spur ).join(' · ') };
  }

  // letzter Eintrag ≤ t in einer Zeitliste (b Zahlen pro Eintrag)
  const vorbei = (L, b, t) => { let lo = -1, hi = L.length / b - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (L[m * b] <= t) lo = m; else hi = m - 1; } return lo; };
  const V = { eins: [0, 0, 0, 1] };
  const schau = (D, t, c) => { const x = Math.max(0, Math.min(D.n - 2, t * D.fps)), i = Math.floor(x), f = x - i, q = i * D.ch + c; return (D.d[q] * (1 - f) + D.d[q + D.ch] * f) / 255; };

  function perspektive(fov, asp, n, f) { const s = 1 / Math.tan(fov / 2); return [s / asp, 0, 0, 0, 0, s, 0, 0, 0, 0, f / (n - f), -1, 0, 0, n * f / (n - f), 0]; }
  const mal = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  // Kamera: Ort und Blick (Gier, Neigung, Rollen), Blick geht nach -z
  function kamera(ort, gier, neig, roll, fov, asp) {
    const cy = Math.cos(gier), sy = Math.sin(gier), cp = Math.cos(neig), sp = Math.sin(neig), cr = Math.cos(roll), sr = Math.sin(roll);
    const f = [-sy * cp, sp, -cy * cp]; let r = [cy, 0, -sy], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; u = u.map(x => -x).map(x => -x);
    const r2 = r.map((x, i) => x * cr + u[i] * sr), u2 = u.map((x, i) => x * cr - r[i] * sr), d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const view = [r2[0], u2[0], -f[0], 0, r2[1], u2[1], -f[1], 0, r2[2], u2[2], -f[2], 0, -d(r2, ort), -d(u2, ort), d(f, ort), 1];
    return { vp: mal(perspektive(fov, asp, 0.05, 40), view), r: r2, u: u2 };
  }

  // ===== Ein Bild =====  B = Drehbuch, t = Trackzeit, dt = Dauer des Bildes, uhr = laufende Zeit, asp = Breite/Höhe
  function bild(B, t, dt, uhr, asp, n) {
    const { D, K, bar, eins } = B, bp = (t - eins) / D.beatS, platz = ((bp % 4) + 4) % 4, im = bp - Math.floor(bp), R = {};
    let i = 0; while (i < K.length - 1 && t >= K[i + 1].t0) i++;
    let a = K[i], b = K[i], m = 1; const nx = K[i + 1];
    if (nx && nx.vor && t > nx.t0 - nx.vor) { b = nx; m = (t - nx.t0 + nx.vor) / (nx.vor + nx.nach); } else if (i > 0 && t < a.t0 + a.nach) { b = a; a = K[i - 1]; m = (t - b.t0 + b.vor) / (b.vor + b.nach); }
    const M = weich(m), A = ART[a.typ], E = ART[b.typ], w = k => Array.isArray(A[k]) ? mixA(A[k], E[k], M) : mix(A[k], E[k], M);
    // Aufbau und Drop
    let auf = 0, kurz = 0, seit = 99, staerke = 0; for (const d of B.drops) { if (t >= d.t) { seit = t - d.t; staerke = d.staerke * (d.echt ? 1 : 0.6); } else if (d.echt && t > d.von) { const x = (t - d.von) / (d.t - d.von); auf = Math.pow(x, 1.7); kurz = sat(1 - (d.t - t) / D.beatS); } }
    const s = c => schau(D, t, c), ki = vorbei(D.kicks, 2, t), kick = ki >= 0 ? D.kicks[ki * 2 + 1] * Math.exp(-(t - D.kicks[ki * 2]) * 7) : 0, kS = w('kick');
    R.kicks = []; for (let j = 0; j < 4; j++) { const q = ki - j; R.kicks.push(q >= 0 ? t - D.kicks[q * 2] : 9, q >= 0 ? D.kicks[q * 2 + 1] * kS : 0, 0, 0); }
    const hi = vorbei(D.hats, 3, t); R.hats = new Array(32).fill(0); for (let j = 0; j < 8; j++) { const q = hi - j, z = ((q % 8) + 8) % 8; if (q >= 0) { R.hats[z * 4] = t - D.hats[q * 3]; R.hats[z * 4 + 1] = D.hats[q * 3 + 1]; R.hats[z * 4 + 2] = D.hats[q * 3 + 2]; R.hats[z * 4 + 3] = q; } else R.hats[z * 4] = 9; }
    R.zeit = [t, dt, uhr % 4096, (uhr * 7.13) % 1]; R.takt = [bp, im, platz / 4, D.beatS];
    R.m1 = [s(0), kick * kS, s(2), s(3)]; R.m2 = [s(4), s(5), s(6), s(8)]; R.m3 = [s(9), s(10), s(11), s(14)]; R.m4 = [s(12) * 2 - 1, auf, seit, staerke];
    R.form = [FORM[a.form], FORM[b.form], a === b ? 1 : sat(m), b.saat];
    // Nach dem Knall setzen sich die Scherben erst langsam zur neuen Form zusammen
    const wieder = seit < 3 * bar ? 0.03 + 0.97 * weich(seit / (1.25 * bar)) : 1;
    R.dyn = [w('feder') * wieder * (1 + 1.5 * auf + 9 * kurz), w('daempf') * (0.45 + 0.55 * wieder) * (1 + 1.6 * kurz), w('strom') * (1 + 1.2 * auf) * (0.7 + 0.6 * s(11)), w('sg')];
    // Kamera
    const KA = KAMERA[a.form], KE = KAMERA[b.form], eng = Math.min(1, asp * 1.08), weg = (k, art) => k.d || k.r * art.weit / (Math.tan(k.fov * Math.PI / 360) * eng);
    const ruck = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, im * 2.2)), grundGier = 0.055 * (Math.floor(bp) + ruck) * 1.0 + 0.16 * Math.sin(bp * 0.0491);
    const ref = 2 * Math.PI * Math.round(0.055 * ((b.t0 - eins) / D.beatS) / (2 * Math.PI)), dreh2 = 4 * Math.PI * Math.pow(auf, 1.6);
    const schweif = [Math.sin(uhr * 0.23) * 0.06 + Math.sin(uhr * 0.41 + 1) * 0.03, Math.sin(uhr * 0.19 + 2) * 0.07];
    // Das Auge schaut sich um: alle 2 Takte ein neuer Blickpunkt, schnell hin, dann ruhig
    const blickNr = Math.floor(bp / 8), blickX = weich((bp / 8 - blickNr) * 9), ecke = q => [(((Math.sin(q * 127.1) * 43758.5) % 1 + 1) % 1 - 0.5) * 1.1, (((Math.sin(q * 311.7) * 24634.6) % 1 + 1) % 1 - 0.5) * 0.8], blick = mixA(ecke(blickNr - 1), ecke(blickNr), blickX);
    const rollVon = (f, asp) => f === 'galaxie' ? 0.35 : f === 'helix' && asp > 1.15 ? Math.PI / 2 : 0;   // im Querformat liegt die Helix
    const gierVon = (k, f) => k.gier * (grundGier - ref) + (f === 'auge' ? blick[0] : f === 'blume' ? 0.25 * Math.sin(uhr * 0.17) : 0), neigVon = (k, f) => k.neig + (k.gier ? 0.22 * Math.sin(uhr * 0.13) : 0) + (f === 'auge' ? blick[1] : 0);
    const zu = (1 - 0.42 * auf) * (1 - 0.93 * kurz * kurz);
    R.dreh = [mix(gierVon(KA, a.form), gierVon(KE, b.form), M) + dreh2, mix(neigVon(KA, a.form), neigVon(KE, b.form), M), 0.10 * Math.sin(uhr * 0.11) + mix(rollVon(a.form, asp), rollVon(b.form, asp), M), zu];
    const fov = mix(KA.fov, KE.fov, M) * (1 - 0.045 * kick * kS + 0.10 * Math.exp(-seit * 2.2) * staerke), d = mix(weg(KA, A), weg(KE, E), M) * (1 - 0.10 * auf);
    const C = kamera([schweif[0], schweif[1], d], 0.02 * Math.sin(uhr * 0.31), -schweif[1] / d, 0.03 * Math.sin(uhr * 0.17), fov * Math.PI / 180, asp);
    R.vp = C.vp; R.kamR = [...C.r, 1 / Math.tan(fov * Math.PI / 360)]; const fern = KE.d ? 3.2 : d; R.kamU = [...C.u, mix(KA.d ? 3.2 : d, fern, M)]; R.kamP = [schweif[0], schweif[1], d, 0.010];
    // Farben
    const PA = PAL[a.farbe], PE = PAL[b.farbe]; for (let j = 0; j < 4; j++) R['f' + j] = [...mixA(PA[j], PE[j], M), 1];
    // Spur, auf die echte Bildrate umgerechnet. Sie verblasst zur mittleren Farbe des Kapitels hin (die bleibt am längsten stehen)
    const fm = mixA(PA[1], PE[1], M), fx = Math.max(...fm), ab0 = mix((SPUR[a.spur] || SPUR.flamme).ab, (SPUR[b.spur] || SPUR.flamme).ab, M), ab = fm.map(x => 1 - (1 - ab0) * (1.55 - 0.75 * Math.sqrt(x / fx)));
    const q = Math.min(3, Math.max(0.25, dt * 60)), SA = SPUR[a.spur] || SPUR.flamme, SE = SPUR[b.spur] || SPUR.flamme, ink = mixA(SA.ink, SE.ink, M), zoom = ink[0] + w('ikick') * kick - 0.012 * auf + 0.07 * Math.exp(-seit * 3.0) * staerke;
    // Die Resonanz der 303 schärft das Ätzen, das Quietschen treibt die Strömung, der Takt dreht
    R.ink = [Math.pow(zoom, q), ink[1] * b.dir * q * (0.6 + 1.4 * s(2)), ink[2] * q * (0.8 + 1.0 * s(5)), ink[3] * Math.min(1, q) * (0.75 + 0.7 * s(4))]; R.ink2 = [...ab.map(x => Math.pow(x, q)), mix(SA.fr, SE.fr, M) * q * w('spur')];
    R.ink3 = [0, 0.002 * q, 2.2, mix(SA.sg, SE.sg, M) + 2 * b.saat]; R.mix0 = w('mix'); R.mix0[3] *= 0.90 + 0.42 * Math.min(1.3, kick * kS); R.mix0[3] *= 1 - 0.88 * kurz * kurz * kurz;   // der letzte halbe Schlag vor dem Drop: Atempause, es wird dunkel
    R.welle = [0.04 + seit * 1.9, 0.07 + 0.10 * seit, staerke * 1.15 * Math.exp(-seit * 2.0) * (seit < 3 ? 1 : 0), 0]; R.stil = [mix(SA.sw, SE.sw, M), 0.55, mix(KA.d ? 0 : 1, KE.d ? 0 : 1, M), 0.30 * kick * kS];
    R.mix1 = [0.010 + 0.020 * kick * kS + 0.05 * Math.exp(-seit * 3) * staerke, 0.35, 1.6 * Math.exp(-seit * 6) * staerke, 1];
    const jetzt = (m >= 0.5 ? b : a).form; R.band = [jetzt === 'tunnel' ? 1 : jetzt === 'land' ? 0.4 : 0, jetzt === 'tunnel' ? 0.72 : 1.16, 0.42, 0.030];
    R.trk = [D.n, D.spN, Math.min(1.75, Math.max(1, Math.pow(1 / asp, 0.72))), 0.0012 * q];
    R.bild = [asp, 0.16 * 200000 / n * mix(KA.hell, KE.hell, M), 0.0052, n]; R.kapitel = i; return R;
  }
  // ===== Ruhebild, solange kein Track geladen ist: langsame Formen aus einer erfundenen, leisen Mitschrift =====
  function ruhe() {
    const N = 60 * 170, d = new Uint8Array(N * 16), sp = new Uint8Array(N / 2 * 32), w = (x, a) => 0.5 + 0.5 * Math.sin(x * a);
    for (let i = 0; i < N; i++) { const t = i / 60, q = i * 16; d[q + 2] = 110 + 70 * w(t, 0.31); d[q + 3] = 90 + 110 * w(t + 3 * Math.sin(t * 0.07), 1.7); d[q + 4] = 90; d[q + 9] = 120; d[q + 10] = 128; d[q + 11] = 40 + 40 * w(t, 0.13); d[q + 12] = d[q + 15] = 128; d[q + 14] = 120; }
    for (let i = 0; i < N / 2; i++) for (let b = 0; b < 32; b++) sp[i * 32 + b] = 255 * Math.pow(w(i / 30 * 0.6 + b * 0.55, 1) * w(i / 30 * 0.23 - b * 0.31, 1), 1.4);
    const D = { v: 0, name: 'Ruhe', dauer: 168, raster: true, bpm: 100, beatS: 0.6, beat0: 0, eins: 0, teile: [{ typ: 'intro', t0: 0, t1: 168 }], aufbau: null, fps: 60, ch: 16, n: N, d, bands: 32, spN: N / 2, spFps: 30, sp, kicks: new Float32Array(0), hats: new Float32Array(0) }, X = bauen(D);
    X.K = [['auge', 'glut'], ['galaxie', 'ultra'], ['hopf', 'eis'], ['helix', 'saeure']].map(([form, farbe], i) => ({ t0: i * 42, t1: (i + 1) * 42, typ: 'intro', form, farbe, spur: 'seide', saat: 0.3, dir: 1, vor: i ? 4 : 0, nach: 4 })); X.ruhe = true; return X;
  }
  return { bauen, bild, ruhe, FORM, KAMERA, FARBEN, ART, SPUR };
})();
if (typeof module !== 'undefined') module.exports = REGIE;
