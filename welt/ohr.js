// Neue Welt · Teil 2: Ohr
// Hört einen Track EINMAL komplett durch, bevor er spielt, und schreibt alles auf: 60 Mal pro Sekunde, was Kick, 303, Hats und Flächen gerade tun,
// 30 Mal pro Sekunde das ganze Klangbild in 32 Bändern, dazu Takt, Abschnitte, Drops, jeden Kick und jeden Hat-Schlag mit Zeit und Stärke.
// Beim Abspielen wird nur noch nachgeschlagen. Das Bild kennt also auch die Zukunft, und das Handy rechnet beim Spielen keinen Ton mehr.
const OHR = (() => {
  const V = 5;                                            // Fassung der Mitschrift: steigt, wenn sich etwas ändert (alte Einträge werden dann neu gehört)
  const FPS = 60, CH = 16, BANDS = 32, SP = 2;            // Werte pro Bild, Bänder, Klangbild jedes 2. Bild
  const KANAL = { kick: 0, kickHit: 1, acid: 2, acidCut: 3, acidReso: 4, acidSq: 5, hats: 6, hatsHit: 7, hatsD: 8, pads: 9, padsP: 10, neu: 11, pan: 12, breite: 13, pegel: 14, seite: 15 };
  const VERSATZ = 0.03;                                   // das Analyse-Fenster hört Anschläge ca. 30 ms zu spät: beim Aufschreiben vorziehen
  let rec = null;

  // Die Klangrollen laufen in ../js/14b-partitur.js einmal über den ganzen Track. Hier wird jedes Bild davon mitgeschrieben.
  const akOrig = akCreate;
  akCreate = function (sr, n) {
    const S = akOrig(sr, n); if (!rec) return S;
    const schritt = S.step, r = rec, hz = sr / n, top = Math.min(n / 2 - 2, Math.floor(16000 / hz));
    const lo = new Int32Array(BANDS), hi = new Int32Array(BANDS);
    for (let b = 0; b < BANDS; b++) { lo[b] = Math.max(1, Math.min(top, Math.round(35 * Math.pow(15000 / 35, b / BANDS) / hz))); hi[b] = Math.max(lo[b], Math.min(top, Math.round(35 * Math.pow(15000 / 35, (b + 1) / BANDS) / hz) - 1)); }
    let kv = 0, hv = 0;
    S.step = function (spec, t, dt, grid, st) {
      const o = schritt(spec, t, dt, grid, st), i = Math.round(t * FPS / 1000); if (i >= r.max) return o;
      const q = i * CH, d = r.d, s = S.side; r.n = Math.max(r.n, i + 1);
      d[q] = o.kick_env; d[q + 1] = o.kick_hit; d[q + 2] = o.acid_env; d[q + 3] = o.acid_cutoff; d[q + 4] = o.acid_reso; d[q + 5] = o.acid_squelch;
      d[q + 6] = o.hats_env; d[q + 7] = o.hats_hit; d[q + 8] = o.hats_density; d[q + 9] = o.pads_env; d[q + 10] = o.pads_pitch; d[q + 11] = o.ak_novelty;
      d[q + 12] = 0.5 + 0.5 * o.ak_pan; d[q + 13] = o.ak_width; d[q + 14] = S.totRef > 0 ? Math.min(1, S.total / S.totRef) : 0; d[q + 15] = 0.5 + 0.5 * s.hats_side;
      if (o.kick_hit > kv + 0.05) r.kicks.push(t / 1000 - VERSATZ, o.kick_hit);
      if (o.hats_hit > hv + 0.05) r.hats.push(t / 1000 - VERSATZ, o.hats_hit, s.hats_side);
      kv = o.kick_hit; hv = o.hats_hit;
      if (i % SP === 0) { const p = (i / SP) * BANDS; for (let b = 0; b < BANDS; b++) { let m = -200; for (let k = lo[b]; k <= hi[b]; k++) if (spec[k] > m) m = spec[k]; r.sp[p + b] = m; } }
      return o;
    };
    return S;
  };

  // ===== Raster nachziehen =====
  // Der Scan legt das Raster auf den Bass. Bei rollenden Basslinien liegt es dadurch bis zu 60 ms neben dem Kick (Test-Track). Der Anschlag eines Kicks fällt aber
  // in den ersten Millisekunden durch den Bereich 150 bis 600 Hz, der rollende Bass nicht: alle Schläge übereinanderlegen und dort den Anschlag suchen.
  // Danach dasselbe in Stücken von 64 Schlägen, damit auch ein winziger Tempofehler bis zum Track-Ende nicht wegläuft.
  async function rasterNachziehen(buf, A, noch) {
    const sr = buf.sampleRate, hop = Math.round(sr * 0.0025), n = Math.floor(buf.length / hop), L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, hopS = hop / sr;
    const bq = (hochpass, f) => { const w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al, k = hochpass ? (1 + c) / 2 : (1 - c) / 2; return [k / a0, (hochpass ? -2 : 2) * k / a0, k / a0, -2 * c / a0, (1 - al) / a0]; };
    const [a0, a1, a2, a3, a4] = bq(true, 150), [b0, b1, b2, b3, b4] = bq(false, 600), [c0, c1, c2, c3, c4] = bq(false, 110), e = new Float32Array(n), tief = new Float32Array(n);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0;
    for (let i = 0; i < n; i++) {
      let s = 0, q = 0; for (let j = i * hop, z = j + hop; j < z; j++) { const x = 0.5 * (L[j] + R[j]), u = c0 * x + c1 * x1 + c2 * x2 - c3 * u1 - c4 * u2, v = c0 * u + c1 * u1 + c2 * u2 - c3 * v1 - c4 * v2; u2 = u1; u1 = u; v2 = v1; v1 = v; q += v * v;
        const y = a0 * x + a1 * x1 + a2 * x2 - a3 * y1 - a4 * y2, o = b0 * y + b1 * y1 + b2 * y2 - b3 * z1 - b4 * z2; x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = o; s += o * o; }
      e[i] = Math.sqrt(s / hop); tief[i] = Math.sqrt(q / hop); if ((i & 1023) === 0) { if (!noch()) return; await scanYield(); }
    }
    const ref = Float32Array.from(e).sort()[Math.floor(n * 0.95)] || 1e-6, eps = 0.05 * ref, d = new Float32Array(n);
    for (let i = 4; i < n; i++) { const v = Math.log((e[i] + eps) / (0.25 * (e[i - 1] + e[i - 2] + e[i - 3] + e[i - 4]) + eps)); d[i] = v > 0 ? v * Math.min(1, e[i] / ref) : 0; }
    rec.anschlag = { d, hopS, tief };
    const B = 96, suche = (i0, i1, mitte, weit) => {
      const p = new Float32Array(B), g = new Float32Array(B);
      for (let i = i0; i < i1; i++) { if (!d[i]) continue; const x = ((i + 0.5) * hopS - A.beat0) / A.beatS; p[Math.floor((x - Math.floor(x)) * B) % B] += d[i]; }
      for (let b = 0; b < B; b++) g[b] = 0.25 * p[(b + B - 1) % B] + 0.5 * p[b] + 0.25 * p[(b + 1) % B];
      let best = 0, bv = -1, mean = 0; for (let b = 0; b < B; b++) mean += g[b] / B;
      for (let k = Math.round((mitte - weit) * B); k <= Math.round((mitte + weit) * B); k++) { const v = g[((k % B) + B) % B]; if (v > bv) { bv = v; best = k; } }
      const l = g[((best - 1) % B + B) % B], r = g[((best + 1) % B + B) % B], den = l - 2 * bv + r;
      return { o: (best + (den < 0 ? 0.5 * (l - r) / den : 0)) / B, h: mean > 0 ? bv / mean : 0 };
    };
    const G = suche(0, n, 0, 0.2); if (G.h < 1.8) return rea('Raster: kein klarer Kick-Anschlag, bleibt wie gemessen');
    const st = Math.round(64 * A.beatS / hopS), P = [];
    for (let i = 0; i + st <= n; i += st) { const q = suche(i, i + st, G.o, 0.06); if (q.h > 2.2) P.push([(i + st / 2) * hopS / A.beatS, q.o, q.h]); }
    let b = 0, a = G.o;
    if (P.length >= 3) {
      const med = P.map(q => q[1]).sort((x, y) => x - y)[P.length >> 1], Q = P.filter(q => Math.abs(q[1] - med) < 0.05);
      let w = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (const [x, y, h] of Q) { w += h; sx += h * x; sy += h * y; xx += h * x * x; xy += h * x * y; }
      const det = w * xx - sx * sx; if (Q.length >= 3 && det > 0) { b = (w * xy - sx * sy) / det; a = (sy - b * sx) / w; if (Math.abs(b) > 0.0004) { b = 0; a = med; } } else a = med;
    }
    const alt = A.beat0; A.beat0 += a * A.beatS; A.beatS *= 1 + b;
    while (A.beat0 < 0) { A.beat0 += A.beatS; A.barPhase = ((A.barPhase || 0) + 3) % 4; }
    rea('Raster nachgezogen: ' + Math.round((A.beat0 - alt) * 1000) + ' ms, Anschlag ' + G.h.toFixed(1) + '-fach über dem Mittel' + (b ? ', Tempo ' + (60 / A.beatS).toFixed(3) + ' BPM' : ''));
  }
  // Jeder Schlag einzeln: Kommt dort ein Anschlag (150 bis 600 Hz) und liegt direkt danach der volle Tiefbass darunter (unter 110 Hz, höchstens 12 dB leiser als bei
  // den üblichen Kicks des Tracks)? Dann ist es ein Kick. Ohne die Bass-Probe zündete bei einem echten Track ein Stimm-Schnipsel den Drop zwei Schläge zu früh.
  // Die Klangrollen verpassen bei rollendem Bass einzelne Kicks (Test-Track: jeder dritte), am Raster gemessen nicht.
  function kicksAmRaster(A, r) {
    const a = r.anschlag; if (!a) return null; const { d, hopS, tief } = a, K = [], n = Math.floor((d.length * hopS - A.beat0) / A.beatS), an = new Float32Array(Math.max(0, n)), dr = new Float32Array(Math.max(0, n)), ro = new Float32Array(Math.max(0, n)), fe = Math.round(0.05 / hopS);
    for (let k = 0; k < n; k++) {
      const t = A.beat0 + k * A.beatS; let m = 0; for (let i = Math.max(0, Math.round((t - 0.018) / hopS)); i <= Math.min(d.length - 1, Math.round((t + 0.03) / hopS)); i++) if (d[i] > m) m = d[i];
      let b = 0; for (let i = Math.max(0, Math.round(t / hopS)), z = Math.min(d.length - fe, Math.round((t + 0.5 * A.beatS) / hopS)); i < z; i += 4) { let s = 0; for (let j = 0; j < fe; j++) s += tief[i + j] * tief[i + j]; s = Math.sqrt(s / fe); if (s > b) b = s; }
      let h = 0; for (let j = 0; j < 5; j++) { const i = Math.round((t + 0.03 + VERSATZ + j * 0.016) * FPS); if (i < r.n) h = Math.max(h, r.d[i * CH]); }   // was die Klangrolle „Kick“ dazu sagt (hält Basslinien im Break heraus)
      an[k] = m; dr[k] = b; ro[k] = h;
    }
    if (n < 16) return null; const q = (x, p) => Float32Array.from(x).sort()[Math.floor(x.length * p)] || 1e-6, rA = q(an, 0.7), rD = q(dr, 0.7), rR = q(ro, 0.7);
    for (let k = 0; k < n; k++) if (an[k] > 0.3 * rA && dr[k] > 0.25 * rD && ro[k] > 0.5 * rR) K.push(A.beat0 + k * A.beatS, Math.max(0.55, Math.min(1, 0.45 + 0.35 * an[k] / rA + 0.2 * dr[k] / rD)));
    return K.length / 2 >= 8 ? K : null;
  }
  const ptOrig = partiturRollen;
  partiturRollen = async function (buf, A, noch, report) { if (rec && A.beatS > 0) { try { await rasterNachziehen(buf, A, noch); } catch (e) { err('Raster nachziehen: ' + (e && e.message || e)); } } return ptOrig(buf, A, noch, report); };

  // ===== Takt-Eins und Abschnitte einrasten =====
  // Kommt der Kick nach einer Pause zurück, ist das fast immer die Takt-Eins. Diese Stellen stimmen ab, wo die Eins liegt (Gewicht nach Länge der Pause).
  // Danach rastet jeder Abschnitt auf seinen Takt ein, ein Drop genau auf den ersten Kick nach der Pause.
  function einrasten(A, kicks) {
    const B = A.beatS, idx = t => Math.round((t - A.beat0) / B), K = []; for (let i = 0; i < kicks.length; i += 2) K.push(idx(kicks[i]));
    const wieder = []; for (let i = 1; i < K.length; i++) { const p = K[i] - K[i - 1]; if (p >= 5) wieder.push([K[i], p]); }
    const v = [0, 0, 0, 0], m = x => ((x % 4) + 4) % 4; v[m(A.barPhase || 0)] += 1; for (const [k, p] of wieder) v[m(k)] += Math.min(3, p / 8);
    let eins = 0; for (let i = 1; i < 4; i++) if (v[i] > v[eins]) eins = i;
    const S = A.sections; let verschoben = eins !== m(A.barPhase || 0); A.barPhase = eins;
    for (let i = 1; i < S.length; i++) {
      let k = eins + 4 * Math.round(((S[i].t0 - A.beat0) / B - eins) / 4);
      if (S[i].type === 'drop' || S[i - 1].type === 'break' || S[i - 1].type === 'buildup') { let best = null; for (const [q, p] of wieder) if (p >= 6 && Math.abs(q - (S[i].t0 - A.beat0) / B) <= 6 && (best === null || Math.abs(q - k) < Math.abs(best - k))) best = q; if (best !== null) k = best; }
      const t = A.beat0 + k * B; if (t > S[i - 1].t0 + B) { S[i].t0 = t; S[i - 1].t1 = t; }
    }
    if (A.aufbau) for (const d of A.aufbau.drops) { let b = null; for (const [q, p] of wieder) { const t = A.beat0 + q * B; if (p >= 3 && Math.abs(t - d.t) < 6 * B && (b === null || Math.abs(t - d.t) < Math.abs(b - d.t))) b = t; } d.t = b !== null ? b : A.beat0 + (eins + 4 * Math.round(((d.t - A.beat0) / B - eins) / 4)) * B; }
    return verschoben;
  }

  const u8 = x => x <= 0 ? 0 : x >= 1 ? 255 : Math.round(x * 255);
  function fertig(A, r, name) {
    const n = r.n, m = Math.floor((n - 1) / SP) + 1, off = Math.round(VERSATZ * FPS);
    const d = new Uint8Array(n * CH), sp = new Uint8Array(m * BANDS);
    for (let i = 0; i < n; i++) { const j = Math.min(n - 1, i + off) * CH; for (let c = 0; c < CH; c++) d[i * CH + c] = u8(r.d[j + c]); }
    // Klangbild: jedes Band auf seinen eigenen Bereich im Track strecken, sonst wäre oben immer alles dunkel und unten alles hell
    const v = new Float32Array(m), os = Math.round(off / SP);
    for (let b = 0; b < BANDS; b++) {
      for (let i = 0; i < m; i++) v[i] = r.sp[i * BANDS + b]; v.sort();
      const a = Math.max(-95, v[Math.floor(m * 0.25)]), z = Math.max(a + 14, v[Math.floor(m * 0.985)]);
      for (let i = 0; i < m; i++) { const x = (r.sp[Math.min(m - 1, i + os) * BANDS + b] - a) / (z - a); sp[i * BANDS + b] = u8(x); }
    }
    const amRaster = A.grid ? kicksAmRaster(A, r) : null; if (amRaster) { rea('Kicks am Raster geprüft: ' + amRaster.length / 2 + ' statt ' + r.kicks.length / 2); r.kicks = amRaster; }
    if (A.grid && einrasten(A, r.kicks)) rea('Takt-Eins verschoben: sie liegt jetzt dort, wo der Kick nach den Pausen zurückkommt');
    const P = A.aufbau;
    return {
      v: V, name, dauer: A.duration || n / FPS, raster: !!A.grid, bpm: A.grid ? 60 / A.beatS : 140, beatS: A.grid ? A.beatS : 60 / 140, beat0: A.grid ? A.beat0 : 0, eins: A.grid ? A.barPhase || 0 : 0,
      teile: A.sections.map(s => ({ typ: s.type, t0: s.t0, t1: s.t1 })), stimmung: A.mood || null,
      aufbau: P ? { t0: P.t0, barS: P.barS, werte: Array.from(P.build, x => +x.toFixed(3)), drops: P.drops.map(x => ({ t: x.t, staerke: x.strength, pause: x.pause * P.barS })) } : null,
      klang: A.km ? { druck: A.km.avg.druck, hektik: A.km.avg.hektik, schaerfe: A.km.avg.schaerfe, ton: A.km.key } : null,
      fps: FPS, ch: CH, n, d, bands: BANDS, spN: m, spFps: FPS / SP, sp, kicks: Float32Array.from(r.kicks), hats: Float32Array.from(r.hats)
    };
  }

  // ===== Gedächtnis (eigene Datenbank „nmd-welt“): derselbe Track ist beim nächsten Mal sofort da =====
  const DB = 'nmd-welt', MAX = 60; let dbP = null;
  const db = () => dbP || (dbP = new Promise(res => { try { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('tracks', { keyPath: 'k' }); q.onsuccess = () => res(q.result); q.onerror = () => res(null); q.onblocked = () => res(null); } catch (e) { res(null); } }));
  const key = f => f.name + '|' + f.size + '|' + (f.lastModified || 0) + '|v' + V, warte = q => new Promise(res => { q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); });
  async function holen(f) { const b = await db(); if (!b) return null; try { const x = await warte(b.transaction('tracks').objectStore('tracks').get(key(f))); return x ? x.D : null; } catch (e) { return null; } }
  async function merken(f, D) {
    const b = await db(); if (!b) return;
    try {
      const s = b.transaction('tracks', 'readwrite').objectStore('tracks'); s.put({ k: key(f), at: Date.now(), D });
      const all = await warte(s.getAllKeys()) || []; for (const k of all) if (!String(k).endsWith('|v' + V)) s.delete(k);
      if (all.length > MAX) s.delete(all[0]);
    } catch (e) { err('Gedächtnis: ' + (e && e.message || e)); }
  }

  // Einen Track hören. fortschritt(0..1); noch(): false = abbrechen. Es läuft immer nur einer: wird der laufende noch einmal verlangt (erst im Hintergrund, dann gewählt),
  // übernimmt der neue Aufrufer ihn einfach, ein anderer wartet, bis der laufende fertig oder abgebrochen ist.
  let dran = null;
  function hoeren(file, fortschritt, noch = () => true) {
    if (dran && dran.f === file) { dran.fort = fortschritt; dran.noch = noch; return dran.p; }
    const job = { f: file, fort: fortschritt, noch }, vor = dran ? dran.p.catch(() => {}) : Promise.resolve();
    job.p = vor.then(() => hoerenJetzt(file, x => job.fort(x), () => job.noch())).finally(() => { if (dran === job) dran = null; }); dran = job; return job.p;
  }
  async function hoerenJetzt(file, fortschritt, noch) {
    if (!noch()) return null;
    const alt = await holen(file); if (alt) { erg('Track bekannt, sofort da: ' + file.name); fortschritt(1); return alt; }
    const max = 15 * 60 * FPS + 120, t0 = performance.now();
    rec = { max, n: 0, d: new Float32Array(max * CH), sp: new Float32Array(Math.ceil(max / SP) * BANDS).fill(-200), kicks: [], hats: [] };
    curFile = file; ohrFortschritt = fortschritt;
    try {
      const A = await analyzeFile(file, noch);
      if (!noch() || A === SCAN_STOP) return null;
      if (A.skipped) throw new Error(A.skipped === 'lang' ? 'Der Track ist zu lang (höchstens 15 Minuten)' : 'Analyse: ' + A.skipped);
      if (!rec.n) await ohneRaster(file, A, noch);
      const D = fertig(A, rec, file.name);
      erg('Gehört in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s: ' + file.name + ' · ' + (D.raster ? D.bpm.toFixed(2) + ' BPM' : 'kein fester Takt') + ' · ' + D.teile.map(s => s.typ + ' ' + Math.round(s.t0)).join(', ')
        + ' · Kicks ' + D.kicks.length / 2 + ', Hats ' + D.hats.length / 3 + (D.aufbau ? ' · Drops ' + D.aufbau.drops.map(x => Math.round(x.t) + ' s (' + x.staerke.toFixed(2) + ')').join(', ') : ''));
      merken(file, D); fortschritt(1); return D;
    } finally { rec = null; ohrFortschritt = null; }
  }
  // Kein fester Takt gefunden (Ambient, sehr kurze Stücke): die Klangrollen laufen trotzdem einmal durch, mit einem gedachten 140er-Raster
  async function ohneRaster(file, A, noch) {
    const buf = await decodeAudio(ctx, await file.arrayBuffer());
    await partiturRollen(buf, { grid: true, beatS: 60 / 140, beat0: 0, barPhase: 0, sections: A.sections }, noch, p => ohrFortschritt && ohrFortschritt(0.55 + 0.4 * p));
  }
  return { V, KANAL, CH, BANDS, hoeren, holen };
})();
