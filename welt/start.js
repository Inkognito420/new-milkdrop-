// Neue Welt · Teil 6: Start
// Bedienung, Ton, Uhr, Schleife, Qualität und Protokoll. Der Ton läuft ganz normal durch das <audio>-Element, nichts wird live analysiert.
(() => {
  const FASSUNG = 'Neue Welt · Testseite 3';
  const schirm = $('schirm'), B_ = document.body, zeig = z => { B_.dataset.z = z; };
  const sage = t => { $('satz').textContent = t; };
  const sageKurz = t => { const e = $('titel'), alt = e.textContent; e.textContent = t; setTimeout(() => { if (e.textContent === t) e.textContent = alt; }, 2200); };
  let G = null, buch = null, liste = [], nr = -1, lauf = 0, n = 0, skala = 0.8, uhr = 0, tUhr = 0, letzt = 0, offen = 0, rest = 0, versatz = 0, wach = null, url = null, versuche = 0, kapitel = -1, stelle = 0;

  // ===== Auslosung: jede Show bekommt eine neue Zufallszahl. Die letzten Shows sind gemerkt, damit die nächste mit anderer Form, Farbe und Hauptrolle anfängt =====
  const SPEICHER = 'nmd:welt-zuletzt'; let zuletzt = [];
  try { const x = JSON.parse(localStorage.getItem(SPEICHER)); if (Array.isArray(x)) zuletzt = x.filter(z => z && typeof z.f === 'string' && Number.isFinite(z.h)).slice(0, 8); } catch (e) { /* ohne Speicher geht es auch */ }
  const saat = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const gerade = () => { const k = buch && buch.K[stelle]; return k ? [{ f: k.form, h: k.farbe.h }, ...zuletzt] : zuletzt; };   // auch was gerade zu sehen ist, soll nicht gleich wiederkommen
  const losen = D => { const weg = gerade(); rea('Gesperrt: ' + JSON.stringify(weg)); return REGIE.bauen(D, saat(), weg); };
  function gezeigt(B) { zuletzt.unshift(B.merke); zuletzt.length = Math.min(8, zuletzt.length); try { localStorage.setItem(SPEICHER, JSON.stringify(zuletzt)); } catch (e) { /* ohne Speicher geht es auch */ } }
  const kapitelBei = (B, t) => { let k = B.K[0]; for (const x of B.K) if (x.t0 <= t) k = x; return k; };
  const andereFarbe = (a, b) => a.name === 'Silber' || b.name === 'Silber' ? a.name !== b.name : Math.abs(((a.h - b.h) % 360 + 540) % 360 - 180) > 40;
  let gesehen = [];                                      // die letzten fünf Formen, die der Würfel gezeigt hat
  // Würfel: derselbe Track, dieselbe Stelle, andere Show. Zählt ist, was man JETZT sieht: Im ersten Protokoll vom iPhone zeigten 3 von 17 Würfen dieselbe Form noch einmal
  function neueShow() {
    if (!buch || buch.ruhe) return; const t = audio.ended ? 0 : audio.currentTime, alt = kapitelBei(buch, t), weg = gerade(); gesehen = [alt.form, ...gesehen.filter(f => f !== alt.form)].slice(0, 5);
    let neu = null, i = 0; for (; i < 40; i++) { neu = REGIE.bauen(buch.D, saat(), weg); const k = kapitelBei(neu, t); if (!gesehen.slice(0, i < 25 ? 5 : 1).includes(k.form) && andereFarbe(k.farbe, alt.farbe)) break; }
    rea('Gesperrt: ' + JSON.stringify(weg) + ' · an dieser Stelle auch: ' + gesehen.join(', ') + ' (' + (i + 1) + ' Mal gelost)'); gezeigt(neu); buch = neu; kapitel = -1; streifen(); erg('Neue Show: ' + neu.name + ' ' + neu.text); sageKurz('Neue Show: ' + neu.name); blende();
  }

  // ===== Qualität: so scharf und so viele Teilchen, wie das Handy flüssig schafft =====
  const Q = { stufe: 2, stufen: [[0.50, 90], [0.60, 130], [0.72, 170], [0.85, 200], [1.0, 230]], gpu: [], bilder: 0, schlecht: 0, gut: 0, t: 0, min: 999, sum: 0, fenster: 0, wechsel: 0, war: -1e9 };   // war = wann zuletzt verkleinert wurde (danach 90 s nicht wieder größer, sonst pendelt es)
  function groesse() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr); if (!w || !h) return;
    if (schirm.width !== w || schirm.height !== h) { schirm.width = w; schirm.height = h; }
    const s = Q.stufen[Q.stufe]; skala = s[0]; n = Math.min(s[1] * 1000, 262144); if (G) G.groesse(w * skala, h * skala);
  }
  function stufe(d, grund) { const z = Math.max(0, Math.min(Q.stufen.length - 1, Q.stufe + d)); if (z === Q.stufe) return; Q.stufe = z; Q.wechsel = performance.now(); if (d < 0) Q.war = Q.wechsel; Q.gut = Q.schlecht = 0; Q.gpu.length = 0; groesse(); rea('Qualität ' + (d > 0 ? 'hoch' : 'runter') + ' auf ' + G.w + '×' + G.h + ', ' + Math.round(n / 1000) + ' Tausend Teilchen (' + grund + ')'); }
  const mitte = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
  // Schärfe rauf (1), runter (-1) oder lassen (0)? Verkleinern hilft nur, wenn der Grafikchip selbst am Anschlag ist. Stockt das Bild bei freiem Chip, ist etwas anderes schuld:
  // Stromsparmodus (genau 30 Bilder/s) oder das Ohr, das gerade einen Track hört. Testseite 2 hat deshalb beim Laden die Schärfe gesenkt und nie wieder angehoben.
  // Zurück auf die normale Schärfe (Stufe 2) geht es schon unter 10,5 ms: das iPhone 15 Pro lag eine Stufe darunter bei 8 bis 11 ms. Darüber hinaus nur mit viel Luft, sonst wird das Handy heiß.
  const urteil = (fps, gpu, lauscht, stufe) => lauscht ? 0 : fps < 54 ? (gpu > 12 ? -1 : 0) : gpu > 0 && gpu < (stufe < 2 ? 10.5 : 8.5) ? 1 : 0;
  let lauscht = 0; const hoeren = async (...a) => { lauscht++; try { return await OHR.hoeren(...a); } finally { lauscht--; Q.wechsel = performance.now(); Q.gut = Q.schlecht = 0; } };
  function messen(jetzt, dt) {
    if (dt > 0.5) return;
    Q.bilder++; Q.sum += dt; Q.fenster += dt;
    if (Q.fenster >= 1) {                                // jede Sekunde: Bilder pro Sekunde und Rechenzeit des Grafikchips
      const fps = Q.bilder / Q.fenster, gpu = mitte(Q.gpu); Q.min = Math.min(Q.min, fps); Q.fps = fps; Q.gpuMs = gpu;
      if (jetzt - Q.wechsel > 2500) {
        const u = urteil(fps, gpu, lauscht > 0, Q.stufe); Q.schlecht = u < 0 ? Q.schlecht + 1 : 0; Q.gut = u > 0 ? Q.gut + 1 : 0;
        if (Q.schlecht >= 2) stufe(-1, Math.round(fps) + ' Bilder/s, Chip ' + gpu.toFixed(1) + ' ms'); else if (Q.gut >= 5 && jetzt - Q.war > 90000) { stufe(1, 'Chip nur ' + gpu.toFixed(1) + ' ms'); }
      }
      Q.bilder = 0; Q.fenster = 0; if (Q.gpu.length > 40) Q.gpu.splice(0, Q.gpu.length - 40);
    }
    if (jetzt - Q.t > 15000) { if (Q.t) erg('Lauf: Ø ' + (Q.n15 / Q.s15).toFixed(0) + ' Bilder/s, schlechteste Sekunde ' + Q.min.toFixed(0) + ', Chip ' + (Q.gpuMs || 0).toFixed(1) + ' ms, ' + G.w + '×' + G.h + ', ' + Math.round(n / 1000) + 'T Teilchen, Blende ' + G.blende.toFixed(2) + (buch && !buch.ruhe ? ', bei ' + audio.currentTime.toFixed(0) + ' s' : '')); Q.t = jetzt; Q.min = 999; Q.n15 = 0; Q.s15 = 0; }
    Q.n15 = (Q.n15 || 0) + 1; Q.s15 = (Q.s15 || 0) + dt;
  }

  // ===== Uhr: audio.currentTime kommt ruckelig an, darum läuft eine eigene Uhr, die sich sanft anlehnt =====
  function trackzeit(dt) {
    const roh = audio.currentTime; if (audio.paused) { tUhr = roh; return tUhr; }
    tUhr += dt * audio.playbackRate; const ab = roh - tUhr; if (Math.abs(ab) > 0.12) tUhr = roh; else tUhr += ab * Math.min(1, dt * 3);
    return tUhr;
  }
  function schleife(jetzt) {
    requestAnimationFrame(schleife); if (!G || G.tot || !buch) return;
    const dt = Math.min(0.1, Math.max(0.001, (jetzt - letzt) / 1000)), echt = (jetzt - letzt) / 1000; letzt = jetzt; if (document.hidden) return;
    const spielt = buch.ruhe || !audio.paused; uhr += dt * (spielt ? 1 : 0.15);
    const t = buch.ruhe ? uhr % 166 : Math.max(0, trackzeit(dt) + 0.02 - versatz), R = REGIE.bild(buch, t, Math.min(dt, 1 / 24) * (spielt ? 1 : 0.15), uhr, G.w / G.h, n); stelle = R.kapitel; if (sanft) { R.mix1[2] *= 0.2; R.welle[2] *= 0.3; }
    // Höchstens vier Bilder gleichzeitig beim Grafikchip: staut sich dort sekundenlang Arbeit, kann Safari ihn ganz abschalten (WebKit-Fehler 333642)
    if (offen < 4) { const t0 = performance.now(); offen++; G.bild(R, n); G.dev.queue.onSubmittedWorkDone().then(() => { offen--; Q.gpu.push(performance.now() - t0); }, () => { offen = 0; }); messen(jetzt, rest + echt); rest = 0; } else rest += echt; if (!buch.ruhe) { leiste(t); if (R.kapitel !== kapitel) { kapitel = R.kapitel; const k = buch.K[kapitel]; rea('Kapitel ' + (kapitel + 1) + '/' + buch.K.length + ': ' + k.form + (k.ord.art === 'allein' ? '' : ' ' + k.ord.k[1] + '×' + k.ord.art) + ', ' + k.farbe.name + ', ' + k.spur + ' (' + k.typ + ')'); } }
  }

  // ===== Grafik starten (und nach einem Absturz des Grafikchips neu) =====
  async function grafik() {
    G = await MOTOR.start(schirm, { p3: window.matchMedia && matchMedia('(color-gamut: p3)').matches });
    G.onFehler = m => { err('Grafik: ' + m); B_.classList.add('panne'); }; const g = G;
    G.onTot = m => { offen = 0; err('Grafikchip verloren: ' + m); if (g === G && versuche++ < 4) setTimeout(() => grafik().then(() => { if (buch) G.track(buch.D); stufe(-1, 'nach Absturz'); }).catch(e => halt(e)), 400); };
    groesse(); erg('Grafik läuft: ' + [G.info.vendor, G.info.architecture, G.info.description].filter(Boolean).join(' ') + ' · Schirm ' + schirm.width + '×' + schirm.height + ', gerechnet ' + G.w + '×' + G.h + ' · ' + Math.round(n / 1000) + ' Tausend Teilchen' + (G.p3 ? ' · P3-Farben' : ''));
  }
  function halt(e) { err('Start: ' + (e && e.message || e)); zeig('halt'); $('haltText').textContent = /WebGPU|Grafikchip/.test(String(e && e.message)) ? 'Dieser Browser kann die neue Grafik-Technik nicht. Nimm Safari auf einem iPhone mit iOS 26 oder neuer, oder Chrome auf Android.' : 'Das hat nicht geklappt: ' + (e && e.message || e); }

  // ===== Tracks =====
  async function laden(files) {
    const f = [...files].filter(x => /^audio\//.test(x.type) || /\.(mp3|m4a|aac|wav|aiff?|flac|ogg|opus)$/i.test(x.name)); if (!f.length) { sage('Das war keine Musikdatei.'); return; }
    const ab = liste.length, weiter = !audio.paused && ab > 0; liste.push(...f); trg(f.length + (f.length === 1 ? ' Track' : ' Tracks') + ' geladen: ' + f.map(x => x.name + ' (' + (x.size / 1e6).toFixed(0) + ' MB)').join(', '));
    if (weiter) { sageKurz(f.length === 1 ? 'Kommt als Nächstes dran' : f.length + ' Tracks angehängt'); vorhoeren(); } else await spiele(ab, false);   // läuft gerade Musik, wird nur angehängt
  }
  const heil = s => { if (!/[\u0080-\u00ff]{2}/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s; try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0))); } catch (e) { return s; } };   // manche Dateinamen tragen zerschossene Sonderzeichen
  const schoen = s => heil(s).replace(/\.[a-z0-9]{2,4}$/i, '').replace(/\u29f8/g, '/');
  async function spiele(i, sofort) {
    if (i < 0 || i >= liste.length) return; const f = liste[i], ich = ++lauf; nr = i; hinten++; audio.pause(); zeig('hoert'); $('name').textContent = schoen(f.name); sage('Ich höre den Track einmal durch …'); $('balken').style.setProperty('--p', 0);
    try {
      const D = await hoeren(f, p => { if (ich === lauf) { $('balken').style.setProperty('--p', p); $('prozent').textContent = Math.round(p * 100) + ' %'; } }, () => ich === lauf);
      if (ich !== lauf || !D) return;
      const neu = losen(D); erg('Drehbuch: ' + neu.name + ' ' + neu.text); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); audio.src = url;
      bereit = () => { gezeigt(neu); buch = neu; kapitel = -1; G.track(D); tUhr = 0; stelle = 0; streifen(); zeig('laeuft'); B_.classList.add('da'); audio.play().then(() => { wachhalten(); blende(); vorhoeren(); }).catch(e => { err('Abspielen: ' + (e && e.message || e)); zeig('bereit'); }); };
      const dr = neu.drops.filter(d => d.echt).length; $('info').textContent = schoen(f.name) + '\n' + (D.raster ? Math.round(D.bpm) + ' BPM · ' : '') + neu.K.length + ' Kapitel · ' + dr + (dr === 1 ? ' Drop' : ' Drops') + '\nDiese Show: ' + neu.name;
      if (sofort) bereit(); else zeig('bereit');
    } catch (e) { if (ich !== lauf) return; err('Track: ' + (e && e.message || e)); zeig('start'); sage('Der Track ging nicht: ' + (e && e.message || e)); }
  }
  // Den nächsten Track schon während des Spielens hören, damit zwischen zwei Tracks keine Pause entsteht (../js/14 rechnet dabei in kleinen Häppchen)
  let hinten = 0; const gehoert = new Set();
  async function vorhoeren() {
    const f = liste[nr + 1], ich = ++hinten; if (!f || gehoert.has(f)) return;
    try { if (await hoeren(f, () => {}, () => ich === hinten)) { gehoert.add(f); rea('Nächster Track ist schon gehört: ' + f.name); } } catch (e) { rea('Vorhören: ' + (e && e.message || e)); }
  }
  const sanft = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;   // „Bewegung reduzieren“ am Handy: kaum Blitz, kaum Druckwelle
  let bereit = null;
  audio.addEventListener('ended', () => { erg('Track zu Ende'); if (nr + 1 < liste.length) spiele(nr + 1, true); else { B_.classList.add('da'); zeig('laeuft'); knopf(); } });
  audio.addEventListener('pause', () => knopf()); audio.addEventListener('play', () => knopf());
  audio.addEventListener('error', () => { if (audio.src) err('Player: Fehler ' + (audio.error && audio.error.code)); });

  // ===== Leiste =====
  const FARB = { intro: '#5c6b8a', groove: '#00d878', break: '#6b5cff', buildup: '#ffb020', drop: '#ff2f6d', outro: '#5c6b8a' };
  function streifen() { const D = buch.D, s = $('streifen'); s.querySelectorAll('i').forEach(x => x.remove()); for (const k of buch.K) { const i = document.createElement('i'); i.style.cssText = 'left:' + 100 * k.t0 / D.dauer + '%;width:calc(' + 100 * (k.t1 - k.t0) / D.dauer + '% - 1px);background:' + FARB[k.typ]; s.prepend(i); } $('titel').textContent = schoen(D.name); }
  let lT = 0; function leiste(t) { if (Math.abs(t - lT) < 0.2) return; lT = t; $('kopf').style.left = 100 * Math.min(1, t / buch.D.dauer) + '%'; }
  function knopf() { $('spiel').textContent = audio.paused ? '▶' : '❚❚'; $('spiel').setAttribute('aria-label', audio.paused ? 'Abspielen' : 'Pause'); if (audio.paused) B_.classList.add('da'); else blende(); }
  let bT = 0; function blende() { clearTimeout(bT); bT = setTimeout(() => { if (!audio.paused && !B_.classList.contains('mehr')) B_.classList.remove('da'); }, 3500); }
  schirm.addEventListener('click', () => { if (B_.dataset.z !== 'laeuft') return; if (B_.classList.contains('mehr')) return B_.classList.remove('mehr'); B_.classList.toggle('da'); blende(); });
  $('spiel').onclick = () => { if (audio.ended) neueShow(); if (audio.paused) audio.play().catch(e => err('Abspielen: ' + e.message)); else audio.pause(); };
  $('wuerfel').onclick = neueShow;
  $('weiter').onclick = () => { if (nr + 1 < liste.length) spiele(nr + 1, true); else $('datei').click(); };
  $('los').onclick = () => { if (bereit) bereit(); }; for (const id of ['lade', 'plus']) $(id).onclick = () => $('datei').click();
  $('datei').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) laden(f); };
  const spring = e => { const r = $('streifen').getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); audio.currentTime = x * buch.D.dauer; tUhr = audio.currentTime; trg('Gesprungen zu ' + Math.round(audio.currentTime) + ' s'); blende(); };
  $('streifen').addEventListener('pointerdown', spring);
  $('mehr').onclick = () => { B_.classList.toggle('mehr'); $('log').textContent = LOG.slice(-60).join('\n'); $('log').scrollTop = 1e6; };
  for (const id of ['kopie', 'kopie2', 'kopie3']) $(id).onclick = async () => { const t = FASSUNG + ' Protokoll\n' + LOG.join('\n'); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { const a = document.createElement('textarea'); a.value = t; B_.appendChild(a); a.select(); ok = document.execCommand('copy'); a.remove(); } $(id).textContent = ok ? 'Kopiert ✓' : 'Ging nicht'; setTimeout(() => { $(id).textContent = 'Protokoll kopieren'; }, 1800); };
  $('bt').oninput = e => { versatz = e.target.value / 1000; $('btW').textContent = e.target.value + ' ms'; try { localStorage.setItem('nmd:welt-bt', e.target.value); } catch (x) { /* ohne Speicher geht es auch */ } };
  try { const v = localStorage.getItem('nmd:welt-bt'); if (v) { $('bt').value = v; versatz = v / 1000; $('btW').textContent = v + ' ms'; } } catch (e) { /* ohne Speicher geht es auch */ }
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) laden(e.dataTransfer.files); });

  // ===== Schirm an lassen =====
  async function wachhalten() { try { if (navigator.wakeLock && !wach) { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } } catch (e) { rea('Schirm wach halten: ' + e.name); } }
  document.addEventListener('visibilitychange', () => { letzt = performance.now(); if (!document.hidden && !audio.paused) wachhalten(); });
  let gT = 0; addEventListener('resize', () => { clearTimeout(gT); gT = setTimeout(groesse, 120); });

  // ===== Los =====
  trg('Seite geladen · ' + FASSUNG); rea((navigator.standalone ? 'Home-Bildschirm-App' : 'Browser-Tab') + ' · ' + innerWidth + '×' + innerHeight + ' @' + (window.devicePixelRatio || 1) + 'x'); erg(navigator.userAgent);
  window.WELT = { G: () => G, buch: () => buch, Q, LOG, spiele, laden, neueShow, urteil, schoen, kapitelBei };
  grafik().then(() => { buch = REGIE.ruhe(saat(), zuletzt); gezeigt(buch); rea('Ruhebild: ' + buch.K.map(k => k.form + '/' + k.farbe.name).join(', ')); G.track(buch.D); uhr = 6; letzt = performance.now(); requestAnimationFrame(schleife); zeig('start'); }).catch(halt);
})();
