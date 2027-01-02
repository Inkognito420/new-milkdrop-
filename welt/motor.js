// Neue Welt · Teil 5: Motor (WebGPU)
// Startet den Grafikchip, legt Speicher und Zwischenbilder an und rechnet pro Bild: Teilchen bewegen, malen, Spur, Leuchten, Zusammenbau.
// Was zu sehen ist, steht in kern.js, was wann passiert, in regie.js.
const MOTOR = (() => {
  const HDR = 'rgba16float', SPUR_H = 760, SOLL = 0.17;   // SOLL: ab dieser mittleren Helligkeit geht die Blende zu
  // Reihenfolge wie im Aufbau „Uni“ in kern.js (je 4 Zahlen)
  const FELDER = ['res', 'bild', 'zeit', 'takt', 'vp', '', '', '', 'kamR', 'kamU', 'kamP', 'm1', 'm2', 'm3', 'm4', 'form', 'dyn', 'dreh', 'f0', 'f1', 'f2', 'f3', 'ink', 'ink2', 'ink3', 'mix0', 'mix1', 'band', 'trk', 'aus', 'welle', 'va', 'vb', 'ka', 'kb', 'pin', 'mus', 'stil', 'kicks', '', '', '', 'hats', '', '', '', '', '', '', ''];
  const PLATZ = {}; FELDER.forEach((n, i) => { if (n) PLATZ[n] = i * 4; });

  async function start(canvas, o = {}) {
    if (!navigator.gpu) throw new Error('kein WebGPU');
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) || await navigator.gpu.requestAdapter();
    if (!ad) throw new Error('kein Grafikchip gefunden');
    const dev = await ad.requestDevice(), G = { dev, info: ad.info || {}, fehler: 0, tot: false, onFehler: null, onTot: null };
    dev.addEventListener('uncapturederror', e => { G.fehler++; if (G.onFehler && G.fehler < 6) G.onFehler(e.error && e.error.message || String(e.error)); });
    dev.lost.then(i => { G.tot = true; if (G.onTot) G.onTot(i.reason + ': ' + i.message); });
    const fmt = navigator.gpu.getPreferredCanvasFormat(), cx = canvas.getContext('webgpu');
    if (!o.foto) { try { cx.configure({ device: dev, format: fmt, alphaMode: 'opaque', colorSpace: o.p3 ? 'display-p3' : 'srgb' }); G.p3 = !!o.p3; } catch (e) { cx.configure({ device: dev, format: fmt, alphaMode: 'opaque' }); G.p3 = false; } }   // foto: nur für Tests, malt in ein Bild statt auf den Schirm

    const mod = (name, code) => { const m = dev.createShaderModule({ label: name, code }); if (m.getCompilationInfo) m.getCompilationInfo().then(i => { for (const x of i.messages) if (x.type === 'error' && G.onFehler) G.onFehler(name + ' Zeile ' + x.lineNum + ': ' + x.message); }).catch(() => {}); return m; };
    const mR = mod('rechnen', KERN_RECHNEN), mM = mod('malen', KERN_MALEN), mF = mod('flaeche', KERN_FLAECHE);
    const C = GPUShaderStage.COMPUTE, VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
    const lR = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: C, buffer: { type: 'uniform' } }, { binding: 1, visibility: C, buffer: { type: 'storage' } }, { binding: 2, visibility: C, buffer: { type: 'read-only-storage' } }, { binding: 3, visibility: C, buffer: { type: 'read-only-storage' } }] });
    const lM = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'uniform' } }, { binding: 1, visibility: VX, buffer: { type: 'read-only-storage' } }] });
    const lF = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: FR | VX, buffer: { type: 'uniform' } }, { binding: 1, visibility: FR, sampler: { type: 'filtering' } }, ...[2, 3, 4].map(b => ({ binding: b, visibility: FR, texture: { sampleType: 'float' } }))] });
    const pl = l => dev.createPipelineLayout({ bindGroupLayouts: [l] }), plus = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
    const fl = (e, format, add) => dev.createRenderPipelineAsync({ label: e, layout: pl(lF), vertex: { module: mF, entryPoint: 'voll' }, fragment: { module: mF, entryPoint: e, targets: [Object.assign({ format }, add ? { blend: { color: plus, alpha: plus } } : {})] }, primitive: { topology: 'triangle-list' } });
    const [pR, pM, pSpur, pHell, pRunter, pRauf, pFertig] = await Promise.all([
      dev.createComputePipelineAsync({ label: 'rechnen', layout: pl(lR), compute: { module: mR, entryPoint: 'rechnen' } }),
      dev.createRenderPipelineAsync({ label: 'malen', layout: pl(lM), vertex: { module: mM, entryPoint: 'vs' }, fragment: { module: mM, entryPoint: 'fs', targets: [{ format: HDR, blend: { color: plus, alpha: plus } }] }, primitive: { topology: 'triangle-strip' } }),
      fl('spur', HDR), fl('hellRaus', HDR), fl('runter', HDR), fl('rauf', HDR, true), fl('fertig', fmt)]);

    const sam = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
    const uni = new Float32Array(FELDER.length * 4), uBuf = dev.createBuffer({ size: uni.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    // Blende: Das kleinste Bild der Leucht-Kette zeigt die mittlere Helligkeit. Alle paar Bilder kommt sie vom Chip zurück, und die Blende geht langsam zu oder auf wie ein Auge.
    // So wird auch bei lauten, dichten Stellen kein Kapitel zur weißen Fläche.
    const halb = h => { const e = (h >> 10) & 31, f = h & 1023; return h & 0x8000 ? 0 : e === 31 ? 1e4 : e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * f / 1024; }, mess = dev.createBuffer({ size: 256 * 32, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    let misst = false, bildNr = 0; G.blende = 1; G.mittel = 0; G.irisTempo = 1;
    const ablesen = (w, h) => mess.mapAsync(GPUMapMode.READ).then(() => { const a = new Uint16Array(mess.getMappedRange()); let m = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = y * 128 + x * 4; m += 0.26 * halb(a[q]) + 0.60 * halb(a[q + 1]) + 0.14 * halb(a[q + 2]); } mess.unmap(); G.mittel = m / (w * h); misst = false; }, () => { misst = false; });
    const MAXN = o.max || 262144, tBuf = dev.createBuffer({ size: MAXN * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    let recBuf, spBuf, bgR, bgM, T = null, seite = 0, fotoTex = null;
    const neu = () => { const a = new Float32Array(MAXN * 8); for (let i = 0; i < MAXN; i++) a[i * 8 + 7] = -1; dev.queue.writeBuffer(tBuf, 0, a); };   // ton < 0 = Teilchen noch ohne Platz
    neu();

    // Mitschrift eines Tracks auf den Chip legen
    G.track = D => {
      const vier = u => { const b = new Uint8Array(Math.ceil((u.length + 64) / 4) * 4); b.set(u); return b; }, a = vier(D.d), b = vier(D.sp);
      if (recBuf) { recBuf.destroy(); spBuf.destroy(); }
      recBuf = dev.createBuffer({ size: a.length, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); spBuf = dev.createBuffer({ size: b.length, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      dev.queue.writeBuffer(recBuf, 0, a); dev.queue.writeBuffer(spBuf, 0, b);
      bgR = dev.createBindGroup({ layout: lR, entries: [uBuf, tBuf, recBuf, spBuf].map((b, i) => ({ binding: i, resource: { buffer: b } })) });
    };
    bgM = dev.createBindGroup({ layout: lM, entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: tBuf } }] });
    G.frisch = () => { neu(); if (T) { const en = dev.createCommandEncoder(); for (const v of T.spur) en.beginRenderPass({ colorAttachments: [{ view: v, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }] }).end(); dev.queue.submit([en.finish()]); } };

    // Zwischenbilder in der Rechengröße w × h
    G.groesse = (w, h) => {
      w = Math.max(64, Math.round(w / 2) * 2); h = Math.max(64, Math.round(h / 2) * 2); if (T && T.w === w && T.h === h) return;
      const alt = T, tex = (w, h) => dev.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format: HDR, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
      T = { w, h, alle: [] }; const MIPS = Math.max(3, Math.min(7, Math.round(Math.log2(Math.max(w, h) / 15)))); T.n = MIPS;   // Leuchten reicht auf jedem Schirm gleich weit
      const t = (w, h) => { const x = tex(w, h); T.alle.push(x); return x.createView(); };
      T.teil = t(w, h); const sh = Math.min(h, SPUR_H, SPUR_H * h / w), sw = Math.round(w * sh / h); T.spur = [t(sw, Math.round(sh)), t(sw, Math.round(sh))];   // die Spur ist weicher Rauch: feste kleine Auflösung, auf jedem Handy gleiches Muster
      T.mip = []; for (let i = 0, a = w, b = h; i < MIPS; i++) { a = Math.max(2, Math.round(a / 2)); b = Math.max(2, Math.round(b / 2)); T.mip.push(t(a, b)); T.klein = [T.alle[T.alle.length - 1], a, b]; }
      const bg = (A, B, C) => dev.createBindGroup({ layout: lF, entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: sam }, { binding: 2, resource: A }, { binding: 3, resource: B }, { binding: 4, resource: C }] });
      T.bgSpur = [0, 1].map(i => bg(T.spur[1 - i], T.teil, T.mip[MIPS - 1])); T.bgHell = [0, 1].map(i => bg(T.teil, T.spur[i], T.mip[MIPS - 1]));
      T.bgRunter = T.mip.slice(1).map((_, i) => bg(T.mip[i], T.teil, T.teil)); T.bgRauf = T.mip.slice(1).map((_, i) => bg(T.mip[i + 1], T.teil, T.teil)); T.bgFertig = [0, 1].map(i => bg(T.teil, T.spur[i], T.mip[0]));
      G.w = w; G.h = h; if (alt) for (const x of alt.alle) x.destroy();
    };

    const durch = (en, view, p, bg, n, clear) => { const r = en.beginRenderPass({ colorAttachments: [{ view, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: clear ? 'clear' : 'load', storeOp: 'store' }] }); r.setPipeline(p); r.setBindGroup(0, bg); if (n) r.draw(4, n); else r.draw(3); r.end(); };
    // Ein Bild. R = Werte aus der Regie (Name → Zahlenreihe)
    G.bild = (R, n, zeigen = true, malen = true) => {
      if (G.tot || !T || !bgR) return;
      for (const k in PLATZ) if (R[k]) uni.set(R[k], PLATZ[k]);
      uni.set([G.w, G.h, 1 / G.w, 1 / G.h], PLATZ.res); uni.set([canvas.width, canvas.height, 1 / canvas.width, 1 / canvas.height], PLATZ.aus); uni[PLATZ.bild + 3] = n;
      const zu = G.mittel > 0 ? Math.min(1.12, Math.max(0.34, Math.pow(SOLL / G.mittel, 0.85))) : 1; G.blende += (zu - G.blende) * (1 - Math.exp(-R.zeit[1] * G.irisTempo / (zu < G.blende ? 0.5 : 1.5))); uni[PLATZ.mix0 + 3] *= G.blende;
      dev.queue.writeBuffer(uBuf, 0, uni); const en = dev.createCommandEncoder(); seite = 1 - seite;
      const c = en.beginComputePass(); c.setPipeline(pR); c.setBindGroup(0, bgR); c.dispatchWorkgroups(Math.ceil(n / 64)); c.end();
      if (!malen) { dev.queue.submit([en.finish()]); return; }
      durch(en, T.teil, pM, bgM, n, true); durch(en, T.spur[seite], pSpur, T.bgSpur[seite], 0, true);
      if (zeigen) {
        durch(en, T.mip[0], pHell, T.bgHell[seite], 0, true); for (let i = 1; i < T.n; i++) durch(en, T.mip[i], pRunter, T.bgRunter[i - 1], 0, true);
        const lesen = !misst && bildNr++ % 5 === 0 && T.klein[1] <= 32 && T.klein[2] <= 32; if (lesen) { misst = true; en.copyTextureToBuffer({ texture: T.klein[0] }, { buffer: mess, bytesPerRow: 256 }, [T.klein[1], T.klein[2]]); const [, a, b] = T.klein; Promise.resolve().then(() => ablesen(a, b)); }
        for (let i = T.n - 2; i >= 0; i--) durch(en, T.mip[i], pRauf, T.bgRauf[i], 0, false);
        const ziel = o.foto ? (fotoTex || (fotoTex = dev.createTexture({ size: [canvas.width, canvas.height], format: fmt, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }))) : cx.getCurrentTexture(); durch(en, ziel.createView(), pFertig, T.bgFertig[seite], 0, true);
        if (G.fotoWill) { const bpr = Math.ceil(canvas.width * 4 / 256) * 256, b = dev.createBuffer({ size: bpr * canvas.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); en.copyTextureToBuffer({ texture: ziel }, { buffer: b, bytesPerRow: bpr }, [canvas.width, canvas.height]); const f = G.fotoWill; G.fotoWill = null; dev.queue.submit([en.finish()]); f(b, bpr, fmt); return; }
      }
      dev.queue.submit([en.finish()]);
    };
    G.stopp = () => { try { dev.destroy(); } catch (e) { /* schon weg */ } };
    return G;
  }
  return { start };
})();
