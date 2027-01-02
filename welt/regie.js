// Neue Welt · Teil 3: Regie
// Macht aus der Mitschrift eines Tracks ein Drehbuch (Kapitel mit Form, Farbe, Kamera) und sagt für jeden Zeitpunkt, was das Bild tut.
// WANN etwas passiert, kommt immer aus dem Track. WAS passiert, wird für jede Show neu ausgelost: Hauptrolle, Besetzung, Farbwelt, Kamera, Pinsel und die Werte jeder Form.
// Beim Abspielen selbst gibt es keinen Zufall: gleiche Saat = gleiche Show (die Saat steht im Protokoll, damit lässt sie sich nachstellen), und Springen im Track geht jederzeit.
const REGIE = (() => {
  const FORM = { galaxie: 0, kugel: 1, knoten: 2, tunnel: 3, gitter: 4, hopf: 5, land: 6, auge: 7, helix: 8, blume: 9, kristall: 10, fraktal: 11, seide: 12, klang: 13, sonne: 14, ringe: 15 };
  const NAME = { galaxie: 'Galaxie', kugel: 'Kugel', knoten: 'Knoten', tunnel: 'Tunnel', gitter: 'Gitter', hopf: 'Kreise', land: 'Landschaft', auge: 'Auge', helix: 'Helix', blume: 'Blume', kristall: 'Kristall', fraktal: 'Fraktal', seide: 'Seide', klang: 'Klangfigur', sonne: 'Sonnenblume', ringe: 'Ringe' };
  // Kamera je Form: hell = Ausgleich der Helligkeit, r = so weit muss sie hinein passen, d = fester Abstand (nur Tunnel und Landschaft), fov in Grad, neig = von/bis der Kippung,
  // gier = 1: dreht sich frei um die eigene Achse, 0: bleibt vorn und pendelt nur, nah = so dicht darf die Kamera heran (Anteil des normalen Abstands)
  const KAMERA = {
    galaxie: { hell: 1.9, r: 1.25, fov: 52, neig: [0.45, 1.35], gier: 1, nah: 0.60 }, kugel: { hell: 1.0, r: 1.42, fov: 48, neig: [-0.5, 0.7], gier: 1, nah: 0.66 }, knoten: { hell: 0.85, r: 1.38, fov: 52, neig: [-0.7, 0.9], gier: 1, nah: 0.66 },
    tunnel: { hell: 2.1, d: 1.12, fov: 88, neig: [0, 0], gier: 0 }, gitter: { hell: 0.85, r: 1.50, fov: 60, neig: [-0.6, 0.7], gier: 1, nah: 0.45 }, hopf: { hell: 1.05, r: 1.38, fov: 52, neig: [-0.8, 0.9], gier: 1, nah: 0.62 },
    land: { hell: 2.0, d: 2.25, fov: 66, neig: [0, 0], gier: 0 }, auge: { hell: 1.0, r: 1.22, fov: 46, neig: [0, 0], gier: 0, nah: 0.70 }, helix: { hell: 1.1, r: 1.02, fov: 56, neig: [-0.35, 0.35], gier: 1, nah: 0.60 },
    blume: { hell: 1.7, r: 1.24, fov: 58, neig: [-0.55, 0.55], gier: 0, nah: 0.70 }, kristall: { hell: 1.0, r: 1.34, fov: 50, neig: [0.25, 1.30], gier: 1, nah: 0.66 }, fraktal: { hell: 1.0, r: 1.30, fov: 52, neig: [-0.6, 0.6], gier: 0, nah: 0.55 },
    seide: { hell: 1.0, r: 1.30, fov: 54, neig: [-0.6, 0.6], gier: 0, nah: 0.60 }, klang: { hell: 1.0, r: 1.28, fov: 50, neig: [0.60, 1.50], gier: 1, nah: 0.66 }, sonne: { hell: 1.0, r: 1.34, fov: 52, neig: [0.50, 1.45], gier: 1, nah: 0.60 }, ringe: { hell: 1.0, r: 1.38, fov: 52, neig: [-0.4, 1.2], gier: 1, nah: 0.62 }
  };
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
    nebel:   { ink: [1.004, -0.0010, 0.0034, 0.03], ab: 0.980, fr: 0.045, sg: 4.5, sw: 0.16 },
    kaskade: { ink: [1.034, 0.0004, 0.0006, 0.10], ab: 0.960, fr: 0.085, sg: 8.0, sw: 0.34 },
    regen:   { ink: [1.003, 0.0, 0.0018, 0.08], ab: 0.972, fr: 0.070, sg: 7.0, sw: 0.26, zug: 0.0042 },
    klar:    { ink: [1.006, 0.0008, 0.0008, 0.0], ab: 0.870, fr: 0.150, sg: 7.0, sw: 0.30 }
  };
  const SPUR_WAHL = { intro: ['nebel', 'seide', 'flamme', 'regen', 'klar'], groove: ['flamme', 'seide', 'saeure', 'strudel', 'kaskade', 'regen', 'klar'], break: ['nebel', 'seide', 'regen'], buildup: ['sog'], drop: ['saeure', 'flamme', 'strudel', 'kaskade'], outro: ['seide', 'nebel', 'klar'] };
  // Wie gut passt eine Form in welchen Abschnitt? Reihenfolge: intro, groove, break, buildup, drop, outro. 0 = nie
  const TYPEN = ['intro', 'groove', 'break', 'buildup', 'drop', 'outro'], PASST = {
    galaxie: [3, 1, 3, 2, 1, 3], kugel: [1.5, 3, 0.5, 2, 3, 1], knoten: [2, 3, 1, 1, 3, 1], tunnel: [1.5, 2.5, 0, 0, 4, 0.5], gitter: [2, 2.5, 0.5, 1, 3, 0.5], hopf: [2, 2, 3, 1.5, 2.5, 2], land: [1.5, 1, 4, 0, 0.3, 2.5], auge: [2, 2, 1.5, 3, 1, 1],
    helix: [2, 2.5, 1.5, 1, 1.5, 2.5], blume: [0, 2.5, 1.5, 0.5, 1, 1], kristall: [2, 2.5, 1.5, 2, 3, 1], fraktal: [2, 2.5, 1.5, 2, 3.5, 1], seide: [2.5, 1.5, 4, 1.5, 1.2, 3], klang: [2, 3, 2, 1, 2, 1], sonne: [2, 2.5, 1.5, 2.5, 2.5, 1.5], ringe: [2, 2.5, 1.5, 2, 2.5, 2]
  };

  const zahl = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const wuerfel = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sat = x => x < 0 ? 0 : x > 1 ? 1 : x, weich = x => { x = sat(x); return x * x * (3 - 2 * x); }, mix = (a, b, x) => a + (b - a) * x, mixA = (a, b, x) => a.map((v, i) => v + (b[i] - v) * x);
  const zw = (r, a, b) => a + (b - a) * r(), eins = (r, L) => L[Math.min(L.length - 1, Math.floor(r() * L.length))], pm = r => r() < 0.5 ? -1 : 1;
  const waehle = (r, L, g) => { const w = L.map(x => Math.max(0, g(x))), s = w.reduce((a, b) => a + b, 0); if (!(s > 0)) return null; let z = r() * s, l = null; for (let i = 0; i < L.length; i++) if (w[i] > 0) { l = L[i]; z -= w[i]; if (z <= 0) break; } return l; };

  // ===== Werte der Formen: die lost jedes Kapitel neu aus (was sie bedeuten, steht in kern.js bei der Form) =====
  const ENG = { 3: 0.50, 4: 0.44, 5: 0.382, 6: 0.333, 7: 0.308, 8: 0.293 };   // bei dieser Verkleinerung berühren sich die Arme des Fraktals gerade
  const WERTE = {
    galaxie: r => [eins(r, [2, 2, 3, 4, 5, 7]), zw(r, 1.6, 4.4) * pm(r), 0.5 * r() * r(), r() < 0.4 ? zw(r, 0.10, 0.35) : 0],
    kugel: r => [Math.round(zw(r, 14, 44)), eins(r, [2, 2, 2, 1, 1.3, 4, 8]), zw(r, 0.28, 0.58), eins(r, [2, 3, 4, 5, 6, 8])],
    knoten: r => [...eins(r, [[2, 3], [3, 4], [2, 5], [3, 5], [3, 2], [4, 3], [5, 3], [5, 2], [2, 7], [3, 7], [4, 5], [1, 6]]), Math.round(zw(r, 4, 13)), zw(r, 0.05, 0.13)],
    tunnel: r => [eins(r, [0, 0, 3, 4, 5, 6, 8]), r() < 0.5 ? 0 : zw(r, 0.02, 0.14) * pm(r), zw(r, 0.35, 0.60), eins(r, [2, 3, 4, 6, 8])],
    gitter: r => [eins(r, [4, 5, 6, 7, 9]), r() < 0.45 ? 0 : zw(r, 0.25, 1.1) * pm(r), r() < 0.4 ? 0 : zw(r, 0.3, 1), zw(r, 3, 8)],
    hopf: r => [eins(r, [2, 3, 3, 4]), Math.round(zw(r, 6, 17)), ...eins(r, [[1, 1], [1, 1], [2, 1], [1, 2], [3, 1], [3, 2], [2, 3]])],
    land: r => [r() < 0.5 ? 0 : 1, zw(r, -1.2, 1.0), r() < 0.4 ? 1 : 0, r() < 0.5 ? 0 : zw(r, 0.3, 1.1)],
    auge: r => [Math.round(zw(r, 80, 230)), eins(r, [1, 1, 0.20, 0.30, 0.5]), zw(r, 0.03, 0.14), eins(r, [0, 0, 3, 4, 5, 6, 8])],
    helix: r => [eins(r, [1, 2, 2, 3, 4, 5]), zw(r, 1.0, 3.6) * pm(r), zw(r, -0.6, 0.9), eins(r, [0, 0.2, 0.34, 0.45])],
    blume: r => [eins(r, [1, 2, 3, 4, 5, 6, 8]), zw(r, 0.02, 0.09), r() < 0.5 ? 0 : zw(r, 0.05, 0.35) * pm(r), zw(r, 0.60, 1.0)],
    kristall: r => [eins(r, [3, 4, 5, 6, 7, 8, 10, 12]), r() < 0.6 ? zw(r, 0.55, 1.5) : zw(r, 2.4, 4.2), eins(r, [1, 1.4, 2, 2, 3, 4]), r() < 0.35 ? 0 : zw(r, 0.2, 1.3) * pm(r)],
    fraktal: r => { const n = eins(r, [3, 4, 5, 6, 7, 8]); return [n + (r() < 0.4 ? 0.5 : 0), ENG[n] * zw(r, 0.86, 1.14), zw(r, 0, Math.PI), r() < 0.4 ? 0 : zw(r, 0.2, 0.9) * pm(r)]; },
    seide: r => [zw(r, 1.1, 2.3) * pm(r), zw(r, 1.1, 2.3) * pm(r), zw(r, 0.3, 1.3) * pm(r), zw(r, 0.3, 1.3) * pm(r)],
    klang: r => { if (r() < 0.5) { const n = Math.round(zw(r, 1, 6)), m = n + Math.round(zw(r, 1, 5)); return [n, m, 0, pm(r)]; } return [Math.round(zw(r, 3, 12)), Math.round(zw(r, 2, 6)), 1, zw(r, 0.15, 0.8) * pm(r)]; },
    sonne: r => [eins(r, [2.399963, 2.399963, 2.399963 + zw(r, -0.02, 0.02), 1.736576, 2 * Math.PI / eins(r, [5, 7, 8, 12]) + zw(r, 0.002, 0.008)]), zw(r, -0.55, 0.65), Math.round(zw(r, 350, 1900)), r() < 0.4 ? 0 : zw(r, 0.2, 0.6)],
    ringe: r => [Math.round(zw(r, 5, 18)), zw(r, 0.15, 1.3), zw(r, 0.12, 0.9), eins(r, [2, 3, 4, 5, 6, 8])]
  };
  // Anordnung: wie viele Kopien der Form wo stehen. Nummern wie in kern.js bei platz()
  const ORDNUNG = { allein: 0, kranz: 1, schachtel: 2, stern: 3, spiegel: 4, turm: 5 };
  const KANN = { galaxie: ['kranz', 'schachtel', 'turm'], kugel: ['kranz', 'schachtel', 'turm'], knoten: ['kranz', 'schachtel', 'turm'], gitter: ['kranz', 'schachtel', 'turm'], hopf: ['kranz', 'turm'], auge: ['kranz', 'turm'], helix: ['stern', 'spiegel'], blume: ['kranz', 'schachtel', 'turm'],
    kristall: ['kranz', 'schachtel', 'turm'], fraktal: ['kranz', 'schachtel', 'turm'], seide: ['stern', 'stern', 'spiegel'], klang: ['kranz', 'turm'], sonne: ['kranz', 'schachtel', 'turm'], ringe: ['kranz', 'schachtel', 'turm'], tunnel: [], land: [] };
  function anordnung(r, form, wieOft, mehr) {   // mehr = mit jedem Drop werden es mehr Kopien
    const L = KANN[form]; if (!L.length || (r() > wieOft && form !== 'seide')) return { art: 'allein', k: [0, 1, 1, 0], r: 1, hell: 1 }; const art = eins(r, L), t = zw(r, 0.03, 0.12) * pm(r);
    if (art === 'kranz') { const n = Math.min(8, eins(r, [3, 4, 5, 6]) + mehr), g = n < 4 ? 0.50 : n < 6 ? 0.42 : 0.36; return { art, k: [1, n, g, t], r: 1.14, hell: Math.min(1.5, Math.max(0.7, n * g * g)) }; }
    if (art === 'schachtel') { const n = Math.min(4, eins(r, [2, 3]) + (mehr > 1 ? 1 : 0)); return { art, k: [2, n, zw(r, 0.45, 0.62), t * 2], r: 1, hell: 0.85 }; }
    if (art === 'stern') return { art, k: [3, form === 'seide' ? Math.min(7, eins(r, [3, 4, 5, 6]) + mehr) : Math.min(4, eins(r, [2, 3]) + mehr), 1, t], r: 1, hell: 1 };
    if (art === 'spiegel') return { art, k: [4, r() < 0.5 ? 2 : 4, 1, 0], r: 1, hell: 1 };
    const n = eins(r, [2, 3, 3]), g = n > 2 ? 0.74 : 0.86; return { art, k: [5, n, g, 0], r: g, hell: n * g * g };
  }

  // ===== Farben: ein Farbton, daraus vier Farben (tief, mittel, heiß, 303), gerechnet in OKLCH (dort wirken alle Töne gleich kräftig) =====
  const SPITZE = [[0, 0.63], [29, 0.63], [55, 0.72], [85, 0.80], [110, 0.84], [142, 0.80], [170, 0.79], [195, 0.79], [230, 0.66], [264, 0.50], [295, 0.53], [328, 0.66], [360, 0.63]];   // in dieser Helligkeit ist der Ton am kräftigsten
  function oklch(L, C, h) {
    const b = h * Math.PI / 180; for (; ; C *= 0.95) {
      const x = C * Math.cos(b), y = C * Math.sin(b), l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (L - 0.0894841775 * x - 1.2914855480 * y) ** 3;
      const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s]; if (C < 0.004 || c.every(v => v > -0.004 && v < 1.01)) return c.map(sat);
    }
  }
  const rund = h => ((h % 360) + 360) % 360, abstand = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  const TON = [[14, 'Pink'], [42, 'Rot'], [72, 'Orange'], [104, 'Gold'], [130, 'Limette'], [162, 'Grün'], [205, 'Türkis'], [245, 'Hellblau'], [282, 'Blau'], [314, 'Violett'], [346, 'Magenta'], [361, 'Pink']], tonName = h => TON.find(x => rund(h) < x[0])[1];
  function farbe(h, heiss, akzent, satt) {
    h = rund(h); let i = 1; while (SPITZE[i][0] < h) i++; const [h0, a] = SPITZE[i - 1], [h1, b] = SPITZE[i], L = mix(a, b, (h - h0) / (h1 - h0));
    return [oklch(0.22, 0.10 * (0.3 + 0.7 * satt), h - 12), oklch(mix(0.72, L, satt), 0.30 * satt, h), oklch(0.91, 0.04 + 0.11 * satt, h + heiss), oklch(0.74, 0.26, h + akzent)];
  }
  // Farbwelt einer Show: nach welcher Regel der Farbton von Kapitel zu Kapitel wandert
  function farbwelt(r, h0, ohneSilber) {
    const art = eins(r, ['nachbarn', 'nachbarn', 'gegenpol', 'gegenpol', 'dreiklang', 'reise', ohneSilber ? 'reise' : 'silber']), d = pm(r), heiss = zw(r, 22, 70) * pm(r), akzent = zw(r, 115, 215), nb = [0, 30, -30, 55, 15, -50, 40, -15];
    return { art, h0, nimm(i, drop) {
      const h = art === 'nachbarn' ? h0 + nb[i % 8] * d + (drop ? 180 : 0) : art === 'gegenpol' ? h0 + 180 * (i % 2) + 12 * i * d : art === 'dreiklang' ? h0 + 120 * (i % 3) * d + 9 * i : art === 'reise' ? h0 + 47 * i * d : h0 + 20 * (i % 3) * d;
      const satt = art === 'silber' && !drop ? 0.22 : 1; return { h: rund(h), name: satt < 0.5 ? 'Silber' : tonName(h), f: farbe(h, heiss, akzent, satt) };
    } };
  }
  const PINSEL = { staub: [0.74, 1.0, 0.0], fein: [1.0, 1.0, 0.0], perlen: [1.05, 0.7, 1.0], striche: [0.85, 3.4, 0.1], grob: [1.55, 1.3, 0.25] };   // Korn, Strichlänge, Perlen

  const mittel = (D, c, t0, t1) => { let s = 0, n = 0; for (let i = Math.max(0, Math.floor(t0 * D.fps)); i < Math.min(D.n, t1 * D.fps); i += 15) { s += D.d[i * D.ch + c]; n++; } return n ? s / 255 / n : 0; };
  // Was für ein Track ist das? Viel 303 holt die Blume, viele Flächen holen die weiten Formen, viele Hats die zackigen
  function handschrift(D) {
    const a = mittel(D, 2, 0, D.dauer), f = mittel(D, 9, 0, D.dauer), h = mittel(D, 8, 0, D.dauer);
    const w = { blume: 0.1 + 1.8 * a, seide: 0.7 + f, hopf: 0.7 + f, galaxie: 0.7 + f, land: 0.8 + f, kugel: 0.8 + 0.7 * h, ringe: 0.8 + 0.7 * h, gitter: 0.8 + 0.7 * h, klang: 0.8 + 0.7 * h }; return form => w[form] || 1;
  }


  // ===== Die Auslosung =====  zuletzt = die letzten Shows [{f: erste Form, d: Form im ersten Drop, h: Farbton, p: Pinsel, a: Regel der Farbwelt, b: 303-Band}], neueste zuerst
  function entwurf(D, r, zuletzt, T) {
    const hs = handschrift(D), alle = Object.keys(FORM), nicht = (feld, n) => new Set(zuletzt.map(z => z[feld]).filter(Boolean).slice(0, n)), passt = (f, typ) => PASST[f][TYPEN.indexOf(typ)] * hs(f);
    const altD = nicht('d', 3), altF = nicht('f', 6), erst = T.length && ART[T[0].typ] ? T[0].typ : 'intro';
    const held = waehle(r, alle, f => altD.has(f) ? 0 : passt(f, 'drop')), zweit = waehle(r, alle, f => f === held || altD.has(f) ? 0 : passt(f, 'drop'));
    const anfang = erst === 'drop' ? held : waehle(r, alle, f => altF.has(f) || f === held || f === 'blume' ? 0 : passt(f, erst));
    // Besetzung: nur gut die Hälfte aller Formen spielt mit, darum sieht jede Show anders aus. Für jeden Abschnitt müssen genug dabei sein
    const B = new Set([held, zweit, anfang]); for (const [typ, n] of [['groove', 3], ['break', 2], ['buildup', 2], ['outro', 1], ['groove', 1]]) for (let i = 0; i < n; i++) { const f = waehle(r, alle, f => B.has(f) ? 0 : passt(f, typ)); if (f) B.add(f); }
    let h = 0; for (let i = 0; i < 40; i++) { h = 360 * r(); if (zuletzt.slice(0, 3).every((z, j) => abstand(h, z.h) > 75 - 20 * j)) break; }
    const altP = nicht('p', 1), altB = nicht('b', 2), ba = [['ring', 0, eins(r, [1, 3, 4, 5, 6, 8])], ['spirale', 2, eins(r, [1, 2, 3, 4])], ['fluegel', 3, eins(r, [1, 2, 3])], ['spule', 4, eins(r, [1, 2, 3])]];
    const b1 = waehle(r, ba, b => altB.has(b[0]) ? 0 : 1), b2 = waehle(r, ba, b => b === b1 ? 0 : 1);   // jede Show zeigt die 303 auf zwei Arten, die erste davon gab es zuletzt nicht
    return { held, zweit, anfang, besetzung: [...B], passt, farben: farbwelt(r, h, nicht('a', 2).has('silber')), pinsel: waehle(r, Object.keys(PINSEL), p => altP.has(p) ? 0 : p === 'fein' ? 2 : 1), kick: eins(r, [0, 0, 1, 2]), funken: eins(r, [0, 1, 2]), muster: eins(r, [0, 1, 2, 3, 4, 4]), viel: zw(r, 0.55, 1.35), spuren: new Set(Object.keys(SPUR).filter(() => r() < 0.6)), baender: [b1, b2], auftritt: eins(r, ['fliegen', 'wachsen', 'staub']) };
  }

  // Abschnitte mit den gezählten Kicks abgleichen. Ein „Drop“ ohne Kick ist noch der Aufbau davor. Umgekehrt ist es ein Drop, wo der Kick nach mindestens vier Takten Pause voll einsetzt oder das Ohr einen Drop
  // gehört hat (D.aufbau), auch wenn der Abschnitt Groove heißt: davon werden die ersten 8 Takte zum Drop. Anlass: Bei einem echten Track stand der erste Drop bei 15 s, gehört hatte ihn das Ohr bei 28 s.
  const kicksIn = (D, a, b) => { let n = 0; for (let i = 0; i < D.kicks.length; i += 2) if (D.kicks[i] >= a && D.kicks[i] < b) n++; return n; };
  function abgleich(D, bar) {
    const T = D.teile.map(s => Object.assign({}, s)), B = D.beatS, dichte = (a, b) => b - a < B ? 0 : kicksIn(D, a - 0.2 * B, b - 0.2 * B) * B / (b - a), vorn = s => dichte(s.t0, Math.min(s.t1, s.t0 + 4 * bar)), gehoert = s => !!D.aufbau && D.aufbau.drops.some(d => Math.abs(d.t - s.t0) < bar);
    if (D.kicks.length > 64) for (let i = 0; i < T.length; i++) {
      const s = T[i], n = T[i + 1], k = vorn(s);
      if (s.typ === 'drop' && k < 0.3 && !gehoert(s)) s.typ = n && vorn(n) > 0.6 ? 'buildup' : 'break';
      else if (s.typ === 'groove' && k > 0.7 && s.t0 > 3.5 * bar && (gehoert(s) || dichte(s.t0 - 4 * bar, s.t0) < 0.15)) { s.typ = 'drop'; if (s.t1 - s.t0 > 12 * bar) { T.splice(i + 1, 0, { typ: 'groove', t0: s.t0 + 8 * bar, t1: s.t1 }); s.t1 = s.t0 + 8 * bar; i++; } }
    }
    T.forEach((s, i) => { s.knall = s.typ === 'drop' && (!i || T[i - 1].typ !== 'drop' || gehoert(s)); }); return T;
  }

  // ===== Drehbuch =====
  function bauen(D, saat, zuletzt) {
    saat = saat === undefined ? zahl(D.name + '|' + D.dauer.toFixed(1)) : saat >>> 0; const r = wuerfel(saat), bar = 4 * D.beatS, T = abgleich(D, bar), S = entwurf(D, r, zuletzt || [], T), takt1 = D.beat0 + D.eins * D.beatS, K = [], benutzt = {};
    // Abschnitte auf höchstens 16 Takte teilen: länger bleibt keine Form unverändert stehen
    const teile = [], roh = [];
    for (const s of T) { if (s.typ === 'buildup' && s.t1 - s.t0 > 18 * bar) { roh.push({ typ: 'break', t0: s.t0, t1: s.t1 - 16 * bar }, { typ: 'buildup', t0: s.t1 - 16 * bar, t1: s.t1 }); } else roh.push(s); }   // ein Aufbau dauert höchstens 16 Takte, davor ist es noch Break
    for (const s of roh) {
      const takte = Math.max(1, Math.round((s.t1 - s.t0) / bar)), st = s.typ === 'buildup' ? 1 : Math.max(1, Math.ceil((takte - 4) / 16)); let a = s.t0;
      for (let i = 0; i < st; i++) { const e = i === st - 1 ? s.t1 : takt1 + bar * Math.round((s.t0 + (i + 1) * 16 * bar - takt1) / bar); if (e - a < 2 * bar && teile.length) { teile[teile.length - 1].t1 = e; } else teile.push({ typ: ART[s.typ] ? s.typ : 'groove', t0: a, t1: e, nr: i, knall: !i && !!s.knall }); a = e; }
    }
    if (!teile.length) teile.push({ typ: 'groove', t0: 0, t1: D.dauer, nr: 0 });
    const knall = i => !!teile[i] && !!teile[i].knall; let fi = 0, vor = null, dropNr = 0;
    teile.forEach((s, i) => {
      const drop = knall(i), rolle = n => n % 2 ? S.zweit : S.held, geheim = knall(i + 1) ? rolle(dropNr + (drop ? 1 : 0)) : null; let form;   // geheim = kommt gleich im Drop, wird vorher nicht verraten
      if (!i) form = S.anfang;
      else if (drop) { form = rolle(dropNr); if (form === vor.form) form = rolle(dropNr + 1); }
      else if (s.typ === 'buildup' && vor.form !== geheim && !KAMERA[vor.form].d && r() < 0.4) form = vor.form;
      else { const acid = mittel(D, 2, s.t0 - 8 * bar, s.t1), g = f => f === vor.form || f === geheim ? 0 : S.passt(f, s.typ) / (1 + 2.5 * (benutzt[f] || 0)) * (f === 'blume' ? Math.min(1, 4 * acid * acid) : 1); form = waehle(r, S.besetzung, g) || waehle(r, Object.keys(FORM), g); }
      benutzt[form] = (benutzt[form] || 0) + 1; if (vor && s.typ !== 'buildup') fi++; const KA = KAMERA[form], takte = (s.t1 - s.t0) / bar;
      const k = { t0: s.t0, t1: s.t1, typ: s.typ, knall: drop, form, farbe: vor && s.typ === 'buildup' ? vor.farbe : S.farben.nimm(fi, drop), saat: r(), dir: pm(r) };
      // Werte der Form: in langen Kapiteln verwandelt sie sich nach 8 Takten, die Klangfigur alle 4
      k.jeBar = form === 'klang' ? 4 : 8; k.v = []; const wn = form === 'klang' ? 4 : takte >= 12 ? 2 : 1; for (let j = 0; j < wn; j++) k.v.push(WERTE[form](r)); if (form === 'klang') k.v.forEach(x => { if (x[2] !== k.v[0][2]) { const y = [4, 6, 8, 5][Math.floor(r() * 4)]; x[0] = k.v[0][2] ? y : Math.min(6, y - 2); x[1] = k.v[0][2] ? 3 : y + 1; x[2] = k.v[0][2]; x[3] = k.v[0][2] ? 0.4 : x[3] < 0 ? -1 : 1; } });
      // Kopien sind klein: weniger Linien, sonst verschwimmen sie
      const duenner = { gitter: v => { v[0] = Math.min(v[0], 4); }, hopf: v => { v[1] = Math.max(5, Math.round(v[1] * 0.6)); }, kugel: v => { v[0] = Math.round(v[0] * 0.55); }, knoten: v => { v[2] = Math.min(v[2], 5); }, ringe: v => { v[0] = Math.min(v[0], 8); }, helix: v => { v[0] = Math.min(v[0], 2); } }[form];
      const oft = { intro: 0.35, groove: 0.5, break: 0.3, buildup: 0.3, drop: 0.55, outro: 0.3 }[s.typ] * S.viel; k.ord = anordnung(r, form, i ? oft : 0.5, drop ? Math.min(3, dropNr) : 0); if (duenner && k.ord.art !== 'allein') k.v.forEach(duenner);
      { const alle = SPUR_WAHL[s.typ], gut = alle.filter(x => S.spuren.has(x)), w = (gut.length > 1 ? gut : alle).filter(x => !vor || x !== vor.spur || alle.length < 2); k.spur = form === 'tunnel' || form === 'land' ? eins(r, ['flamme', 'klar', 'flamme']) : eins(r, w.length ? w : alle); }
      const q = SPUR[k.spur]; k.ink = [1 + (q.ink[0] - 1) * zw(r, 0.6, 1.5), q.ink[1] * zw(r, 0.5, 1.7), q.ink[2] * zw(r, 0.6, 1.5), q.ink[3]]; k.zug = [(q.zug || 0) * zw(r, 0.7, 1.4), form === 'tunnel' ? 0 : eins(r, [0.5, 1.5, 0.5, 0, 1]) * Math.PI]; k.sg = q.sg * zw(r, 0.7, 1.4);
      // Kamera: Startwinkel, Tempo, Kippung, Schräglage, Abstand am Anfang und am Ende des Kapitels (ganz nah heran nur, wenn die Form allein steht)
      k.g0 = vor ? zw(r, -0.6, 0.6) : zw(r, -3, 3); k.tempo = zw(r, 0.030, 0.085); k.ruck = s.typ === 'groove' || s.typ === 'drop' ? r() < 0.7 : false; k.neig = zw(r, KA.neig[0], KA.neig[1]); k.roll = KA.d || form === 'helix' ? 0 : zw(r, -0.45, 0.45);
      const fahrt = KA.d || k.ord.art === 'turm' ? 'steht' : eins(r, k.ord.art === 'allein' ? ['steht', 'hinein', 'heraus', 'nah', 'nah'] : ['steht', 'hinein', 'heraus']), nah = Math.max(KA.nah || 1, s.typ === 'drop' ? 0.74 : 0); k.ab = fahrt === 'hinein' ? [1.12, mix(nah, 1, 0.35)] : fahrt === 'heraus' ? [mix(nah, 1, 0.35), 1.10] : fahrt === 'nah' ? [nah, mix(nah, 1, 0.3)] : [1, 1];
      // 303-Band: drei von zehn Kapiteln bleiben ohne
      const bd = i ? eins(r, S.baender) : S.baender[0]; k.band = form === 'tunnel' ? [1, 1] : form === 'land' ? [0.4, 1] : form === 'blume' || r() < 0.3 ? [-1, 1] : [bd[1], bd[2]]; k.muster = [r() < 0.7 ? S.muster : eins(r, [0, 1, 2, 3, 4]), zw(r, 0.35, 0.85)];
      // Umbau: normal beginnt er einen Takt vorher und rastet auf der Eins ein; beim Drop erst mit dem Knall, in den Break hinein langsam
      k.vor = s.typ === 'drop' || s.typ === 'break' ? 0 : i ? bar : 0; k.nach = s.typ === 'drop' ? 1.0 * bar : s.typ === 'break' ? 2 * bar : 0.5 * bar;
      if (drop) dropNr++; K.push(k); vor = k;
    });
    // Aufbau vor jedem Drop: vom Beginn des Buildups (sonst die letzten 4 Takte) bis zum Drop. Echt ist er nach Break oder Buildup, oder wenn davor mindestens 4 Takte lang kein Kick war (dann ist es der erste Einsatz)
    const drops = [];
    K.forEach((k, i) => { if (!k.knall) return; const v = K[i - 1], t0 = v && v.typ === 'buildup' ? v.t0 : k.t0 - 4 * bar; let st = 0.6, da = false; if (D.aufbau) for (const d of D.aufbau.drops) if (Math.abs(d.t - k.t0) < 2 * bar) { st = Math.max(st, d.staerke); da = true; }
      drops.push({ t: k.t0, von: Math.max(0, t0), staerke: st, echt: !!v && (da || v.typ === 'buildup' || v.typ === 'break' || (k.t0 > 4 * bar && kicksIn(D, k.t0 - 4 * bar, k.t0 - 0.5 * D.beatS) < 2)) }); });
    const haupt = drops.length ? K.find(k => k.t0 === drops[0].t).form : S.held;
    return { D, K, drops, bar, takt1, saat, S, merke: { f: K[0].form, d: haupt, h: Math.round(K[0].farbe.h), p: S.pinsel, a: S.farben.art, b: S.baender[0][0] }, name: NAME[haupt] + ' in ' + S.farben.nimm(0, false).name,
      text: '#' + saat.toString(16) + ' ' + S.farben.art + ', ' + S.pinsel + ', Kick ' + S.kick + ', Auftritt ' + S.auftritt + ' | ' + K.map(k => Math.floor(k.t0 / 60) + ':' + String(Math.floor(k.t0 % 60)).padStart(2, '0') + ' ' + k.typ + ' = ' + k.form + (k.ord.art === 'allein' ? '' : ' ' + k.ord.k[1] + '×' + k.ord.art) + '/' + k.farbe.name + '/' + k.spur).join(' · ') };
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

  // Drehung eines Kapitels seit seinem Anfang: im Groove Schlag für Schlag, sonst fließend
  const gang = (k, D, t) => { const b = (t - k.t0) / D.beatS, n = Math.floor(b); return k.dir * k.tempo * (k.ruck ? n + 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, (b - n) * 2.2)) : b); };
  const lage = (k, D, t) => { const KA = KAMERA[k.form], g = gang(k, D, t); return KA.gier ? [k.g0 + g, k.roll] : KA.d || k.form === 'auge' ? [0, k.roll] : [0, k.roll + 0.6 * g]; };   // was nicht um die Hochachse dreht, dreht sich wie ein Rad
  const voll = x => 2 * Math.PI * Math.round(x / (2 * Math.PI));

  // ===== Ein Bild =====  B = Drehbuch, t = Trackzeit, dt = Dauer des Bildes, uhr = laufende Zeit, asp = Breite/Höhe
  function bild(B, t, dt, uhr, asp, n) {
    const { D, K, bar, takt1, S } = B, bp = (t - takt1) / D.beatS, platz = ((bp % 4) + 4) % 4, im = bp - Math.floor(bp), R = {};
    let i = 0; while (i < K.length - 1 && t >= K[i + 1].t0) i++;
    let a = K[i], b = K[i], m = 1; const nx = K[i + 1];
    if (nx && nx.vor && t > nx.t0 - nx.vor) { b = nx; m = (t - nx.t0 + nx.vor) / (nx.vor + nx.nach); } else if (i > 0 && t < a.t0 + a.nach) { b = a; a = K[i - 1]; m = (t - b.t0 + b.vor) / (b.vor + b.nach); }
    const M = weich(m), A = ART[a.typ], E = ART[b.typ], w = k => Array.isArray(A[k]) ? mixA(A[k], E[k], M) : mix(A[k], E[k], M), jetzt = m >= 0.5 ? b : a;
    // Aufbau und Drop
    let auf = 0, kurz = 0, seit = 99, staerke = 0; for (const d of B.drops) { if (t >= d.t) { seit = t - d.t; staerke = d.staerke * (d.echt ? 1 : 0.6); } else if (d.echt && t > d.von) { const x = (t - d.von) / (d.t - d.von); auf = Math.pow(x, 1.7); kurz = sat(1 - (d.t - t) / D.beatS); } }
    const s = c => schau(D, t, c), ki = vorbei(D.kicks, 2, t), kick = ki >= 0 ? D.kicks[ki * 2 + 1] * Math.exp(-(t - D.kicks[ki * 2]) * 7) : 0, kS = w('kick');
    R.kicks = []; for (let j = 0; j < 4; j++) { const q = ki - j; R.kicks.push(q >= 0 ? t - D.kicks[q * 2] : 9, q >= 0 ? D.kicks[q * 2 + 1] * kS : 0, 0, 0); }
    const hi = vorbei(D.hats, 3, t); R.hats = new Array(32).fill(0); for (let j = 0; j < 8; j++) { const q = hi - j, z = ((q % 8) + 8) % 8; if (q >= 0) { R.hats[z * 4] = t - D.hats[q * 3]; R.hats[z * 4 + 1] = D.hats[q * 3 + 1]; R.hats[z * 4 + 2] = D.hats[q * 3 + 2]; R.hats[z * 4 + 3] = q; } else R.hats[z * 4] = 9; }
    R.zeit = [t, dt, uhr % 4096, (uhr * 7.13) % 1]; R.takt = [bp, im, platz / 4, D.beatS];
    R.m1 = [s(0), kick * kS, s(2), s(3)]; R.m2 = [s(4), s(5), s(6), s(8)]; R.m3 = [s(9), s(10), s(11), s(14)]; R.m4 = [s(12) * 2 - 1, auf, seit, staerke];
    R.form = [FORM[a.form], FORM[b.form], a === b ? 1 : sat(m), b.saat];
    const werte = k => k.v[Math.max(0, Math.min(k.v.length - 1, Math.floor((t - k.t0) / (k.jeBar * bar) + 1e-4)))]; R.va = werte(a); R.vb = werte(b); R.ka = a.ord.k; R.kb = b.ord.k;
    const P = PINSEL[S.pinsel]; R.pin = [...P, S.kick]; R.mus = [jetzt.muster[0], mix(a.muster[1], b.muster[1], M), S.funken, jetzt.band[1]];
    // Auftritt: Die erste Form wächst aus einem Punkt, setzt sich aus Staub zusammen oder fliegt direkt an ihren Platz
    const anf = !B.ruhe && i === 0 ? weich(t / (2.5 * bar)) : 1, wachs = S.auftritt === 'wachsen' ? 0.03 + 0.97 * anf : 1;
    // Nach dem Knall setzen sich die Scherben erst langsam zur neuen Form zusammen
    const wieder = (seit < 3 * bar ? 0.03 + 0.97 * weich(seit / (1.25 * bar)) : 1) * (S.auftritt === 'staub' ? 0.05 + 0.95 * anf : 1);
    R.dyn = [w('feder') * wieder * (1 + 1.5 * auf + 9 * kurz), w('daempf') * (0.45 + 0.55 * wieder) * (1 + 1.6 * kurz), w('strom') * (1 + 1.2 * auf) * (0.7 + 0.6 * s(11)), w('sg')];
    // Kamera
    const KA = KAMERA[a.form], KE = KAMERA[b.form], eng = Math.min(1, asp * 1.28), weg = (k, c, art) => c.d || c.r * k.ord.r * art.weit * mix(k.ab[0], k.ab[1], weich((t - k.t0) / (k.t1 - k.t0))) / (Math.tan(c.fov * Math.PI / 360) * eng);
    const schweif = [Math.sin(uhr * 0.23) * 0.06 + Math.sin(uhr * 0.41 + 1) * 0.03, Math.sin(uhr * 0.19 + 2) * 0.07], dreh2 = 4 * Math.PI * Math.pow(auf, 1.6);
    // Das Auge schaut sich um: alle 2 Takte ein neuer Blickpunkt, schnell hin, dann ruhig
    const blickNr = Math.floor(bp / 8), blickX = weich((bp / 8 - blickNr) * 9), ecke = (q, z) => [(((Math.sin(q * 127.1 + z * 9) * 43758.5) % 1 + 1) % 1 - 0.5) * 1.1, (((Math.sin(q * 311.7 + z * 7) * 24634.6) % 1 + 1) % 1 - 0.5) * 0.8], blick = k => mixA(ecke(blickNr - 1, k.saat), ecke(blickNr, k.saat), blickX);
    // Drehung von Kapitel zu Kapitel auf dem kürzesten Weg: ganze Umdrehungen Unterschied fallen weg (am Kapitelanfang gemessen, darum springt dabei nichts)
    const la = lage(a, D, t), lb = lage(b, D, t); if (a !== b) { const a0 = lage(a, D, b.t0), b0 = lage(b, D, b.t0); la[0] -= voll(a0[0] - b0[0]); la[1] -= voll(a0[1] - b0[1]); }
    const quer = k => k.form === 'helix' && k.ord.art !== 'stern' && asp > 1.15 ? Math.PI / 2 : 0;   // im Querformat liegt die Helix
    const pendel = (k, c) => k.form === 'auge' ? blick(k) : c.d ? [0, 0] : c.gier ? [0, 0.18 * Math.sin(uhr * 0.13 + 6 * k.saat)] : [0.45 * Math.sin(uhr * 0.17), 0.15 * Math.sin(uhr * 0.13)], pa = pendel(a, KA), pb = pendel(b, KE), frei = mix(KA.gier, KE.gier, M);
    const zu = (1 - 0.42 * auf) * (1 - 0.93 * kurz * kurz) * wachs;
    R.dreh = [mix(la[0] + pa[0], lb[0] + pb[0], M) + dreh2 * frei, mix(a.neig + pa[1], b.neig + pb[1], M), 0.10 * Math.sin(uhr * 0.11) + mix(la[1] + quer(a), lb[1] + quer(b), M) + dreh2 * (1 - frei), zu];
    const fov = mix(KA.fov, KE.fov, M) * (1 - 0.045 * kick * kS + 0.10 * Math.exp(-seit * 2.2) * staerke), d = mix(weg(a, KA, A), weg(b, KE, E), M) * (1 - 0.10 * auf);
    const C = kamera([schweif[0], schweif[1], d], 0.02 * Math.sin(uhr * 0.31), -schweif[1] / d, 0.03 * Math.sin(uhr * 0.17), fov * Math.PI / 180, asp);
    R.vp = C.vp; R.kamR = [...C.r, 1 / Math.tan(fov * Math.PI / 360)]; const fern = KE.d ? 3.2 : d; R.kamU = [...C.u, mix(KA.d ? 3.2 : d, fern, M)]; R.kamP = [schweif[0], schweif[1], d, 0.010];
    // Farben
    const PA = a.farbe.f, PE = b.farbe.f; for (let j = 0; j < 4; j++) R['f' + j] = [...mixA(PA[j], PE[j], M), 1];
    // Spur, auf die echte Bildrate umgerechnet. Sie verblasst zur mittleren Farbe des Kapitels hin (die bleibt am längsten stehen)
    const SA = SPUR[a.spur], SE = SPUR[b.spur], fm = mixA(PA[1], PE[1], M), fx = Math.max(...fm), ab0 = mix(SA.ab, SE.ab, M), ab = fm.map(x => 1 - (1 - ab0) * (1.55 - 0.75 * Math.sqrt(x / fx)));
    const q = Math.min(3, Math.max(0.25, dt * 60)), ink = mixA(a.ink, b.ink, M), zoom = ink[0] + w('ikick') * kick - 0.012 * auf + 0.07 * Math.exp(-seit * 3.0) * staerke;
    // Die Resonanz der 303 schärft das Ätzen, das Quietschen treibt die Strömung, der Takt dreht
    R.ink = [Math.pow(zoom, q), ink[1] * b.dir * q * (0.6 + 1.4 * s(2)), ink[2] * q * (0.8 + 1.0 * s(5)), ink[3] * Math.min(1, q) * (0.75 + 0.7 * s(4))]; R.ink2 = [...ab.map(x => Math.pow(x, q)), mix(SA.fr, SE.fr, M) * q * w('spur')];
    R.ink3 = [mix(a.zug[0], b.zug[0], M) * q, 0.002 * q, 2.2, mix(a.sg, b.sg, M)]; R.mix0 = w('mix'); R.mix0[3] *= 0.90 + 0.42 * Math.min(1.3, kick * kS); R.mix0[3] *= 1 - 0.88 * kurz * kurz * kurz;   // der letzte halbe Schlag vor dem Drop: Atempause, es wird dunkel
    R.welle = [0.04 + seit * 1.9, 0.07 + 0.10 * seit, staerke * 1.15 * Math.exp(-seit * 2.0) * (seit < 3 ? 1 : 0), jetzt.zug[1]]; R.stil = [mix(SA.sw, SE.sw, M), 0.55, mix(KA.d ? 0 : 1, KE.d ? 0 : 1, M), 0.30 * kick * kS];
    R.mix1 = [0.010 + 0.020 * kick * kS + 0.05 * Math.exp(-seit * 3) * staerke, 0.35, 1.6 * Math.exp(-seit * 6) * staerke, 1];
    R.band = [jetzt.band[0], jetzt.band[0] === 1 ? 0.72 : 1.16, 0.42, 0.030];
    R.trk = [D.n, D.spN, Math.min(1.75, Math.max(1, Math.pow(1 / asp, 0.72))), 0.0012 * q];
    R.bild = [asp, 0.16 * 200000 / n * mix(KA.hell * a.ord.hell, KE.hell * b.ord.hell, M) * Math.pow(P[0], -1.7), 0.0052, n]; R.kapitel = i; return R;
  }

  // ===== Ruhebild, solange kein Track geladen ist: vier ausgeloste Formen zu einer erfundenen, leisen Mitschrift =====
  function ruhe(saat, zuletzt) {
    const N = 60 * 170, d = new Uint8Array(N * 16), sp = new Uint8Array(N / 2 * 32), w = (x, a) => 0.5 + 0.5 * Math.sin(x * a);
    for (let i = 0; i < N; i++) { const t = i / 60, q = i * 16; d[q + 2] = 110 + 70 * w(t, 0.31); d[q + 3] = 90 + 110 * w(t + 3 * Math.sin(t * 0.07), 1.7); d[q + 4] = 90; d[q + 9] = 120; d[q + 10] = 128; d[q + 11] = 40 + 40 * w(t, 0.13); d[q + 12] = d[q + 15] = 128; d[q + 14] = 120; }
    for (let i = 0; i < N / 2; i++) for (let b = 0; b < 32; b++) sp[i * 32 + b] = 255 * Math.pow(w(i / 30 * 0.6 + b * 0.55, 1) * w(i / 30 * 0.23 - b * 0.31, 1), 1.4);
    const D = { v: 0, name: 'Ruhe', dauer: 168, raster: true, bpm: 100, beatS: 0.6, beat0: 0, eins: 0, teile: [0, 1, 2, 3].map(i => ({ typ: 'intro', t0: i * 42, t1: (i + 1) * 42 })), aufbau: null, fps: 60, ch: 16, n: N, d, bands: 32, spN: N / 2, spFps: 30, sp, kicks: new Float32Array(0), hats: new Float32Array(0) };
    const X = bauen(D, saat === undefined ? 1 : saat, zuletzt); X.ruhe = true; return X;
  }
  return { bauen, bild, ruhe, FORM, NAME, KAMERA, WERTE, KANN, ART, SPUR, PINSEL, farbe, tonName };
})();
if (typeof module !== 'undefined') module.exports = REGIE;
