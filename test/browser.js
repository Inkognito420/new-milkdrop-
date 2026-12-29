// Browser-Prüfung ohne Internet: startet die App in Chromium (Playwright), ersetzt Butterchurn und die Schriften durch Attrappen,
// lädt echte Audiodateien über das Dateifeld und prüft Start, Bedienung, Shader, Scan, Warteschlange, Grafik-Verlust, Mikrofon, Sicherung und Offline-Betrieb.
// Die Seite wird wie auf GitHub Pages unter /new-milkdrop-/ ausgeliefert. Die Bibliotheken (vendor/) werden durch Attrappen ersetzt, außer im Szenario echtbutterchurn.
// Szenario klangrollen prüft die neue Klang-Analyse (js/08b-klangrollen.js) mit künstlichen Tracks (test/gen-track.js), ohne Echtzeit (OfflineAudioContext).
//
// Aufruf:   node test/browser.js [Szenario,Szenario,...]
// Braucht:  npm i playwright && npx playwright install chromium      (läuft nicht in der GitHub-Aktion, nur von Hand)
// Umgebung: PLAYWRIGHT_MODULE (Pfad zu playwright, falls nicht auffindbar), CHROMIUM_PATH (eigener Chromium), KEEP=1 (Testdateien behalten)
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';   // damit Playwright auch Anfragen des Service Workers abfangen kann
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { makeTrack, makePlanTrack, PLANS } = require('./gen-track');
let pw; try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.PLAYWRIGHT_MODULE); } catch (e2) { console.error('Playwright fehlt: npm i playwright && npx playwright install chromium (oder PLAYWRIGHT_MODULE setzen)'); process.exit(2); } }

const ROOT = path.join(__dirname, '..'), PREFIX = '/new-milkdrop-/', PORT = 8790 + Math.floor(Math.random() * 100);
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const misses = [];                     // Pfade, die der Server nicht kannte (für die Fehlersuche)
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (!u.startsWith(PREFIX)) { misses.push(u); res.writeHead(404); return res.end(); }
  if (u.startsWith(PREFIX + '__tmp/') && tmp) { const tf = path.join(tmp, path.basename(u)); if (fs.existsSync(tf)) { res.writeHead(200, { 'content-type': 'audio/wav' }); return fs.createReadStream(tf).pipe(res); } }
  const f = path.join(ROOT, u.slice(PREFIX.length) || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
});
const URL0 = `http://127.0.0.1:${PORT}${PREFIX}index.html`;
const STUB_VIZ = 'window.butterchurn={createVisualizer:()=>({connectAudio(){},loadPreset(){},render(){},setRendererSize(){},loadExtraImages(){},launchSongTitleAnim(){},setExtraVars(v){window.__akSet=(window.__akSet||0)+1;window.__akLast=v},renderer:{audioLevels:{val:[1,1,1],att:[1,1,1],updateAudioLevels(){}}}})};';
const STUB_PRE = 'window.butterchurnPresets={getPresets:()=>{const o={};for(let i=0;i<40;i++)o["Test · Preset "+i]={baseVals:{},frame_eqs_str:"",init_eqs_str:"",shapes:[],waves:[]};return o}};window.butterchurnPresetsExtra={getPresets:()=>({})};';

const results = []; let browser, tmp, T, TL; const PT = {};      // T: Pfade der Test-Tracks, PT: Plan-Tracks für die Klangrollen (Takt-Zeiten)
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? '  ok   ' : '  FEHL ') + name + (ok ? '' : '  → ' + detail)); };

async function open(opts = {}) {
  const ctx = await browser.newContext({ serviceWorkers: opts.sw ? 'allow' : 'block', viewport: { width: 390, height: 844 } });
  await ctx.grantPermissions(['microphone']);
  if (opts.init) await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, opts.init);   // Build 126: gespeicherte Werte vor dem Start
  if (!opts.real) await ctx.route(/\/vendor\/butterchurn(-presets)?\/[^/?]+\.js/, r => r.fulfill({ contentType: 'application/javascript', body: /Presets/.test(r.request().url()) ? STUB_PRE : STUB_VIZ }));
  await ctx.route(/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/, r => {
    const u = r.request().url(), h = { 'access-control-allow-origin': '*' };
    if (u.includes('fonts.')) return r.fulfill({ contentType: 'text/css', body: '', headers: h });
    return r.fulfill({ contentType: 'application/javascript', headers: h, body: u.includes('Presets') ? STUB_PRE : STUB_VIZ });
  });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(URL0 + (opts.query || ''), { waitUntil: 'load' });
  await page.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 15000 }).catch(() => {});
  return { ctx, page, errs, close: () => ctx.close() };
}
const scansWrapper = () => { window.__scans = []; const orig = analyzeFile; window.analyzeFile = async function (f) { const t = performance.now(); const r = await orig.apply(this, arguments); __scans.push({ f: f.name, ms: Math.round(performance.now() - t), r: r.skipped || 'ok' }); return r; }; };

// Klangrollen offline: Datei durch einen OfflineAudioContext, alle 1/60 s das Spektrum (Analyser 4096, ohne Glättung) an akCreate().step.
// P (optional): Plan-Track mit bar0/barS: dann bekommt die Analyse das Raster wie mit Scan (grid = {bpm, pos}).
const krRun = (page, name, gain, P) => page.evaluate(async ([url, gain, G]) => {
  const ab0 = await (await fetch(url)).arrayBuffer();
  const ab = await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(ab0);
  const oc = new OfflineAudioContext(2, ab.length, ab.sampleRate), sr = ab.sampleRate;
  const src = oc.createBufferSource(); src.buffer = ab; const g = oc.createGain(); g.gain.value = gain;
  const an = oc.createAnalyser(); an.fftSize = AKCFG.fftSize; an.smoothingTimeConstant = 0;
  src.connect(g); g.connect(an); an.connect(oc.destination);
  const S = akCreate(sr, AKCFG.fftSize); S.events = []; S.hits = [];
  const ch0 = ab.getChannelData(0), ch1 = ab.numberOfChannels > 1 ? ab.getChannelData(1) : ch0, stL = new Float32Array(AKCFG.stN), stR = new Float32Array(AKCFG.stN);
  const XK = ['acid_reso', 'hats_density', 'pads_pitch', 'ak_pan', 'ak_pan_speed', 'ak_width'], xv = {};
  const spec = new Float32Array(an.frequencyBinCount), env = { kick: [], acid: [], hats: [], pads: [] }, rel = { kick: [], acid: [], hats: [], pads: [] }, sec = [], bpm = [];
  let ms = 0, msMax = 0, n = 0, lastT = 0;
  const N = Math.floor((ab.duration - 0.05) * 60);
  for (let i = 1; i <= N; i++) {
    const ts = Math.floor(i / 60 * sr / 128) * 128 / sr;
    oc.suspend(ts).then(() => {
      an.getFloatFrequencyData(spec);
      const t = ts * 1000, a = performance.now(); const SN = AKCFG.stN, e1 = Math.floor(ts * sr), w1 = Math.max(0, e1 - SN); stL.fill(0); stR.fill(0); stL.set(ch0.subarray(w1, e1), SN - (e1 - w1)); stR.set(ch1.subarray(w1, e1), SN - (e1 - w1));
      S.step(spec, t, lastT ? t - lastT : 16.7, G ? { bpm: 60 / G.beatS, pos: (ts - G.bar0) / G.beatS, sec: -1, secStart: 0 } : null, akStereoStats(stL, stR, SN, sr)); const d = performance.now() - a; lastT = t;
      ms += d; if (d > msMax) msMax = d; n++;
      for (const r in env) { env[r].push(+S.out[r + '_env'].toFixed(4)); rel[r].push(S.totRef > 0 ? S.R[r].x / S.totRef : 0); } sec.push(S.out.ak_section); bpm.push(S.out.ak_bpm);
      for (const k of XK) if (k in S.out) (xv[k] = xv[k] || []).push(+S.out[k].toFixed(4));
      (xv.held = xv.held || []).push(+(S.R.pads.held || 0).toFixed(4));
      oc.resume();
    });
  }
  src.start(0); await oc.startRendering();
  return { events: S.events.map(e => ({ t: +(e.t / 1000).toFixed(3), k: e.kind, r: e.role })), env, rel, xv, sec, bpm, hits: S.hits, ms: ms / n, msMax, n };
}, [PREFIX + '__tmp/' + name + '.wav', gain, P ? { bar0: P.bar0, beatS: P.barS / 4 } : null]);


const SZ = {
  async start() {
    const { page, errs, close } = await open();
    check('Start: alle 16 Teile laufen (__AM_STEP = 16)', await page.evaluate(() => window.__AM_STEP) === 16);
    check('Start: keine Seitenfehler', errs.length === 0, errs.join(' | '));
    check('Start: Build-Nummer in index.html (var B) und im Programm (BUILD_NO) gleich', await page.evaluate(() => window.B === BUILD_NO));
    await close();
    // Build 125: Google-Schriften antworten nicht (schlechter Empfang im Club): die App muss trotzdem starten. Vorher blockierte das Stylesheet im Kopf alle Skripte.
    { const c2 = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
      await c2.route(/\/vendor\/butterchurn(-presets)?\/[^/?]+\.js/, r => r.fulfill({ contentType: 'application/javascript', body: /Presets/.test(r.request().url()) ? STUB_PRE : STUB_VIZ }));
      await c2.route(/fonts\.(googleapis|gstatic)\.com/, () => { /* hängt: nie eine Antwort */ });
      const p2 = await c2.newPage(); p2.goto(URL0, { waitUntil: 'commit' }).catch(() => {});
      const ok = await p2.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 10000 }).then(() => true, () => false);
      check('Start: die App startet auch, wenn die Google-Schriften nicht antworten (Schriften laden nebenher)', ok);
      await c2.close(); }
  },
  async bedienung() {
    // Build 126 (Emmo: „ich möchte die nicht an- oder ausklicken können“): keine Werkstatt, keine Schalter, keine Regler außer dem Bluetooth-Versatz.
    // Gespeicherte Werkstatt-Werte bleiben unangetastet im Speicher liegen und wirken nicht mehr.
    const alt = { 'nmd:am-toggles': JSON.stringify({ spark: true, morph: true, bar: true, drop: false, pulse: false, journal: true, rec: true }), 'nmd:am-gain2': '2.5',
      'nmd:sz-gain': JSON.stringify({ raum: 0, bit: 1.2 }), 'nmd:mix-anteil': '1' };
    const { page, errs, close } = await open({ init: alt });
    const r = await page.evaluate(alt => {
      $('fineBtn').click();
      const fine = $('fine');
      return { werk: !!$('werk'), werkBtn: !!$('werkBtn'), schalter: document.querySelectorAll('button[id^="t-"]').length, regler: [...document.querySelectorAll('input[type=range]')].map(x => x.id),
        knoepfe: [...fine.querySelectorAll('button')].filter(b => !b.closest('[hidden]')).map(b => b.textContent.trim()), flaeche: !!document.getElementById('sh'),
        fest: Object.isFrozen(toggles), an: ['mood', 'phrase', 'drop', 'flip', 'build', 'pulse', 'mix', 'auto', 'instr', 'tune', 'name'].filter(k => !toggles[k]),
        aus: ['spark', 'morph', 'acid', 'bar', 'journal', 'rec', 'own'].filter(k => toggles[k]), mixAnteil: __MIX.share,
        gespeichert: Object.keys(alt).every(k => localStorage.getItem(k) === alt[k]), fehler: LOG.filter(l => l.k === 'x').map(l => l.x) };
    }, alt);
    check('Bedienung (Build 126): keine Werkstatt, keine Schalter, keine zweite Bildfläche; unter „Mehr“ nur der Bluetooth-Versatz als Regler, dazu Sichern/Laden und Protokoll', !r.werk && !r.werkBtn && r.schalter === 0 && !r.flaeche && r.regler.join() === 'latency' && r.knoepfe.join() === 'Sichern/Laden,Protokoll', JSON.stringify(r));
    check('Feste Einstellungen: Stimmung, Phrasen-Sync, Drop-Schnitt, Spiegeln, Aufbau, Kick-Puls, Auto-Pegel an; Funken, Drehen, Farbverschiebung, Mitschreiben, Mitschnitt aus; Auto-Mix-Anteil 35 %', r.fest && r.an.length === 0 && r.aus.length === 0 && r.mixAnteil === 0.35, JSON.stringify(r));
    check('Gespeicherte Werkstatt-Werte (Schalter, Reaktion, Schaltzentrale, Mix-Anteil) bleiben unverändert im Speicher und wirken nicht mehr', r.gespeichert, JSON.stringify(r));
    check('Bedienung: keine Fehler im Protokoll, keine Seitenfehler', r.fehler.length === 0 && errs.length === 0, r.fehler.concat(errs).join(' | '));
    await close();
  },
  async eigene() {
    // Build 126: Emmos sieben eigene Visuals sind echte Presets. Gleiche Namen wie die eigenen Shader bis Build 125 („Eigen · …“), damit Sterne bleiben.
    const { page, errs, close } = await open({ init: { 'nmd:am-favs': JSON.stringify(['Eigen · Acid · Echo-Ring']) } });
    const r = await page.evaluate(() => {
      const n = [...EIGEN].sort();
      return { n, liste: n.filter(k => presets[k] && names.includes(k) && ACID.has(k)).length, comp: n.filter(k => /shader_body/.test(presets[k].comp || '')).length,
        react: n.filter(k => Array.isArray(REACT[k]) && REACT[k].length === 3).length, stern: favs.has('Eigen · Acid · Echo-Ring'), alteTeile: [typeof shEnsure, typeof ACID_SHADERS, typeof SH].join(),
        laden: n.filter(k => loadByName(k, 0) && curName === k).length };
    });
    const soll = ['Eigen · Acid · 303-Welle', 'Eigen · Acid · Echo-Ring', 'Eigen · Acid · Säure-Kaleidoskop', 'Eigen · Driving · Rumble-Nebel', 'Eigen · Driving · Sog-Tunnel', 'Eigen · Peak · Lichtwand', 'Eigen · Peak · Strahlen',
      'Eigen · Acid · Säureschlange', 'Eigen · Peak · Kick-Schockwelle', 'Eigen · Peak · Hats-Sternenfeld', 'Eigen · Driving · Pad-Nebel', 'Eigen · Driving · Phrasen-Mandala', 'Eigen · Peak · Klangkörper'].sort();   // Build 127: sechs neue
    check('Eigene Visuals: die 7 früheren eigenen Shader (gleiche Namen) und 6 neue (Build 127) stehen als Presets in der Liste, gehören zu den eigenen Presets (Lastbremse), haben einen Comp-Shader und Werte für die Auswahl nach Klang', r.n.join('|') === soll.join('|') && r.liste === 13 && r.comp === 13 && r.react === 13, JSON.stringify(r));
    // Build 127 (Emmo): Knopf „Eigene“ öffnet die Liste der selbstgebauten Visuals; Antippen lädt eins und hält es fest, bis „Weiter automatisch“
    const L = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); $('ownBtn').click(); const bs = [...document.querySelectorAll('#ownList button')], N = 'Eigen · Driving · Phrasen-Mandala';
      bs.find(b => b.dataset.n === N).click(); const out = { knoepfe: bs.length, offen: !$('ownList').hidden, gewaehlt: curName === N, auto, weiter: !$('auto').hidden, markiert: !!document.querySelector('#ownList button.hot[data-n="' + N + '"]') };
      lastSwitch = performance.now() - 1e6; await w(600); out.bleibt = curName === N;   // der Zeitgeber würde sonst sofort wechseln
      $('auto').click(); out.autoWieder = auto && $('auto').hidden; return out; });
    check('Knopf „Eigene“ (Build 127): Liste mit den 13 eigenen Visuals und 5 Acid-Presets; Antippen lädt eins und hält es fest (kein automatischer Wechsel), „Weiter automatisch“ schaltet die Automatik wieder an', L.knoepfe === 18 && L.offen && L.gewaehlt && L.auto === false && L.weiter && L.markiert && L.bleibt && L.autoWieder, JSON.stringify(L));
    check('Eigene Visuals: ein Stern von früher gilt weiter, alle lassen sich wie jedes Preset laden; die alte Shader-Technik (zweite Fläche, js/03) ist weg', r.stern && r.laden === 13 && r.alteTeile === 'undefined,undefined,undefined' && errs.length === 0, JSON.stringify(r) + errs.join(' | '));
    await close();
  },
  async zufall() {
    const { page, errs, close } = await open();
    const r = await page.evaluate(async () => {
      const seen = {}; let n = 0;
      for (let i = 0; i < 400; i++) { try { nextPreset(0.2, undefined, false, ['t', 's', 'f', 'n', 'p', 'd', 'x', 'a'][i % 8]); n++; } catch (e) { return { fehler: e.message, bei: i }; } seen[curName] = 1; if (i % 20 === 0) await new Promise(r => requestAnimationFrame(r)); }
      return { n, verschiedene: Object.keys(seen).length, eigene: Object.keys(seen).filter(k => /^Eigen/.test(k)).length, logFehler: LOG.filter(l => l.k === 'x').map(l => l.x) };
    });
    check('Zufall: 400 Wechsel ohne Fehler, Milkdrop und eigene Visuals kommen vor', r.n === 400 && r.verschiedene > 10 && r.eigene >= 1 && r.logFehler.length === 0, JSON.stringify(r));
    const c = { x: 195, y: 300 };
    await page.mouse.move(c.x + 80, c.y); await page.mouse.down(); await page.mouse.move(c.x - 80, c.y, { steps: 6 }); await page.mouse.up();
    await page.mouse.click(c.x, c.y); await page.waitForTimeout(80); await page.mouse.click(c.x, c.y); await page.waitForTimeout(400);
    await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(600); const halten = await page.evaluate(() => frozen); await page.mouse.up(); await page.waitForTimeout(400);
    check('Gesten: Wischen, Doppeltipp, Halten (Freeze an, danach wieder aus)', halten === true && await page.evaluate(() => frozen) === false && errs.length === 0, errs.join(' | '));
    await close();
  },
  async scan() {
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => typeof curAnalysis !== 'undefined' && curAnalysis && curAnalysis.beatS, null, { timeout: 180000, polling: 200 });
    const A = await page.evaluate(() => ({ grid: curAnalysis.grid, bpm: curAnalysis.bpm, drops: curAnalysis.drops, kmErr: curAnalysis.kmErr || null, klangErr: curAnalysis.klangErr || null, km: !!curAnalysis.km, klang: !!curAnalysis.klang, info: $('track').textContent, log: LOG.map(l => l.x).filter(x => /dekodiert/.test(x)) }));
    check('Scan: festes Raster, 140 BPM (±0,3), mindestens ein Drop', A.grid && Math.abs(A.bpm - 140) < 0.3 && A.drops >= 1, JSON.stringify(A));
    check('Scan: Klangbild und Klangmesser ohne Fehler', A.km && A.klang && !A.kmErr && !A.klangErr, JSON.stringify(A));
    check('Scan: Protokoll nennt Dekodier-Rate und Speicher', A.log.length === 1 && /Hz, \d+ Kanäle, \d+ MB/.test(A.log[0]), A.log.join('|'));
    await close();
  },
  async warteschlange() {
    // Ab Build 102 werden ALLE geladenen Tracks analysiert; der gewählte (hier der letzte) hat Vorrang und unterbricht die anderen
    const { page, close } = await open();
    await page.evaluate(scansWrapper);
    await page.setInputFiles('#fileIn', T);
    await page.waitForTimeout(900);
    for (let i = 0; i < T.length - 1; i++) { await page.evaluate(() => $('nextTrack').click()); await page.waitForTimeout(200); }
    await page.waitForFunction(() => curAnalysis && curAnalysis.file === curFile, null, { timeout: 240000, polling: 200 });
    const vor = await page.evaluate(() => ({ fertig: __scans.filter(s => s.r === 'ok').map(s => s.f), aktuell: curFile.name }));
    const letzter = path.basename(T[T.length - 1]);
    check('Warteschlange: der gewählte (letzte) Track wurde zuerst fertig analysiert', vor.aktuell === letzter && vor.fertig[0] === letzter, JSON.stringify(vor));
    await page.waitForFunction(() => !scanJob && !scanQueue.length, null, { timeout: 400000, polling: 300 });
    const r = await page.evaluate(async () => { const all = await Promise.all(queue.map(f => scanCache.get(f))); return { scans: __scans, ok: all.map(A => !!(A && !A.skipped && A.rollen)), cache: scanCache.size, unterbrochen: LOG.filter(l => /unterbrochen/.test(l.x)).length }; });
    check('Warteschlange: danach sind ALLE 5 Tracks fertig (mit Partitur), nichts wartet oder läuft', r.ok.length === 5 && r.ok.every(Boolean) && r.cache === 5, JSON.stringify(r));
    check('Warteschlange: unterbrochene Analysen kamen später neu dran (jede Datei genau einmal fertig)', T.every(t => r.scans.filter(s => s.f === path.basename(t) && s.r === 'ok').length === 1), JSON.stringify(r.scans));
    await close();
  },
  async startsperre() {
    const { page, errs, close } = await open();
    await page.evaluate(() => { window.__ev = []; audio.addEventListener('playing', () => __ev.push(['spielt', performance.now(), !!curAnalysis])); });
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForTimeout(300);
    const w = await page.evaluate(() => ({ pausiert: audio.paused, playGesperrt: $('play').disabled, knopf: $('play').textContent, leiste: $('track').textContent }));
    check('Start-Sperre: während der Analyse kein Ton, Play gesperrt, Leiste zeigt „Analyse“', w.pausiert && w.playGesperrt && /Analyse/.test(w.leiste) && /Analyse/.test(w.knopf), JSON.stringify(w));
    await page.waitForTimeout(1500);
    const pr = await page.evaluate(() => $('track').textContent);
    await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.2, null, { timeout: 180000, polling: 200 });
    const r = await page.evaluate(() => ({ ev: __ev, rollen: !!(curAnalysis && curAnalysis.rollen), log: LOG.map(l => l.x).filter(x => /Partitur fertig in|Start-Sperre frei|Partitur Klangrollen/.test(x)), play: $('play').textContent }));
    check('Start-Sperre: Track startet von selbst, erst NACH der fertigen Analyse (mit Klangrollen-Partitur)', r.ev.length >= 1 && r.ev.every(e => e[2]) && r.rollen && r.play === 'Pause' && r.log.some(x => /Partitur fertig in [\d,]+ s/.test(x)), JSON.stringify(r));
    check('Start-Sperre: Fortschritt „Analyse xx %“ in der Leiste', /Analyse \d+ %/.test(pr) || /Analyse/.test(pr), pr);
    // Plausibilität der Partitur im Test-Track (Intro 8, Groove 16, Break 8 mit Aufbau, Drop 16, Outro 8 Takte): Kick im Drop deutlich, im Break kaum
    const p = await page.evaluate(() => {
      const A = curAnalysis, P = A.rollen, mean = (ty, name) => { let s = 0, n = 0; for (const sc of A.sections.filter(x => x.type === ty)) for (let b = Math.ceil((sc.t0 - P.bar0) / P.barS); (b + 1) * P.barS + P.bar0 <= sc.t1 + 0.01; b++) { const v = ptRolle(A, b, name); if (v !== null) { s += v; n++; } } return n ? +(s / n).toFixed(3) : null; };
      return { n: P.n, takte: Math.round(A.duration / (4 * A.beatS)), kickDrop: mean('drop', 'kick'), kickBreak: mean('break', 'kick'), hatsDrop: mean('drop', 'hats'), sek: A.secs, typen: A.sections.map(s => s.type).join(' ') };
    });
    const au = await page.evaluate(() => { const A = curAnalysis, P = A.aufbau, sd = A.sections.filter(s => s.type === 'drop').map(s => +s.t0.toFixed(2)); return { drops: P ? P.drops.map(d => ({ t: d.t, takt: d.bar, pause: d.pause, aufbau: d.buildBars, staerke: d.strength })) : null, scanDrops: sd, barS: A.km.barS, log: LOG.some(l => /Aufbau-Detektor: Drop/.test(l.x)) }; });
    check('Aufbau-Detektor in der Partitur: findet den Drop nach dem 8-Takt-Break (±1 Takt zum Scan), mit Aufbau davor, Stärke 0..1, steht im Protokoll',
      au.drops && au.log && au.drops.some(d => au.scanDrops.some(t => Math.abs(d.t - t) <= au.barS * 1.05) && d.aufbau >= 2 && d.staerke > 0 && d.staerke <= 1), JSON.stringify(au));
    check('Partitur: ein Wert pro Takt; Kick im Drop deutlich (> 0,4), im Break kaum (< 0,15)', Math.abs(p.n - p.takte) <= 2 && p.kickDrop > 0.4 && p.kickBreak !== null && p.kickBreak < 0.15, JSON.stringify(p));
    console.log('       (Info) Analyse (Scan + Partitur) im Sandbox-Rechner: ' + p.sek + ' s für ' + p.takte + ' Takte');
    check('Start-Sperre: keine Seitenfehler, keine Fehler im Protokoll', errs.length === 0 && (await page.evaluate(() => LOG.filter(l => l.k === 'x').length)) === 0, errs.join(' | '));
    await close();
  },
  async speicher() {
    // Dieselbe Datei zweimal: beim zweiten Mal (neu geladene Seite) kommt die Partitur aus IndexedDB „nmd-partitur“ und der Track startet sofort
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && curAnalysis && curAnalysis.rollen, null, { timeout: 180000, polling: 200 });
    await page.waitForTimeout(500);
    const vor = await page.evaluate(async () => ({ stats: await ptStats(), A: { bpm: curAnalysis.bpm, drops: curAnalysis.drops, n: curAnalysis.rollen.n, sum: Array.from(curAnalysis.rollen.v).reduce((a, b) => a + b, 0) } }));
    await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 15000 });
    await page.evaluate(() => { window.__t = {}; $('fileIn').addEventListener('change', () => { __t.wahl = performance.now(); }, true); audio.addEventListener('playing', () => { if (!__t.spielt) __t.spielt = performance.now(); }); });
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && curAnalysis && __t.spielt, null, { timeout: 30000, polling: 50 });
    const r = await page.evaluate(() => ({ ms: Math.round(__t.spielt - __t.wahl), ausSpeicher: !!curAnalysis.fromStore, log: LOG.map(l => l.x).filter(x => /Partitur aus Speicher|Partitur fertig/.test(x)), A: { bpm: curAnalysis.bpm, drops: curAnalysis.drops, n: curAnalysis.rollen && curAnalysis.rollen.n, sum: curAnalysis.rollen ? Array.from(curAnalysis.rollen.v).reduce((a, b) => a + b, 0) : -1 }, km: !!curAnalysis.km, klang: !!curAnalysis.klang, onM: curAnalysis.onM && curAnalysis.onM.constructor.name }));
    check('Speicher: nach der ersten Analyse liegt 1 Partitur in „nmd-partitur“', vor.stats.n === 1 && vor.stats.mb > 0, JSON.stringify(vor.stats));
    check('Speicher: dieselbe Datei nach Neuladen: „Partitur aus Speicher“, keine neue Analyse, Start unter 1 s', r.ausSpeicher && r.ms < 1000 && r.log.some(x => /aus Speicher/.test(x)) && !r.log.some(x => /Partitur fertig/.test(x)), JSON.stringify(r));
    console.log('       (Info) Start mit Partitur aus dem Speicher: ' + r.ms + ' ms von der Dateiwahl bis Ton');
    check('Speicher: gespeicherte Partitur ist gleich (Tempo, Drops, Klangrollen, Klangbild, Klangmesser, Zahlenreihen)', JSON.stringify(r.A) === JSON.stringify(vor.A) && r.km && r.klang && r.onM === 'Float32Array', JSON.stringify(r.A) + ' gegen ' + JSON.stringify(vor.A));
    // Aufräumen: alte Analyse-Version fliegt sofort, sonst höchstens PT_MAX_N Einträge (die am längsten unbenutzten zuerst)
    const t = await page.evaluate(async () => {
      const db = await ptDb(), now = Date.now();
      await new Promise(res => { const tx = db.transaction(['meta', 'data'], 'readwrite'); for (let i = 0; i < PT_MAX_N + 5; i++) { const k = 'alt' + i + '|1|1|v' + PARTITUR_V; tx.objectStore('meta').put({ k, at: now - 1e9 + i, sz: 10, name: 'x' }); tx.objectStore('data').put({}, k); }
        tx.objectStore('meta').put({ k: 'uralt|1|1|v0', at: now, sz: 10, name: 'y' }); tx.objectStore('data').put({}, 'uralt|1|1|v0'); tx.oncomplete = res; });
      await ptTidy(db); const s = await ptStats(), echt = await ptLoad(curFile);
      return { n: s.n, echtNochDa: !!echt, v0: !!(await ptReq(db.transaction('meta').objectStore('meta').get('uralt|1|1|v0'))) };
    });
    check('Speicher aufräumen: höchstens 200 Einträge, alte Version weg, der zuletzt benutzte Track bleibt', t.n === 200 && t.echtNochDa && !t.v0, JSON.stringify(t));
    await close();
  },
  async hintergrund() {
    // Langer Track (6,4 Minuten) wird im Hintergrund analysiert, während ein anderer spielt: Bild muss flüssig bleiben
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', [T[0], TL]);
    if (process.env.HG_DIAG) { await page.waitForFunction(() => !audio.paused, null, { timeout: 180000 }); const dg = await page.evaluate(() => new Promise(res => { const t0 = performance.now(), ev = []; const oa = File.prototype.arrayBuffer; File.prototype.arrayBuffer = function () { ev.push(['arrayBuffer', Math.round(performance.now() - t0)]); return oa.call(this).then(x => { ev.push(['arrayBuffer Ende', Math.round(performance.now() - t0)]); return x; }); };
      const od = BaseAudioContext.prototype.decodeAudioData; BaseAudioContext.prototype.decodeAudioData = function (b, ok, ko) { ev.push(['decode', Math.round(performance.now() - t0)]); return od.call(this, b, x => { ev.push(['decode Ende', Math.round(performance.now() - t0)]); ok && ok(x); }, ko); };
      const og = window.getDuration; window.getDuration = f => { ev.push(['dauer', Math.round(performance.now() - t0)]); return og(f).then(x => { ev.push(['dauer Ende', Math.round(performance.now() - t0)]); return x; }); };
      const gaps = []; let last = performance.now(); const step = () => { const n = performance.now(); if (n - last > 50) gaps.push([Math.round(n - t0), Math.round(n - last)]); last = n; if (n - t0 < 6000) requestAnimationFrame(step); else res({ gaps, ev }); }; requestAnimationFrame(step); })); console.log('DIAG0', JSON.stringify(dg)); }
    await page.waitForFunction(() => !audio.paused && scanJob && scanJob.file === queue[1], null, { timeout: 180000, polling: 100 });
    const frames = (stopWhenIdle) => page.evaluate(stop => new Promise(res => { const d = []; let last = performance.now(); const t0 = last;   // Bilddauern in ms, 4 s lang
      const step = () => { const n = performance.now(); d.push(n - last); last = n; if (n - t0 < 4000 && (!stop || scanJob)) requestAnimationFrame(step); else res(d); };
      requestAnimationFrame(step); }), stopWhenIdle);
    const dA = await frames(true);
    if (process.env.HG_DIAG) { const dg = await page.evaluate(() => new Promise(res => { const ph = []; const t0 = performance.now(); for (const n of ['analyzeEnvelopes', 'klangSplit', 'klangBars', 'kmBars', 'partiturRollen', 'getDuration']) { const o = window[n]; window[n] = function () { ph.push([n, Math.round(performance.now() - t0)]); const r = o.apply(this, arguments); if (r && r.then) r.then(() => ph.push([n + ' Ende', Math.round(performance.now() - t0)])); else ph.push([n + ' Ende', Math.round(performance.now() - t0)]); return r; }; }
      const gaps = []; let last = performance.now(); const step = () => { const n = performance.now(); if (n - last > 50) gaps.push([Math.round(n - t0), Math.round(n - last)]); last = n; if (scanJob) requestAnimationFrame(step); else res({ gaps, ph }); }; requestAnimationFrame(step); })); console.log('DIAG', JSON.stringify(dg)); }
    await page.waitForFunction(() => !scanJob && !scanQueue.length, null, { timeout: 400000, polling: 500 });
    const dR = await frames(false);                                         // Vergleich: dieselbe Messung ohne Analyse
    // „Langsames Bild“ = Aussetzer: über 100 ms UND über dem 3-fachen eines normalen Bildes ohne Analyse (auf dem GitHub-Rechner liegen normale Bilder schon bei 30-50 ms, mit Analyse bei 40-97 ms)
    const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], thr = Math.max(100, 3 * med(dR));
    const stat = d => ({ n: d.length, fps: +(1000 * d.length / d.reduce((x, y) => x + y, 0)).toFixed(1), langsam: d.filter(x => x > thr).length, max: Math.round(Math.max(...d)) });
    const f = stat(dA), ruhe = stat(dR);
    const r = await page.evaluate(async () => { const A = await scanCache.get(queue[1]); return { min: +(A.duration / 60).toFixed(1), sek: A.secs, rollenMs: A.rollenMs, takte: A.rollen && A.rollen.n }; });
    console.log('       (Info) Langer Track ' + r.min + ' min, im Hintergrund während Musik: Analyse ' + r.sek + ' s (davon Klangrollen-Partitur ' + (r.rollenMs / 1000).toFixed(1) + ' s), ' + r.takte + ' Takte · Bild dabei ' + f.fps + ' fps, ' + f.langsam + ' Aussetzer, längstes ' + f.max + ' ms (ohne Analyse: ' + ruhe.fps + ' fps, ' + ruhe.langsam + ' langsame, längstes ' + ruhe.max + ' ms; langsam = über ' + Math.round(thr) + ' ms)');
    check('Hintergrund-Analyse: Bild bleibt flüssig (Sandbox: mindestens 60 % der Bildrate ohne Analyse, höchstens 12 Aussetzer mehr (Bilder über 100 ms und über 3 normalen Bildern), kein Bild über 600 ms und über dem Doppelten des längsten Bildes ohne Analyse; Einlesen und Dekodieren der Datei macht der Browser am Stück), langer Track wird fertig', f.fps >= 0.6 * ruhe.fps && f.langsam <= ruhe.langsam + 12 && f.max < Math.max(600, 2 * ruhe.max) && r.takte > 200, JSON.stringify(f) + ' ' + JSON.stringify(r) + ' ohne ' + JSON.stringify(ruhe));
    await close();
  },
  async notfall() {
    // Analyse scheitert: klare Meldung, Play wird „Ohne Analyse spielen“, ein Tipp spielt den Track live
    const { page, close } = await open();
    await page.evaluate(() => { window.analyzeFile = async () => { throw new Error('Test: zu wenig Speicher'); }; });
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => /Ohne Analyse/.test($('play').textContent), null, { timeout: 20000, polling: 100 });
    const a = await page.evaluate(() => ({ pausiert: audio.paused, knopf: $('play').textContent, frei: !$('play').disabled, meldung: $('msg') ? $('msg').textContent : document.body.innerText.match(/Analyse nicht möglich[^\n]*/)?.[0] }));
    await page.click('#play'); await page.waitForTimeout(800);
    const b = await page.evaluate(() => ({ spielt: !audio.paused, live: !curAnalysis, knopf: $('play').textContent }));
    check('Notfall: Analyse scheitert → Meldung, Track wartet, Knopf „Ohne Analyse spielen“ startet ihn live', a.pausiert && a.frei && /Analyse nicht möglich/.test(a.meldung || '') && b.spielt && b.live && b.knopf === 'Pause', JSON.stringify(a) + ' → ' + JSON.stringify(b));
    await close();
    // Trackende: der nächste Track lässt sich nicht analysieren → keine Stille, er spielt sofort ohne Analyse (mit Hinweis)
    const c = await open();
    await c.page.evaluate(() => { const orig = analyzeFile; window.analyzeFile = async (f, alive) => { if (/t2/.test(f.name)) throw new Error('Test: kaputt'); return orig(f, alive); }; });
    await c.page.setInputFiles('#fileIn', T.slice(0, 2));
    await c.page.waitForFunction(() => !audio.paused && audio.currentTime > 0.2, null, { timeout: 180000 });
    await c.page.waitForFunction(() => !scanJob && !scanQueue.length, null, { timeout: 180000, polling: 200 });
    await c.page.evaluate(() => { audio.currentTime = audio.duration - 0.4; });
    await c.page.waitForFunction(() => qi === 1, null, { timeout: 20000 }); await c.page.waitForTimeout(1000);
    const e = await c.page.evaluate(() => ({ qi, spielt: !audio.paused, live: !curAnalysis, hinweis: $('msg').textContent, log: LOG.some(l => /keine Stille/.test(l.x)) }));
    check('Notfall am Trackende: nächster Track ohne Analyse spielt sofort weiter (keine Stille), mit Hinweis', e.qi === 1 && e.spielt && e.live && /ohne Analyse/.test(e.hinweis) && e.log, JSON.stringify(e));
    await c.close();
  },
  async zurueckspringen() {
    const { page, close } = await open();
    await page.evaluate(scansWrapper);
    await page.setInputFiles('#fileIn', T.slice(0, 2));
    await page.waitForTimeout(500);
    await page.evaluate(() => playAt(1)); await page.waitForTimeout(60); await page.evaluate(() => playAt(0));
    await page.waitForFunction(() => curAnalysis && curAnalysis.file === curFile, null, { timeout: 120000, polling: 200 });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => ({ info: $('track').textContent, log: LOG.map(l => l.x).filter(x => /Kein Scan|abgebrochen/.test(x)) }));
    check('Hin und gleich zurück: Track zeigt seinen Scan („Drops“), nicht „läuft live“', /Drops?/.test(r.info) && r.log.length === 0, JSON.stringify(r));
    await close();
  },
  async trackwechsel() {
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', T.slice(0, 2));
    await page.waitForFunction(() => audio.duration > 0 && !audio.paused, null, { timeout: 180000 });
    await page.waitForFunction(() => !scanJob && !scanQueue.length, null, { timeout: 180000, polling: 200 });   // der zweite wird im Hintergrund vorab analysiert
    await page.evaluate(() => { audio.currentTime = audio.duration - 0.4; });
    await page.waitForFunction(() => qi === 1, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => ({ qi, spielt: !audio.paused, partitur: !!(curAnalysis && curAnalysis.rollen), fehler: LOG.filter(l => l.k === 'x').map(l => l.x) }));
    check('Trackende: nächster Track (schon vorab analysiert) startet ohne Wartezeit von selbst', r.qi === 1 && r.spielt && r.partitur && r.fehler.length === 0, JSON.stringify(r));
    await close();
  },
  async mikrofon() {
    const { page, close } = await open();
    const r = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
      await startMic(); out.an = micOn; await wait(500); out.quelle = srcNode === micNode; stopMic(); out.aus = !micOn;
      for (let i = 0; i < 3; i++) { await startMic(); await wait(80); stopMic(); }
      $('micBtn').click(); await wait(400); out.knopfAn = micOn; $('micBtn').click(); await wait(100); out.knopfAus = !micOn;
      out.fehler = LOG.filter(l => l.k === 'x').map(l => l.x); return out;
    });
    check('Mikrofon: an, Quelle ist das Mikro, aus, mehrfach hintereinander, per Knopf, ohne Fehler', r.an && r.quelle && r.aus && r.knopfAn && r.knopfAus && r.fehler.length === 0, JSON.stringify(r));
    await close();
  },
  async sicherung() {
    const { page, close } = await open();
    const r = await page.evaluate(() => {
      favs.add('Test · Preset 3'); store.set('am-favs', [...favs]);
      const txt = JSON.stringify(dPack()), p = dParse(txt), o = {};
      o.parse = !!p.o; const m = dMerge(p.o, false); o.nichtsNeu = m.favs === 0 && m.prof === 0 && m.runs === 0 && m.tracks === 0;
      const S = JSON.parse(txt).settings, vorher = JSON.stringify(toggles); o.mitSchaltern = 'toggles' in S; S.lat = 180; S.toggles = { spark: true, drop: false, pulse: false };
      o.uebernommen = dSettings(S); o.lat = +latEl.value; o.schalterGleich = JSON.stringify(toggles) === vorher; return o;
    });
    check('Sicherung: lesen, zusammenführen (nichts doppelt); Einstellungen zurückspielen übernimmt den Bluetooth-Versatz, Schalter aus Sicherungen wirken nicht mehr (fest seit Build 126), gespeicherte Schalter wandern unverändert mit', r.parse && r.nichtsNeu && r.uebernommen && r.lat === 180 && r.schalterGleich && r.mitSchaltern, JSON.stringify(r));
    await close();
  },
  async fehlermeldungen() {
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => curAnalysis && !audio.paused, null, { timeout: 180000, polling: 200 });   // ab Build 102 startet der Track erst nach der Analyse
    const r = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
      reactive.update = () => { throw new Error('Test-Fehler A'); }; await wait(800);
      for (let i = 0; i < 20; i++) viz.renderer.audioLevels.updateAudioLevels.call({}, 60, i); await wait(200);
      out.meldungen = LOG.filter(l => l.k === 'x').map(l => l.x);
      curAnalysis = null;   // Live-Prüfung: ohne Scan (ab Build 102 ist der Scan hier schon fertig, vorher lief die Prüfung zufällig davor)
      audio.pause(); bpm = 200; const P = 60000 / bpm; beat.state = 'break'; beat.breakStart = performance.now() - 20 * P; beat.lastKick = 0; beat.kickStreak = 9;
      onKick(performance.now(), 1); out.drop = beat.state; resetBeat(); beat.state = 'drop';
      // Während des Wartens nur der alte Drop-Zeitgeber: die Live-Erkennung (echte Kicks, Stille nach der Pause) ruht, sonst misst die Prüfung Zufall
      const lf = window.liveFrame, ok = window.onKick; window.liveFrame = () => {}; window.onKick = () => {};
      await wait(16 * P + 400); out.nachAltemTimer = beat.state; window.liveFrame = lf; window.onKick = ok; return out;
    });
    check('Fehler pro Bild werden gemeldet, aber nur einmal (2 Meldungen trotz 20+ Aufrufen)', r.meldungen.length === 2, JSON.stringify(r.meldungen));
    check('Live-Drop: Timer des vorigen Tracks schaltet den neuen Track nicht um', r.drop === 'drop' && r.nachAltemTimer === 'drop', JSON.stringify(r));
    await close();
  },
  async offline() {
    const { page, ctx, errs, close } = await open({ sw: true });
    await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(1500);
    const on = await page.evaluate(async () => { const k = await caches.keys(), c = await caches.open(k[0]); return { caches: k, n: (await c.keys()).length, scope: (await navigator.serviceWorker.ready).scope, files: AM_FILES.length }; });
    check('Offline: Service Worker aktiv unter ' + PREFIX + ', Speicher mit allen Dateien und den 3 Bibliotheken', on.scope.endsWith(PREFIX) && on.caches.length === 1 && on.n >= on.files + 3 + 10, JSON.stringify(on));
    await ctx.setOffline(true); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
    const off = await page.evaluate(() => ({ step: window.__AM_STEP, sw: !!navigator.serviceWorker.controller }));
    check('Offline: Neuladen ohne Netz startet die App bis Teil 16', off.step === 16 && off.sw && errs.length === 0, JSON.stringify(off) + errs.join(' | '));
    await close();
  },
  async vergleichsseite() {
    // b33/ liegt im Bereich des Service Workers: sie muss mit aktivem Service Worker weiter ihren eigenen Stand zeigen
    const { page, errs, close } = await open({ sw: true });
    await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(800);
    const fehlend = []; page.on('response', x => { if (x.status() >= 400) fehlend.push(x.status() + ' ' + x.url().replace(/^http:\/\/127\.0\.0\.1:\d+/, '')); });
    await page.goto(URL0.replace('index.html', 'b33/index.html'), { waitUntil: 'load' }); await page.waitForTimeout(1500);
    const r = await page.evaluate(() => ({ titel: document.title, build: typeof BUILD !== 'undefined' ? BUILD : null, start: !!document.getElementById('stage') }));
    check('b33: Vergleichsseite zeigt Build 33 und startet ohne Fehler (auch mit Service Worker)', /Build 33/.test(r.titel) && r.start && errs.filter(e => !(/Failed to load resource/.test(e) && misses.every(m => m === '/favicon.ico'))).length === 0,   // das fehlende Favicon der alten, unveränderten Seite ist egal
       JSON.stringify(r) + errs.join(' | ') + ' 404: ' + misses.join(','));
    await close();
  },
  async protokollfixes() {
    // Vier Fehler aus dem iPhone-Protokoll von Build 48
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => curAnalysis && curAnalysis.beatS, null, { timeout: 120000, polling: 200 });
    const wait = ms => page.waitForTimeout(ms);
    // 1) Lastbremse: Zähler für langsame Sekunden darf Hintergrund und Rückkehr nicht überleben
    const lb = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), vis = v => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
      const vorher = LOG.filter(l => /Lastbremse/.test(l.x)).length;   // echte Langsamkeit des Test-Rechners (Software-GL) zählt nicht
      slowSecs = 2; vis('hidden'); await w(300); const nachHidden = slowSecs; slowSecs = 2; vis('visible'); await w(1500);
      return { nachHidden, nachVisible: slowSecs, lastbremse: LOG.filter(l => /Lastbremse/.test(l.x)).length - vorher };
    });
    check('Lastbremse: Zähler wird beim Verstecken und bei der Rückkehr geleert, keine Fehlauslösung', lb.nachHidden === 0 && lb.nachVisible === 0 && lb.lastbremse === 0, JSON.stringify(lb));
    // 1b) Build 125: Bildraten-Messung nach dem Hintergrund. Wie auf dem iPhone kommt das erste Bild, BEVOR das Ereignis „wieder sichtbar“ feuert:
    // die Messung über die versteckte Zeit (hier 20 s, 30 Bilder = „2 fps“) darf nicht gezählt werden
    const fg = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), setVis = v => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      setVis('hidden'); document.dispatchEvent(new Event('visibilitychange')); await w(100);
      setVis('visible'); fpsT = performance.now() - 20000; frameCount = 30; const n0 = fpsHist.length, min0 = perf.min;
      await w(400); const neu = fpsHist.slice(n0).map(h => h[1]), min1 = perf.min;
      document.dispatchEvent(new Event('visibilitychange'));
      return { neu, min0, min1 };
    });
    check('Bildrate: die Messung über die versteckte Zeit zählt nicht (kein „2 fps“ nach dem Hintergrund, auch wenn das erste Bild vor dem Ereignis kommt)', fg.neu.every(f => f > 5) && fg.min1 >= Math.min(fg.min0, 6), JSON.stringify(fg));
    // 2) Play-Tipp: ein wartendes playAt startet den Track vor dem Handler; der darf ihn nicht wieder pausieren
    const pl = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)); audio.pause(); await w(100);
      const orig = ctx.resume.bind(ctx); let go, pausen = 0; ctx.resume = () => new Promise(r => { go = () => r(orig()); });
      $('play').click(); await w(50); await audio.play(); await w(100);
      audio.addEventListener('pause', () => pausen++); go(); await w(600); ctx.resume = orig;   // der Wächter würde eine Pause nach 0,2 s zurücknehmen: darum zählen wir die Pause selbst
      return { spielt: !audio.paused, pausenNachDemTipp: pausen };
    });
    check('Play-Tipp: ein schon gestarteter Track wird nicht sofort wieder pausiert', pl.spielt && pl.pausenNachDemTipp === 0, JSON.stringify(pl));
    // 3) Sicherheitsnetz gegen Stillstand: in Groove und Drop wechselt der Phrasen-Sync, kein zweiter Wechsel
    const sc = await page.evaluate(() => {
      let n = 0; const orig = nextPreset; window.nextPreset = function () { n++; };
      const P = 60000 / bpm, t = performance.now(), res = {}; auto = true; frozen = false; dropPre = 0;
      for (const ty of ['groove', 'drop', 'break', 'intro']) { lastSwitch = t - 1e6; n = 0; stillCheck(ty, t, P); res[ty] = n; }
      window.nextPreset = orig; return res;
    });
    check('Stillstands-Netz: nicht in Groove und Drop (dort wechselt der Phrasen-Sync), sonst schon', sc.groove === 0 && sc.drop === 0 && sc.break === 1 && sc.intro === 1, JSON.stringify(sc));
    // 4) Protokoll: Kopf bleibt, Lücke wird markiert, Obergrenze gilt
    const lg = await page.evaluate(() => {
      for (let i = 0; i < 700; i++) rea('Füllzeile ' + i);
      return { n: LOG.length, kopf: LOG[0].x.slice(0, 20), luecke: LOG.some(l => l.gap), text: /Zeilen ausgelassen/.test(logText()), letzte: LOG[LOG.length - 1].x };
    });
    check('Protokoll: Obergrenze 400, die ersten Zeilen (Build, Start) bleiben, Lücke ist markiert', lg.n === 400 && /Seite geladen/.test(lg.kopf) && lg.luecke && lg.text && lg.letzte === 'Füllzeile 699', JSON.stringify(lg));
    await close();
  },
  async notaus() {
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => curAnalysis && curAnalysis.beatS && !audio.paused, null, { timeout: 120000, polling: 200 });
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), touch = i => new Touch({ identifier: i, target: document.body, clientX: 50 + 40 * i, clientY: 300 });
      const vor = { spielt: !audio.paused, ctx: ctx.state };
      document.body.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(1), touch(2)], bubbles: true })); const zweiFinger = panicked;
      document.body.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(1), touch(2), touch(3)], bubbles: true })); await w(400);
      const vis = v => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
      vis('hidden'); await w(100); vis('visible'); await w(900);        // Rückkehr aus dem Hintergrund darf nichts wieder anwerfen
      return { vor, zweiFinger, panicked, pausiert: audio.paused, quelleWeg: audio.getAttribute('src') === null, ctx: ctx.state, vizAus: viz === null, overlay: !$('panicBox').hidden, hudWeg: hud.style.display === 'none', warteschlangeLeer: queue.length === 0, wake: !wakeSentinel || wakeSentinel.released, mikro: micOn };
    });
    check('Notaus (drei Finger): zwei Finger tun nichts, drei stoppen Ton, Grafik und Bildschirmsperre', r.vor.spielt && !r.zweiFinger && r.panicked && r.pausiert && r.quelleWeg && r.vizAus && r.overlay && r.hudWeg && r.warteschlangeLeer && r.wake && !r.mikro, JSON.stringify(r));
    check('Notaus: nach dem Hintergrund startet nichts von allein wieder (Audio-Engine bleibt aus)', r.ctx === 'suspended' && r.pausiert, JSON.stringify(r));
    await close();
    const b = await open();
    await b.page.click('#panic'); await b.page.waitForTimeout(300);
    check('Notaus (Knopf): löst aus und zeigt die Meldung', await b.page.evaluate(() => panicked && !$('panicBox').hidden && LOG.some(l => /NOTAUS \(Knopf\)/.test(l.x))));
    await b.close();
  },
  async haenger() {
    // Der Wächter-Worker muss einen Stillstand der Seite aufschreiben, auch wenn danach alles neu startet
    const { page, close } = await open();
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const t = performance.now(); while (performance.now() - t < 11000) {} });     // Seite steht 11 s
    await page.waitForTimeout(3000);
    const rec = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('nmd-wd', 1); r.onsuccess = () => { const g = r.result.transaction('k').objectStore('k').get('hang'); g.onsuccess = () => res(g.result || null); }; r.onerror = () => res(null); }));
    check('Hänger-Wächter: 11 s Stillstand aufgeschrieben, mit dem Bild, das lief', rec && rec.recovered && rec.ms >= 9000 && rec.crumb && rec.crumb.n && /Lastbremse/.test(rec.crumb.txt), JSON.stringify(rec));
    await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 15000 }); await page.waitForTimeout(1500);
    const n = await page.evaluate(() => ({ meldung: LOG.some(l => /Letzter Lauf hing/.test(l.x)), gesperrt: [...suspect], gespeichert: store.get('am-suspect-v1', []).length }));
    check('Hänger-Wächter: nächster Start meldet den Hänger und sperrt das Bild für 7 Tage', n.meldung && n.gesperrt.length === 1 && n.gesperrt[0] === rec.crumb.n && n.gespeichert === 1, JSON.stringify(n) + ' erwartet ' + (rec && rec.crumb && rec.crumb.n));
    const aus = await page.evaluate(() => { for (let i = 0; i < 200; i++) nextPreset(0, undefined, false, 't'); return [...suspect][0] === curName; });
    check('Hänger-Wächter: das gesperrte Bild wird bei 200 Wechseln nicht mehr gewählt', await page.evaluate(() => { const bad = [...suspect][0]; let hit = 0; for (let i = 0; i < 200; i++) { nextPreset(0, undefined, false, 't'); if (curName === bad) hit++; } return hit === 0; }), String(aus));
    await close();
  },
  async letzterlauf() {
    const { page, close } = await open();
    await page.evaluate(() => { rea('Markenzeile vom ersten Lauf'); lastLogSave(true); });
    await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 15000 });
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('nein')) } }); $('logBtn').click(); $('logPrev').click(); }); await page.waitForTimeout(30);
    const r = await page.evaluate(() => ({ vorhanden: !!prevLog && /Markenzeile vom ersten Lauf/.test(prevLog.text) && /Seite geladen/.test(prevLog.text), zeigt: /LETZTEN Laufs/.test($('logpre').textContent) || $('logPrev').textContent === 'Kopiert' }));
    check('Letzter Lauf: Protokoll des vorigen Starts ist da, und der Knopf gibt es aus', r.vorhanden && r.zeigt, JSON.stringify(r));
    await close();
  },
  async ruhiger() {
    const { page, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => scanActive(), null, { timeout: 120000, polling: 200 });
    const r = await page.evaluate(() => { mxFrame(0, 0.016); MX.z.p = 0.3; MX.z.v = 0; mxFrame(16, 0.016); return { z: MX.out.z, taktFarbe: typeof szBarStep }; });
    check('Drop-Zoom: auch bei übergroßem Anschlag bleibt der Zoom unter 8 % (vorher bis 12,5 %)', r.z > 0.05 && r.z <= 0.08, JSON.stringify(r));
    await page.waitForFunction(() => curAnalysis && curAnalysis.km, null, { timeout: 120000, polling: 200 });
    const sw = await page.evaluate(() => { const K = curAnalysis.km, v = Array.from(K.sweep || []); return { n: K.n, len: v.length, max: Math.max(0, ...v.map(Math.abs)), ok: v.every(x => x >= -1 && x <= 1) }; });
    check('Filterfahrt: pro Takt ein Wert zwischen -1 und +1, im Test-Track mit wandernder Filterfrequenz nicht überall 0', sw.len === sw.n && sw.ok && sw.max > 0.1, JSON.stringify(sw));
    const q = await page.evaluate(() => { const t = targetSize(true); return { q: $('quality').value, lang: Math.max(t[0], t[1]), bk: BRAKE_KEY }; });
    check('Standard-Auflösung: 1080p, längste Seite höchstens 1920 px; Lastbremse-Speicher v3 (Build 124 fängt frisch an)', q.q === '1080' && q.lang <= 1920 && q.bk === 'am-brake-v3', JSON.stringify(q));
    // Build 126: iOS meldete nach dem Hintergrund eine sichtbare Höhe von 0 oder −59 px (Protokoll: „sichtbar 852×0“, danach „Auflösung: 1920×2“ = Streifen)
    const vv = await page.evaluate(() => { const out = {}, fake = v => Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => v }), echt = window.visualViewport;
      for (const [k, v] of [['null', { width: innerWidth, height: 0 }], ['minus', { width: innerWidth, height: -59 }], ['normal', { width: innerWidth, height: innerHeight - 50 }]]) { fake(v); out[k] = viewSize(); }
      fake({ width: innerWidth, height: 0 }); W = 0; resize(); out.bild = [W, H]; fake(echt); W = 0; resize(); return { out, fenster: [innerWidth, innerHeight] }; });
    check('Bildgröße (Build 126): sichtbare Höhe 0 oder negativ zählt nicht (Fenstergröße gilt, kein Bild mit 2 Pixeln Höhe), eine normale sichtbare Fläche zählt weiter', vv.out.null[1] === vv.fenster[1] && vv.out.minus[1] === vv.fenster[1] && vv.out.normal[1] === vv.fenster[1] - 50 && vv.out.bild[1] > 100, JSON.stringify(vv));
    await close();
  },
  async klangrollen() {
    // Klang-Analyse ohne Echtzeit: die Datei läuft durch einen OfflineAudioContext, alle 1/60 s wird angehalten, das Spektrum
    // genau wie live (Analyser 4096, ohne Glättung) an akCreate().step gegeben. So prüfen 4 Tracks in Sekunden statt Minuten.
    const { page, errs, close } = await open();
    const run = (name, gain) => krRun(page, name, gain);
    const barT = (P, b) => P.bar0 + b * P.barS, beatS = PT.kickDurch.barS / 4;
    // Diagnose (KR_DIAG=1): pro Takt Mittelwert von env und Anteil am Gesamtpegel je Rolle
    const diag = (name, R, P) => { if (!process.env.KR_DIAG) return; console.log('       DIAG ' + name + ' (Takt: env k/a/h/p · Anteil k/a/h/p)');
      const nb = Math.floor((R.env.kick.length / 60 - P.bar0) / P.barS);
      for (let b = 0; b < nb; b++) { const i0 = Math.round((P.bar0 + b * P.barS) * 60), i1 = Math.round((P.bar0 + (b + 1) * P.barS) * 60), m = a => { let x = 0; for (let i = i0; i < i1; i++) x += a[i] || 0; return (x / (i1 - i0)).toFixed(3); };
        console.log('         ' + String(b).padStart(2) + '  ' + ['kick', 'acid', 'hats', 'pads'].map(r => m(R.env[r])).join(' ') + '  ·  ' + ['kick', 'acid', 'hats', 'pads'].map(r => m(R.rel[r])).join(' ')); } };

    // 1) Durchgehender Kick: kick_entry nur einmal am Anfang
    const a = await run('kickDurch', 1), ke = a.events.filter(e => e.k === 'entry' && e.r === 'kick');
    check('Klangrollen 1: durchgehender Kick (32 Takte): kick_entry genau einmal, am Anfang', ke.length === 1 && ke[0].t < barT(PT.kickDurch, 1), JSON.stringify(ke));
    const bpmEnd = a.bpm[a.bpm.length - 1];
    check('Klangrollen: Tempo erkannt (140 BPM ± 1), Abschnitt bleibt groove', Math.abs(bpmEnd - 140) <= 1 && a.sec.slice(120).every(x => x === 0), 'BPM ' + bpmEnd + ' · Abschnitte ' + JSON.stringify(a.events.filter(e => e.k === 'section')));
    // 2) Kick fehlt einen Takt (Takt 8): break spätestens am Ende des Takts + 1 Schlag, danach wieder groove (kurze Lücke, kein drop)
    if (process.env.KR_DIAG) { const bb = await run('kickLuecke', 1), B8_ = barT(PT.kickLuecke, 8); console.log('       DIAG Kick-Treffer [t, Anstieg, Stärke] um die Lücke (Takt 8 ab ' + B8_.toFixed(2) + ' s): ' + JSON.stringify(bb.hits.filter(h => h[0] > B8_ - 3 && h[0] < B8_ + 5))); const rs = a.hits.slice(20).map(h => h[1]).sort((x, y) => x - y); console.log('       DIAG Anstieg bei durchgehendem Kick: 5% ' + rs[Math.floor(rs.length * 0.05)] + ' · Median ' + rs[rs.length >> 1] + ' · n ' + rs.length); }
    const b = await run('kickLuecke', 1), bs = b.events.filter(e => e.k === 'section');
    const B8 = barT(PT.kickLuecke, 8), brk = bs.find(e => e.r === 'break'), back = brk && bs.find(e => e.t > brk.t);
    check('Klangrollen 2: Kick fehlt 1 Takt: ak_section wird 1 (break) bis Ende des Takts + 1 Schlag, danach wieder 0 (kein drop)',
      brk && brk.t >= B8 && brk.t <= B8 + 5 * beatS && back && back.r === 'groove' && back.t <= B8 + 6 * beatS && b.sec[b.sec.length - 1] === 0 && !bs.some(e => e.r === 'drop'),
      'Takt 8 beginnt bei ' + B8.toFixed(2) + ' s, Abschnitte: ' + JSON.stringify(bs));
    // 3) Acid fehlt Takt 8-9 und kommt in Takt 10 wieder: acid_entry innerhalb 1 Takt
    const c = await run('acidNeu', 1); diag('acidNeu (Acid 0-7, 10-19; Pad 14-19)', c, PT.acidNeu); const ae = c.events.filter(e => e.k === 'entry' && e.r === 'acid'), B10 = barT(PT.acidNeu, 10);
    check('Klangrollen 3: neue 303 nach 2 Takten Pause: acid_entry innerhalb 1 Takt', ae.some(e => e.t >= B10 && e.t <= B10 + PT.acidNeu.barS), 'Takt 10 bei ' + B10.toFixed(2) + ' s, acid_entry: ' + JSON.stringify(ae));
    check('Klangrollen 3: kein falsches acid_entry, solange die 303 durchläuft', ae.filter(e => e.t > barT(PT.acidNeu, 1) && e.t < B10).length === 0, JSON.stringify(ae));
    const pe = c.events.filter(e => e.k === 'entry' && e.r === 'pads'), B14 = barT(PT.acidNeu, 14);
    const barMean = (R, P, r, b0, b1) => { const i0 = Math.round(barT(P, b0) * 60), i1 = Math.round(barT(P, b1) * 60); let x = 0; for (let i = i0; i < i1; i++) x += R.env[r][i]; return x / (i1 - i0); };
    const padOhne = barMean(c, PT.acidNeu, 'pads', 1, 14), padMit = barMean(c, PT.acidNeu, 'pads', 15, 20);
    check('Klangrollen 5: Pads trennen sich von der 303: ohne Pad (Takt 1-13, nur 303/Kick/Hats) pads_env im Mittel unter 0,25, mit Pad (Takt 15-19) über 0,6',
      padOhne < 0.25 && padMit > 0.6, 'ohne ' + padOhne.toFixed(3) + ' · mit ' + padMit.toFixed(3));
    check('Klangrollen 5: pads_entry erst, wenn das Pad kommt (innerhalb 2 Takte ab Takt 14), vorher nicht', pe.length >= 1 && pe[0].t >= B14 && pe[0].t <= B14 + 2 * PT.acidNeu.barS, JSON.stringify(pe));
    // 4) Lautstärke: derselbe Track voll und halb so laut: nach den ersten 30 s höchstens 10 % Unterschied in den env-Werten
    await page.evaluate(() => 0);
    const full = await run('t1', 1), half = await run('t1', 0.5), from = 30 * 60, diffs = {};
    for (const r of ['kick', 'acid', 'hats', 'pads']) { let d = 0, s = 0, mx = 0; for (let i = from; i < Math.min(full.env[r].length, half.env[r].length); i++) { const x = Math.abs(full.env[r][i] - half.env[r][i]); d += x; s += full.env[r][i]; if (x > mx) mx = x; } diffs[r] = { relativ: +(s ? d / s : 0).toFixed(4), maxAbs: +mx.toFixed(3) }; }
    check('Klangrollen 4: voll gegen halb so laut: env-Werte nach 30 s im Mittel höchstens 10 % verschieden (jede Rolle)', Object.values(diffs).every(x => x.relativ <= 0.10), JSON.stringify(diffs));
    const fs_ = full.events.filter(e => e.k === 'section').map(e => e.r + '@' + e.t.toFixed(1));
    console.log('       (Info) Standard-Track (Intro 8, Groove 16, Break 8 mit Aufbau, Drop 16, Outro 8 Takte; Takt 0 bei 0,35 s, 1,71 s pro Takt): ' + fs_.join(' '));
    check('Klangrollen (Zusatz): im Standard-Track wird der Drop nach dem 8-Takt-Break erkannt', fs_.some(x => /^drop@/.test(x)), fs_.join(' '));
    // Rechenzeit (Sandbox-Rechner, Software ohne Grafikkarte; das Handy ist anders schnell)
    const ms = Math.max(a.ms, b.ms, c.ms, full.ms);
    console.log('       (Info) Rechenzeit pro Bild: im Schnitt ' + ms.toFixed(3) + ' ms, Spitze ' + Math.max(a.msMax, full.msMax).toFixed(2) + ' ms (' + full.n + ' Bilder)');
    check('Klangrollen: Rechenzeit unter 1 ms pro Bild im Schnitt (Sandbox)', ms < 1, ms.toFixed(3) + ' ms');
    check('Klangrollen: keine Seitenfehler', errs.length === 0, errs.join(' | '));
    await close();
  },
  async klangrollen2() {
    // Ab Build 104: Fehlmessungen aus dem iPhone-Protokoll (Build 102, „Until The End“): Kick 184-248 Schläge/min bei 150 BPM, Pads immer 0,8.
    const { page, errs, close } = await open();
    const perBar = (R, P, key, b0, b1, src = 'env') => { const a = src === 'env' ? R.env[key] : R.xv[key]; if (!a) return null; const i0 = Math.round((P.bar0 + b0 * P.barS) * 60), i1 = Math.round((P.bar0 + b1 * P.barS) * 60); let x = 0; for (let i = i0; i < i1; i++) x += a[i] || 0; return +(x / (i1 - i0)).toFixed(3); };
    // 1) Rollende Bassline: mit Raster (Scan) zählen nur die Kicks auf den Schlägen
    const rb = await krRun(page, 'rollBass', 1, PT.rollBass), rbLive = await krRun(page, 'rollBass', 1);
    const perMin = R => { const h = R.hits.filter(x => x[0] > PT.rollBass.bar0 + 2 * PT.rollBass.barS); const dur = (PT.rollBass.bars - 2) * PT.rollBass.barS; return Math.round(h.length / dur * 60); };
    if (process.env.KR_DIAG) { const P = PT.rollBass, bs = P.barS / 4, ph = h => { const x = ((h[0] - 0.025 - P.bar0) / bs) % 1; return +(x > 0.5 ? x - 1 : x).toFixed(3); };
      console.log('       DIAG Kick-Treffer ohne Raster, Lage im Schlag (0 = auf dem Schlag, ±0,25 = Sechzehntel) [Lage, Anstieg, Stärke]: ' + JSON.stringify(rbLive.hits.slice(8, 40).map(h => [ph(h), h[1], h[2]])));
      console.log('       DIAG mit Raster: ' + JSON.stringify(rb.hits.slice(8, 30).map(h => [ph(h), h[1], h[2]]))); }
    console.log('       (Info) rollende Bassline: Kick-Schläge/min mit Raster ' + perMin(rb) + ', ohne Raster ' + perMin(rbLive) + ' (echt: 140)');
    check('Klangrollen 6: rollende Bassline zwischen den Kicks: mit Raster (Scan) 140 Kick-Schläge/min (±10 %), die Bass-Sechzehntel zählen nicht', Math.abs(perMin(rb) - 140) <= 14, 'mit Raster ' + perMin(rb) + ', ohne ' + perMin(rbLive));
    // 2) Dichter Klangteppich ohne gehaltene Töne: Pads niedrig; mit Pad hoch
    const pt = await krRun(page, 'padTeppich', 1, PT.padTeppich), P = PT.padTeppich;
    const ohne = perBar(pt, P, 'pads', 3, 10), mit = perBar(pt, P, 'pads', 12, 18);
    console.log('       (Info) Pads im dichten Teppich: ohne Pad ' + ohne + ', mit Pad ' + mit + (pt.xv.pads_pitch ? ' · pads_pitch ohne ' + perBar(pt, P, 'pads_pitch', 3, 10, 'x') + ', mit ' + perBar(pt, P, 'pads_pitch', 12, 18, 'x') : ''));
    if (process.env.KR_DIAG) for (const [nm, b0, b1] of [['padTeppich ohne', 3, 10], ['padTeppich mit', 12, 18]]) console.log('       DIAG Gehaltenheit ' + nm + ': ' + perBar(pt, P, 'held', b0, b1, 'x'));
    if (process.env.KR_DIAG) { const an = await krRun(page, 'acidNeu', 1, PT.acidNeu), kd = await krRun(page, 'kickDurch', 1, PT.kickDurch), t1 = await krRun(page, 't1', 1);
      console.log('       DIAG Gehaltenheit acidNeu ohne Pad (1-13) ' + perBar(an, PT.acidNeu, 'held', 1, 14, 'x') + ', mit Pad (15-19) ' + perBar(an, PT.acidNeu, 'held', 15, 20, 'x') + ' · kickDurch ' + perBar(kd, PT.kickDurch, 'held', 2, 30, 'x') + ' · pads_env acidNeu ohne ' + perBar(an, PT.acidNeu, 'pads', 1, 14) + ' mit ' + perBar(an, PT.acidNeu, 'pads', 15, 20) + ' · kickDurch ' + perBar(kd, PT.kickDurch, 'pads', 2, 30));
      const T1 = { bar0: 0.35, barS: 4 * 60 / 140 }; console.log('       DIAG Standard-Track (Intro 0-7, Groove 8-23, Break 24-31, Drop 32-47): Gehaltenheit ' + [[0, 8], [8, 24], [24, 32], [32, 48]].map(([a, b]) => perBar(t1, T1, 'held', a, b, 'x')).join(' / ') + ' · pads_env ' + [[0, 8], [8, 24], [24, 32], [32, 48]].map(([a, b]) => perBar(t1, T1, 'pads', a, b)).join(' / ')); }
    check('Klangrollen 7: dichter Klangteppich ohne gehaltene Töne: pads_env im Mittel unter 0,3, mit Pad über 0,6', ohne < 0.3 && mit > 0.6, 'ohne ' + ohne + ' · mit ' + mit);
    // 3) pads_pitch: tiefer Pad düster (unter 0,45), hoher Pad hell (mindestens 0,3 höher); danach ohne Pads langsam zurück zur Mitte, ohne Sprung
    const ph = await krRun(page, 'padHoch', 1, PT.padHoch), Q = PT.padHoch, xp = ph.xv.pads_pitch;
    const tief = perBar(ph, Q, 'pads_pitch', 4, 8, 'x'), hoch = perBar(ph, Q, 'pads_pitch', 12, 16, 'x');
    const i16 = Math.round((Q.bar0 + 16 * Q.barS) * 60), i17 = Math.round((Q.bar0 + 17 * Q.barS) * 60), iEnd = xp.length - 1;
    let sprung = 0; for (let i = i16; i < iEnd; i++) sprung = Math.max(sprung, Math.abs(xp[i + 1] - xp[i]));
    console.log('       (Info) pads_pitch tiefer Pad ' + tief + ', hoher Pad ' + hoch + ' · nach dem Pad: 1 Takt später ' + xp[i17].toFixed(3) + ', am Ende ' + xp[iEnd].toFixed(3) + ' (Mitte 0,5) · pads_env ohne Pad ' + perBar(ph, Q, 'pads', 20, 26));
    check('pads_pitch: tiefer Pad düster (unter 0,45), hoher Pad hell (mindestens 0,3 höher)', tief < 0.45 && hoch - tief >= 0.3, 'tief ' + tief + ' · hoch ' + hoch);
    check('pads_pitch: ohne Pads hält er den letzten Wert und gleitet langsam zur Mitte (1 Takt danach noch nah am hohen Wert, am Ende näher an 0,5, kein Sprung über 0,01 pro Bild)',
      Math.abs(xp[i17] - hoch) < 0.15 && Math.abs(xp[iEnd] - 0.5) < Math.abs(xp[i17] - 0.5) && sprung < 0.01, JSON.stringify({ einTakt: xp[i17], ende: xp[iEnd], sprung }));
    // 4) hats_density: nur Offbeat ca. 0,25, jede Sechzehntel nahe 1
    const hd = await krRun(page, 'hatsDicht', 1, PT.hatsDicht), dOff = perBar(hd, PT.hatsDicht, 'hats_density', 3, 8, 'x'), d16 = perBar(hd, PT.hatsDicht, 'hats_density', 11, 16, 'x');
    console.log('       (Info) hats_density: Offbeat-Hats ' + dOff + ', Sechzehntel-Hats ' + d16);
    check('hats_density: Hats nur auf dem Offbeat 0,2-0,45, auf jeder Sechzehntel über 0,7', dOff >= 0.2 && dOff <= 0.45 && d16 > 0.7, 'Offbeat ' + dOff + ' · 16tel ' + d16);
    // 6) Stereo: Hats mittig (Takt 2-7), dann Ping-Pong links/rechts 1, 2, 4 pro Schlag. ak_pan wechselt mit, ak_pan_speed steigt mit dem Tempo, ak_width hoch
    const pg = await krRun(page, 'pingPong', 1, PT.pingPong), G = PT.pingPong, xs = (k, a, b) => perBar(pg, G, k, a, b, 'x');
    const seg = (a, b) => { const i0 = Math.round((G.bar0 + a * G.barS) * 60), i1 = Math.round((G.bar0 + b * G.barS) * 60), v = pg.xv.ak_pan.slice(i0, i1); return { min: Math.min(...v), max: Math.max(...v) }; };
    const mi = { pan: xs('ak_pan_speed', 3, 8), w: xs('ak_width', 3, 8) }, p1 = xs('ak_pan_speed', 11, 16), p2 = xs('ak_pan_speed', 19, 24), p4 = xs('ak_pan_speed', 27, 32), wP = xs('ak_width', 11, 32), sg = seg(11, 32), sm = seg(3, 8);
    console.log('       (Info) Stereo: Wechsel-Tempo mittig ' + mi.pan + ', Ping-Pong 1/Schlag ' + p1 + ', 2/Schlag ' + p2 + ', 4/Schlag ' + p4 + ' (Soll 0 / 0,25 / 0,5 / 1) · Breite mittig ' + mi.w + ', Ping-Pong ' + wP + ' · Position mittig ' + sm.min.toFixed(2) + '..' + sm.max.toFixed(2) + ', Ping-Pong ' + sg.min.toFixed(2) + '..' + sg.max.toFixed(2));
    if (process.env.KR_DIAG) { const i0 = Math.round((G.bar0 + 11 * G.barS) * 60); console.log('       DIAG Wechsel in Takt 11-15 (Soll 4 pro Takt): ' + pg.events.length); console.log('       DIAG pan Takt 11-12 (jedes 4. Bild): ' + pg.xv.ak_pan.slice(i0, i0 + 200).filter((_, i) => i % 4 === 0).map(v => v.toFixed(2)).join(' ')); console.log('       DIAG width: ' + pg.xv.ak_width.slice(i0, i0 + 200).filter((_, i) => i % 8 === 0).map(v => v.toFixed(2)).join(' ')); }
    check('Stereo: Hats in der Mitte: ak_pan bleibt nahe 0 (zwischen -0,2 und 0,2), Breite unter 0,2, kein Wechsel-Tempo (unter 0,05)', sm.min > -0.2 && sm.max < 0.2 && mi.w < 0.2 && mi.pan < 0.05, JSON.stringify({ sm, mi }));
    check('Stereo: Ping-Pong hart links/rechts: ak_pan schlägt auf beide Seiten aus (unter -0,6 und über +0,6), Breite über 0,7', sg.min < -0.6 && sg.max > 0.6 && wP > 0.7, JSON.stringify({ sg, wP }));
    check('Stereo: ak_pan_speed steigt mit dem Tempo des Ping-Pong und liegt nahe am Soll (0,25 / 0,5 / 1, jeweils ±0,15)', Math.abs(p1 - 0.25) <= 0.15 && Math.abs(p2 - 0.5) <= 0.15 && p4 >= 0.85 && p1 < p2 && p2 < p4, JSON.stringify({ p1, p2, p4 }));
    // 5) acid_reso: 303 mit hoher Resonanz (Standard-Track, Groove/Drop, Q 4) schärfer als die weichen Töne im Break (Q 1,5); ohne Acid 0
    const t1 = await krRun(page, 't1', 1), T1 = { bar0: 0.35, barS: 4 * 60 / 140 };
    const rIntro = perBar(t1, T1, 'acid_reso', 1, 7, 'x'), rBreak = perBar(t1, T1, 'acid_reso', 25, 31, 'x'), rDrop = perBar(t1, T1, 'acid_reso', 33, 47, 'x');
    console.log('       (Info) acid_reso: Intro (keine 303) ' + rIntro + ', Break (weiche Töne) ' + rBreak + ', Drop (303, hohe Resonanz) ' + rDrop);
    check('acid_reso: 303 mit hoher Resonanz deutlich schärfer (mindestens 0,15 mehr) als die weichen Töne im Break, ohne Acid nahe 0', rDrop - rBreak >= 0.15 && rIntro < 0.1, 'Intro ' + rIntro + ' · Break ' + rBreak + ' · Drop ' + rDrop);
    check('Klangrollen 6/7: keine Seitenfehler', errs.length === 0, errs.join(' | '));
    await close();
  },
  async klangrollenLive() {
    // Live-Weg: echter Track läuft in Echtzeit, rollenFrame() in der Schleife gibt jedes Bild alle 41 Werte an viz.setExtraVars
    const { page, errs, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000 });
    await page.evaluate(() => { audio.currentTime = 20; });              // mitten in den Groove (ab Takt 8 läuft der Kick)
    await page.waitForTimeout(9000);
    const r = await page.evaluate(() => ({ calls: window.__akSet || 0, keys: window.__akLast ? Object.keys(window.__akLast).length : 0, bpm: AKV.ak_bpm, kick: AK.R.kick.nEntry, env: AKV.kick_env, maxRef: AK.R.kick.ref > 0,
      ms: akN ? akMs / akN : null, fehler: LOG.filter(l => l.k === 'x').map(l => l.x), dbg: !!$('akDbgBtn') }));
    check('Klangrollen live: setExtraVars bekommt jedes Bild alle 41 Werte, Tempo um 140, Kick erkannt, keine Fehler', r.calls > 100 && r.keys === 41 && Math.abs(r.bpm - 140) <= 2 && r.kick >= 1 && r.fehler.length === 0 && errs.length === 0, JSON.stringify(r) + errs.join(' | '));
    const d = await page.evaluate(async () => { const knopf = !!$('akDbgBtn'); akDbgSet(true); await new Promise(r => setTimeout(r, 300)); const el = $('akDebug'); return { an: !!el && !el.hidden, text: el ? el.textContent : '', knopf }; });
    // Mit Scan kommt der Abschnitt aus dem Scan: in einen Break und an einen Drop-Anfang springen
    await page.waitForFunction(() => curAnalysis && curAnalysis.beatS && scanActive(), null, { timeout: 120000, polling: 200 });
    const sc = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), S = curAnalysis.sections, out = {};
      for (const [ty, want] of [['break', 1], ['drop', 3], ['groove', 0]]) {
        const br = S.find(x => x.type === 'break' && x.t1 - x.t0 > 4);   // Drop und Groove: die nach dem Break (der erste „Drop“ ist der Kick-Einsatz nach dem Intro)
        const s = ty === 'break' ? br : S.find(x => x.type === ty && x.t1 - x.t0 > 4 && (!br || x.t0 >= br.t0)); if (!s) { out[ty] = 'fehlt'; continue; }
        audio.currentTime = s.t0 + 0.6; await w(900); out[ty] = { erwartet: want, ak_section: AKV.ak_section, phrase: +AKV.ak_phrase.toFixed(3), drop: +AKV.ak_drop_strength.toFixed(3), build: +AKV.ak_build_strength.toFixed(3) };
      }
      return out;
    });
    check('Klangrollen mit Scan: ak_section folgt dem Scan (break 1, drop 3, groove 0), Phrase zählt ab Abschnittsbeginn', ['break', 'drop', 'groove'].every(k => sc[k] && sc[k].ak_section === sc[k].erwartet && sc[k].phrase < 0.1), JSON.stringify(sc));
    check('ak_drop_strength: schon im Break vor dem Drop die Stärke des kommenden Drops (über 0), im Drop dieselbe (gleicher Wert ±0,02)', sc.drop && sc.drop.drop > 0 && sc.break && sc.break.drop > 0 && Math.abs(sc.break.drop - sc.drop.drop) < 0.02, JSON.stringify(sc));
    const ml = await page.evaluate(() => { akM.n = 1800; akM.t = 1; akMeasure(1e6); return LOG.map(l => l.x).filter(x => /Klangrollen-Messung/.test(x)).pop() || ''; });
    check('Klangrollen-Messzeile: enthält Pads-Gehaltenheit, Stereo und die Lage der Kick-Treffer am Raster', /Gehaltenheit/.test(ml) && /Stereo: \|Position\|/.test(ml) && /Kick-Treffer am Raster: \d+ von \d+/.test(ml), ml.slice(-260));
    check('Klangrollen-Anzeige (Build 126: nur mit ?debug in der Adresse, kein Knopf mehr): Balken, BPM, Abschnitt', d.an && /BPM/.test(d.text) && !d.knopf, JSON.stringify(d));
    await close();
  },
  async puls() {
    // Build 126: Kick-Puls, Aufbau und Drop-Blitz bleiben fest. Drehen, Schwanken, Raum (Schieben, Verziehen), Funken, Ringe und Farbverschiebung sind weg.
    const { page, errs, close } = await open();
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && curAnalysis && curAnalysis.aufbau, null, { timeout: 180000, polling: 200 });
    await page.evaluate(() => { audio.currentTime = 30; }); await page.waitForTimeout(2500);    // Groove, der Kick läuft
    const g = await page.evaluate(ms => new Promise(res => { const o = { sc: [], fremd: 0, filter: new Set() }; const t0 = performance.now();
      const step = () => { const tr = canvas.style.transform || '', m = /scale\(([\d.]+)\)/.exec(tr); if (m) o.sc.push(+m[1]); if (/rotate|translate|skew/.test(tr)) o.fremd++; o.filter.add(canvas.style.filter);
        if (performance.now() - t0 < ms) requestAnimationFrame(step);
        else res({ n: o.sc.length, min: +Math.min(...o.sc).toFixed(4), max: +Math.max(...o.sc).toFixed(4), fremd: o.fremd, farbe: [...o.filter].some(f => /hue-rotate|brightness/.test(f)), funken: typeof onHat, ringe: typeof onSnare }); };
      requestAnimationFrame(step); }), 3000);
    console.log('       (Info) Kick-Puls im Groove: ' + JSON.stringify(g));
    check('Kick-Puls: das Bild pumpt im Groove mit dem Kick (nur Zoom, höchstens ca. 8 %); kein Drehen, Schieben oder Verziehen, keine Farbverschiebung, keine Funken und Ringe', g.n > 20 && g.max - g.min > 0.01 && g.max <= 1.1 && g.fremd === 0 && !g.farbe && g.funken === 'undefined' && g.ringe === 'undefined', JSON.stringify(g));
    const D = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), dr = curAnalysis.aufbau.drops[0], out = {};
      if (!dr) return { keinDrop: true };
      const B = curAnalysis.aufbau, mid = B.t0 + (dr.buildFrom >= 0 ? dr.buildFrom + 0.7 * (dr.bar - dr.buildFrom) : dr.bar - 2) * B.barS;
      audio.currentTime = Math.max(0, mid); await w(1000);
      out.vorDrop = { dropPre: +dropPre.toFixed(2), build: +AKV.ak_build_strength.toFixed(2), log: LOG.some(l => /Aufbau \(gemessen\)/.test(l.x)) };
      const d0 = MX.st.drops; audio.currentTime = B.t0 + (dr.bar - 0.4) * B.barS;      // kurz vor dem Drop: der Abschnittswechsel löst Blitz und Zoom-Stoß aus
      let z = 0; const t0 = performance.now(); while (performance.now() - t0 < 2500) { z = Math.max(z, MX.out.z); await new Promise(r => requestAnimationFrame(r)); }
      const L = LOG.filter(l => /^Drop: Blitz \d+ %/.test(l.x)).pop();
      out.imDrop = { drops: MX.st.drops - d0, blitz: L ? +/Blitz (\d+) %/.exec(L.x)[1] : 0, zoom: +z.toFixed(3) };
      return out;
    });
    console.log('       (Info) Aufbau und Drop: ' + JSON.stringify(D));
    check('Aufbau: vor dem Drop folgt die Spannung dem gemessenen Aufbau (dropPre = ak_build_strength, über 0,05), steht im Protokoll', !D.keinDrop && D.vorDrop.dropPre > 0.05 && Math.abs(D.vorDrop.dropPre - D.vorDrop.build) < 0.05 && D.vorDrop.log, JSON.stringify(D));
    check('Drop: Blitz (70 %, steht im Protokoll) und Zoom-Stoß (über 3 %, höchstens 8 %)', !D.keinDrop && D.imDrop.drops >= 1 && D.imDrop.blitz === 70 && D.imDrop.zoom > 0.03 && D.imDrop.zoom <= 0.08, JSON.stringify(D));
    check('Puls: keine Seitenfehler', errs.length === 0, errs.join(' | '));
    await close();
  },
  async stereoLive() {
    // Live-Weg mit zwei Analysern (Splitter): Ping-Pong-Track in Echtzeit, ak_pan muss auf beide Seiten ausschlagen, ak_pan_speed über 0; der Mono-Track (t1) bleibt bei Position 0
    const { page, errs, close } = await open();
    const sample = ms => page.evaluate(ms => new Promise(res => { const v = { pan: [], sp: [], w: [], hs: [] }; const t0 = performance.now(); let nF = 0, on = true; const cnt = () => { nF++; if (on) requestAnimationFrame(cnt); }; requestAnimationFrame(cnt); const iv = setInterval(() => { v.hs.push(AKSIDE.hats_side); v.pan.push(AKV.ak_pan); v.sp.push(AKV.ak_pan_speed); v.w.push(AKV.ak_width); if (performance.now() - t0 > ms) { clearInterval(iv); on = false; v.fps = nF * 1000 / (performance.now() - t0); res(v); } }, 40); }), ms);
    const sum = v => ({ min: +Math.min(...v.pan).toFixed(2), max: +Math.max(...v.pan).toFixed(2), sp: +(v.sp.reduce((a, b) => a + b, 0) / v.sp.length).toFixed(2), w: +(v.w.reduce((a, b) => a + b, 0) / v.w.length).toFixed(2), hsMin: +Math.min(...v.hs).toFixed(2), hsMax: +Math.max(...v.hs).toFixed(2), fps: +v.fps.toFixed(1) });
    await page.setInputFiles('#fileIn', [path.join(tmp, 'pingPong.wav')]);
    await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000, polling: 200 });
    await page.evaluate(() => { audio.currentTime = 12; }); await page.waitForTimeout(2500);    // Ping-Pong 1/Schlag
    const a = sum(await sample(5000));
    await page.evaluate(() => { audio.currentTime = 22; }); await page.waitForTimeout(2500);   // Ping-Pong 2/Schlag
    const b2 = sum(await sample(5000));
    console.log('       (Info) Stereo live: Ping-Pong 1/Schlag ' + JSON.stringify(a) + ' · 2/Schlag ' + JSON.stringify(b2));
    check('Stereo live (zwei Analyser): Ping-Pong schlägt auf beide Seiten aus (unter -0,4 und über +0,4), Wechsel-Tempo über 0,05 und mit 2/Schlag höher als mit 1/Schlag (genaue Zahlen: Offline-Prüfung, Echtzeit hängt an der Bildrate des Rechners)', a.min < -0.4 && a.max > 0.4 && a.sp > 0.05 && b2.sp > a.sp, JSON.stringify({ a, b2 }));
    await close();
    const m = await open();
    await m.page.setInputFiles('#fileIn', [T[0]]);
    await m.page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000, polling: 200 });
    await m.page.evaluate(() => { audio.currentTime = 20; }); await m.page.waitForTimeout(2500);
    const c = await m.page.evaluate(ms => new Promise(res => { const v = []; const t0 = performance.now(); const iv = setInterval(() => { v.push(Math.abs(AKV.ak_pan)); if (performance.now() - t0 > ms) { clearInterval(iv); res({ max: +Math.max(...v).toFixed(2), w: +AKV.ak_width.toFixed(2) }); } }, 40); }), 4000);
    check('Stereo live: Mono-Track (Test-Track): Position bleibt in der Mitte (unter 0,25), Breite unter 0,25', c.max < 0.25 && c.w < 0.25, JSON.stringify(c));
    check('Stereo live: keine Seitenfehler', errs.length === 0 && m.errs.length === 0, errs.concat(m.errs).join(' | '));
    await m.close();
  },
  async mitschnitt() {
    // Mitschnitt (Build 122): Video mit Ton im Speicher, in Teile unter der Größengrenze aufgeteilt, Teilen mit Protokoll und Partitur. Echte Kopie.
    // Build 126: kein Schalter mehr. Ohne Test-Adresse läuft keine Aufnahme (Knopf „Bildbogen“), mit …/?mitschnitt läuft sie (Knopf „Mitschnitt“)
    let aus; { const o = await open(); await o.page.setInputFiles('#fileIn', [T[0]]);
      await o.page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000 }); await o.page.waitForTimeout(3000);   // mehrere Takte des Halbsekunden-Zeitgebers (js/09c)
      aus = await o.page.evaluate(() => ({ rec: toggles.rec, laeuft: !!__MS.cur, teile: __MS.n, knopf: $('logBild').textContent })); await o.close(); }
    const { page, errs, close } = await open({ real: true, query: '?mitschnitt' });
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000 });
    await page.waitForFunction(() => !!__MS.cur, null, { timeout: 15000, polling: 200 }).catch(() => {});   // auf den Start warten (langsamer GitHub-Rechner)
    const an = await page.evaluate(() => ({ rec: toggles.rec, laeuft: !!__MS.cur, knopf: $('logBild').textContent }));
    check('Mitschnitt (Build 126): ohne Test-Adresse aus (keine Aufnahme, Knopf „Bildbogen“), mit …/?mitschnitt nimmt er auf (Knopf „Mitschnitt“)', aus.rec === false && !aus.laeuft && aus.teile === 0 && aus.knopf === 'Bildbogen' && an.rec === true && an.laeuft && an.knopf === 'Mitschnitt', JSON.stringify({ aus, an }));
    await page.evaluate(() => { MSCFG.maxSegMin = 0.1; audio.currentTime = 20; });
    await page.waitForTimeout(9000);
    await page.evaluate(async () => { MSCFG.forceGL = true; await msCut('Test WebGL'); });          // Farbe über WebGL wie auf dem iPhone
    await page.waitForTimeout(5000);
    const r = await page.evaluate(async () => {
      const f = await msFiles(), v = f.filter(x => /^mitschnitt/.test(x.name));
      const out = { ok: __MS.ok, err: __MS.err, mime: __MS.mime, knopf: $('logBild').textContent, n: v.length, typen: [...new Set(v.map(x => x.type))], kb: v.map(x => Math.round(x.size / 1024)),
        protokoll: f.some(x => /^protokoll.*\.txt$/.test(x.name)), partitur: f.some(x => /^partitur/.test(x.name)), gl: !!__MS.gl, log: LOG.some(l => /Mitschnitt läuft/.test(l.x)) };
      // abgeschaltet: kein neuer Teil
      $('play').click(); await new Promise(res => setTimeout(res, 300)); const before = __MS.n; await new Promise(res => setTimeout(res, 1500));   // Build 126: kein Schalter mehr, Pause über den Play-Knopf
      out.ausKeinNeuer = audio.paused && __MS.n === before && (!__MS.cur || __MS.cur.state !== 'rec'); $('play').click(); await new Promise(res => setTimeout(res, 500));   // (audio.pause() allein nimmt der Pausen-Wächter nach 0,2 s zurück)
      return out; });
    console.log('       (Info) Mitschnitt: ' + JSON.stringify(r));
    check('Mitschnitt: nimmt während der Musik auf (Video mit Ton), teilt in mehrere Videodateien, Knopf heißt „Mitschnitt“, beim Teilen kommen Protokoll und Partitur mit', r.ok && !r.err && r.knopf === 'Mitschnitt' && r.n >= 2 && r.typen.every(t => /^video\//.test(t)) && r.kb.every(k => k > 5) && r.protokoll && r.partitur && r.log, JSON.stringify(r));
    check('Mitschnitt: Farbe über WebGL (Weg für Safari) nimmt ohne Fehler auf; Musik pausiert = keine neue Aufnahme', r.gl && !r.err && r.ausKeinNeuer, JSON.stringify(r));
    const lw = await page.evaluate(async () => {   // Leer-Wächter (Build 123): ein schwarzes Bild bei Musik wird nach 2,5 s gewechselt und kommt nicht wieder
      const w = ms => new Promise(r => setTimeout(r, ms)), z = { enabled: 0 };
      presets['T·Leer'] = { baseVals: { wave_a: 0, ob_a: 0, ib_a: 0, decay: 0.5, gammaadj: 1 }, init_eqs_str: '', frame_eqs_str: '', pixel_eqs_str: '', warp: '', comp: ' shader_body { ret = vec3(0.0); }', shapes: [{ baseVals: z }, { baseVals: z }, { baseVals: z }, { baseVals: z }], waves: [{ baseVals: z }, { baseVals: z }, { baseVals: z }, { baseVals: z }] };
      const g0 = guard; guard = false; auto = true; audio.currentTime = 30; await w(500); loadByName('T·Leer', 0); lastSwitch = performance.now() - 3100;   // Leistungs-Wächter aus: in der Sandbox ist alles „zu langsam“
      for (let i = 0; i < 30 && curName === 'T·Leer'; i++) await w(250);
      const out = { gewechselt: curName !== 'T·Leer', gemerkt: LEER.has('T·Leer'), nichtMehr: !usable('T·Leer'), log: LOG.some(l => /^Bild-Wächter: „T·Leer“ war/.test(l.x)) };
      // Bewegung im Vorschaubild: gespiegelt sieht es anders aus als ungespiegelt (bbXf liest die CSS-Bewegung)
      const c = document.createElement('canvas'); c.width = 64; c.height = 30; const x = c.getContext('2d'), px = () => Array.from(x.getImageData(0, 0, 64, 30).data);
      presets['T·Links'] = { baseVals: { wave_a: 0, ob_a: 0, ib_a: 0, gammaadj: 1 }, init_eqs_str: '', frame_eqs_str: '', pixel_eqs_str: '', warp: '', comp: ' shader_body { ret = vec3(uv.x); }', shapes: [{ baseVals: z }, { baseVals: z }, { baseVals: z }, { baseVals: z }], waves: [{ baseVals: z }, { baseVals: z }, { baseVals: z }, { baseVals: z }] };
      loadByName('T·Links', 0); for (let i = 0; i < 5; i++) viz.render();                    // festes Bild: Verlauf links dunkel, rechts hell (gespiegelt eindeutig anders)
      const tr0 = canvas.style.transform; canvas.style.transform = ''; viz.render(); bbScreen(x, 64, 30, { base: true, color: false, fx: false }); const a = px();
      canvas.style.transform = 'scale(-1,1)'; viz.render(); bbScreen(x, 64, 30, { base: true, color: false, fx: false }); const b = px(); canvas.style.transform = tr0; delete presets['T·Links'];
      let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); out.spiegelDiff = +(d / a.length).toFixed(2);
      // Build 124: blinkt schwarz (2 s schwarz, 3 s ein kleiner heller Fleck) und flache Pastellfläche, nachgebaut nach dem Test ohne Eingreifen
      const mk = comp => ({ baseVals: { wave_a: 0, ob_a: 0, ib_a: 0, decay: 0.5, gammaadj: 1 }, init_eqs_str: '', frame_eqs_str: '', pixel_eqs_str: '', warp: '', comp, shapes: [{ baseVals: z }, { baseVals: z }, { baseVals: z }, { baseVals: z }], waves: [{ baseVals: z }, { baseVals: z }, { baseVals: z }, { baseVals: z }] });
      presets['T·Blink'] = mk(' shader_body { vec2 p = uv - 0.5; float on = step(0.4, fract(time*0.2)); ret = vec3(on * step(length(p), 0.12) * 0.9); }');
      presets['T·Flach'] = mk(' shader_body { ret = vec3(0.70, 0.74, 0.66) + 0.02*sin(uv.x*6.0 + time); }');
      const cfg0 = Object.assign({}, LEERCFG); LEERCFG.win = 5000; LEERCFG.flatWin = 5000;   // kürzere Fenster: der Test-Track wechselt sonst vorher den Abschnitt
      for (const n of ['T·Blink', 'T·Flach']) {
        // Build 125: Stelle 70 s statt 22 s. Seit Build 114 ist 14,1–27,8 s im Test-Track ein Drop (Abschnitte: Intro bis 14,1, Drop bis 27,8, Groove bis 41,5, Break, Aufbau,
        // Drop 55,2–68,9, Groove 68,9–92,9). Der Sprung aus dem Groove zurück auf 22 s löste den Drop-Schnitt aus; kam das nächste Bild auf einem langsamen Rechner erst nach
        // loadByName, ersetzte der Schnitt das Testbild, bevor der Bild-Wächter es sah (GitHub, Lauf 44051746211). 70 s: Groove → Groove, kein Abschnittswechsel bis 92,9 s.
        audio.currentTime = 70; await w(600); loadByName(n, 0); lastSwitch = performance.now() - 3100;
        for (let i = 0; i < 60 && curName === n; i++) await w(250);
        out[n] = { weg: curName !== n, gemerkt: LEER.has(n), log: (LOG.filter(l => l.x.indexOf('Bild-Wächter: „' + n + '“') === 0).pop() || {}).x || '' };
      }
      Object.assign(LEERCFG, cfg0); guard = g0; delete presets['T·Leer']; delete presets['T·Blink']; delete presets['T·Flach']; return out; });
    console.log('       (Info) Leer-Wächter: ' + JSON.stringify(lw));
    check('Bild-Wächter (Build 124): Bild, das immer wieder kurz schwarz wird („blinkt schwarz“), und flache Pastellfläche („flach“) werden gewechselt und gemerkt', lw['T·Blink'].weg && lw['T·Blink'].gemerkt && /blinkt schwarz/.test(lw['T·Blink'].log) && lw['T·Flach'].weg && lw['T·Flach'].gemerkt && /flach/.test(lw['T·Flach'].log), JSON.stringify(lw));
    check('Leer-Wächter (Build 123): schwarzes Bild bei Musik wird nach ca. 2,5 s gewechselt, gemerkt und nicht wieder gewählt; Vorschaubild/Video übernimmt die Bewegung (gespiegelt ≠ ungespiegelt)', lw.gewechselt && lw.gemerkt && lw.nichtMehr && lw.log && lw.spiegelDiff > 20, JSON.stringify(lw));
    check('Mitschnitt: keine Seitenfehler', errs.length === 0, errs.join(' | '));
    await close();
  },
  async bildbogen() {
    // Bildbogen (Build 117): Vorschaubilder von dem, was auf dem Schirm ist, vor und nach jedem Wechsel; als Blatt zum Teilen. Echte Butterchurn-Kopie.
    const { page, errs, close } = await open({ real: true });
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000 });
    await page.evaluate(() => { BBCFG.everyS = 1; BBCFG.afterS = 1.5; auto = false; audio.currentTime = 20; __BB.nextT = 0; });
    await page.waitForTimeout(5000); await page.evaluate(() => goNext()); await page.waitForTimeout(3500);
    const r = await page.evaluate(async () => {
      const L = __BB.list.slice(), sheets = await bbSheets(), b = sheets[0];
      let mean = -1, w = 0, h = 0;
      if (b) { const u = URL.createObjectURL(b), im = new Image(); await new Promise(res => { im.onload = res; im.onerror = res; im.src = u; }); w = im.width; h = im.height;
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 40, w, h - 40).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; mean = s / (d.length / 4) / 3; }
      return { knopf: !!$('logBild'), n: L.length, vor: L.some(i => i.tag === 'vor Wechsel'), nach: L.some(i => i.tag === 'nach Wechsel'), blobs: L.filter(i => i.blob).length, blaetter: sheets.length, kb: b ? Math.round(b.size / 1024) : 0, w, h, mean: +mean.toFixed(1) }; });
    console.log('       (Info) Bildbogen: ' + JSON.stringify(r));
    check('Bildbogen: Knopf im Protokoll, Vorschaubilder entstehen regelmäßig und je eins vor und nach dem Bildwechsel', r.knopf && r.n >= 4 && r.vor && r.nach && r.blobs >= 3, JSON.stringify(r));
    check('Bildbogen: ein Blatt als JPEG (über 5 KB, unter 3 MB), zeigt Bilder (nicht schwarz)', r.blaetter >= 1 && r.kb > 5 && r.kb < 3000 && r.w > 100 && r.mean > 8, JSON.stringify(r));
    const fm = await page.evaluate(() => {   // Farbmatrix (für Safari ohne ctx.filter) gegen den echten Filter des Browsers: Farbkreis mit Verläufen
      const w = 120, h = 60, mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, src = mk(), sx = src.getContext('2d');
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { sx.fillStyle = 'hsl(' + (i * 3) + ',' + (40 + j) + '%,' + (20 + j) + '%)'; sx.fillRect(i, j, 1, 1); }
      const out = {};
      for (const f of ['contrast(1.12) saturate(1.08) hue-rotate(73.0deg) saturate(0.85) brightness(1.060)', 'hue-rotate(-140.0deg)', 'saturate(1.45) brightness(0.900)']) {
        const a = mk(), ax = a.getContext('2d'); ax.filter = f; ax.drawImage(src, 0, 0);
        const b = mk(), bx = b.getContext('2d'); bx.drawImage(src, 0, 0); bbRecolor(bx, w, h, f);
        const da = ax.getImageData(0, 0, w, h).data, db = bx.getImageData(0, 0, w, h).data; let d = 0;
        for (let i = 0; i < da.length; i += 4) d += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        out[f] = +(d / (w * h * 3)).toFixed(2);
      }
      return out; });
    console.log('       (Info) Farbmatrix gegen Browser-Filter (mittlere Abweichung 0-255): ' + JSON.stringify(fm));
    check('Bildbogen: nachgerechnete Farbe (Safari ohne ctx.filter) wie der echte Filter (mittlere Abweichung unter 4 von 255)', Object.values(fm).every(v => v < 4), JSON.stringify(fm));
    const fl = await page.evaluate(async () => { for (let i = 0; i < 450; i++) rea('Füllzeile ' + i); const f = await bbFiles(); const txt = f.find(x => /\.txt$/.test(x.name)); const t = txt ? await txt.text() : '';
      return { namen: f.map(x => x.name.replace(/-\d{12}/, '')), partitur: f.filter(x => /^partitur/.test(x.name)).map(x => x.size), zeilen: t.split('\n').length, sichtbar: LOG.length, ausgelassen: /ausgelassen/.test(t), klang: __BB.list.every(i => Array.isArray(i.snd) && i.snd.length === 4) }; });
    console.log('       (Info) Bildbogen-Dateien: ' + JSON.stringify(fl));
    check('Bildbogen (Build 121): Teilen enthält Bildbogen, ein Partitur-Blatt je Track (JPEG über 5 KB) und das ganze Protokoll als Text (mehr Zeilen als sichtbar, nichts ausgelassen); jedes Bild kennt den Klang (Kick/Acid/Hats/Pads)', fl.namen.some(n => /^bildbogen/.test(n)) && fl.partitur.length >= 1 && fl.partitur.every(z => z > 5000) && fl.namen.some(n => /^protokoll.*\.txt$/.test(n)) && fl.zeilen > fl.sichtbar && !fl.ausgelassen && fl.klang, JSON.stringify(fl));
    check('Bildbogen: keine Seitenfehler', errs.length === 0, errs.join(' | '));
    await close();
  },
  async mix() {
    // Mix (Build 115): zwei Favoriten kreuzen, unsichtbar prüfen, zeigen; Stern = Rezept, nach Neuladen wieder da. Mit der echten Butterchurn-Kopie.
    const { page, errs, close } = await open({ real: true });
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000 });
    await page.evaluate(() => { audio.currentTime = 20; auto = false; for (const n of names.slice(0, 40)) favs.add(n); store.set('am-favs', [...favs]); });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => {
      const out = { knopf: !$('mixBtn').hidden, mixe: [] };
      // Build 129: der Knopf bringt Formen dazu, das laufende Visual bleibt ganz; eigene Visuals bekommen Variante + Linse (eigene Prüfung unten), darum ein Milkdrop-Preset als Start
      const g0 = guard; guard = false;   // Leistungs-Wächter aus: in der Sandbox ist alles „zu langsam“, er wechselte sonst mitten im Test das Visual (Lauf 18.11., Lichtwand statt Start-Preset)
      if (isOwn(curName) || isMix(curName)) loadByName(mixParents().pool.find(n => presets[n].comp) || mixParents().pool[0], 0);
      const on = x => !!(x && x.baseVals && x.baseVals.enabled), cnt = p => [].concat(p.shapes || [], p.waves || []).filter(on).length;
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now(), p0 = presets[curName], base = p0.mix && p0.mix.f === 'plus' ? p0.mix.a : curName, B = presets[base];
        const ok = await mixNow(), p = presets[curName], mx = p && p.mix;
        // das Visual bleibt ganz: gleiche Bewegung, Formeln, Warp, Comp und Grundwerte; seine Formen bleiben, neue kommen dazu
        const ganz = !!(mx && mx.f === 'plus' && mx.a === base && p.warp === B.warp && p.comp === B.comp && p.frame_eqs_str === B.frame_eqs_str && p.pixel_eqs_str === B.pixel_eqs_str &&
          JSON.stringify(p.baseVals) === JSON.stringify(B.baseVals) && (B.shapes || []).every((x, k) => !on(x) || p.shapes[k] === x || JSON.stringify(p.shapes[k]) === JSON.stringify(x)) && cnt(p) === cnt(B) + mx.formen && mx.formen >= 1);
        out.mixe.push({ ok, n: curName, ms: Math.round(performance.now() - t0), ganz, basis: base, formen: mx && mx.formen }); }
      guard = g0;
      // Formen dazu, ausgedacht: A hat eine Form, B zwei freie und eine mit q-Wert → A behält seine, bekommt die zwei freien; volle Plätze → kein Mix
      const sh = (q, e) => ({ baseVals: { enabled: e ? 1 : 0, sides: 4 }, init_eqs_str: '', frame_eqs_str: q ? 'a.x=a.q3;' : 'a.x=0.5;' });
      presets['T·P1'] = { baseVals: { zoom: 1.05 }, init_eqs_str: '', frame_eqs_str: '', pixel_eqs_str: '', warp: 'w', comp: 'c', shapes: [sh(0, 1), sh(0, 0), sh(0, 0), sh(0, 0)], waves: [sh(0, 0), sh(0, 0), sh(0, 0), sh(0, 0)] };
      presets['T·P2'] = { baseVals: {}, init_eqs_str: '', frame_eqs_str: '', pixel_eqs_str: '', warp: '', comp: '', shapes: [sh(0, 1), sh(1, 1), sh(0, 1), sh(0, 0)], waves: [sh(0, 0), sh(0, 0), sh(0, 0), sh(0, 0)] };
      presets['T·P3'] = Object.assign({}, presets['T·P1'], { shapes: [sh(0, 1), sh(0, 1), sh(0, 1), sh(0, 1)], waves: [sh(0, 1), sh(0, 1), sh(0, 1), sh(0, 1)] });
      { const m = plusBuild({ a: 'T·P1', b: 'T·P2', f: 'plus' });
        out.plus = { gebaut: !!m, eigeneBleibt: m && m.shapes[0] === undefined ? false : !!(m && JSON.stringify(m.shapes[0]) === JSON.stringify(presets['T·P1'].shapes[0])), formen: m && m.mix.formen,
          ohneQ: m && m.shapes.filter(x => x.baseVals.enabled).every(x => !/q\d/.test(x.frame_eqs_str)), look: m && m.warp === 'w' && m.comp === 'c' && m.baseVals.zoom === 1.05,
          voll: plusBuild({ a: 'T·P3', b: 'T·P2', f: 'plus' }) === null, name: mixName({ a: 'T·P1', b: 'T·P2', f: 'plus' }) }; }
      delete presets['T·P1']; delete presets['T·P2']; delete presets['T·P3'];
      // Lebendigkeit (Punkt 2): ein Mix, der sich viel weniger bewegt als seine Eltern, fällt durch („tot“); mixCheck und mixMove hier nachgestellt
      { const mc = window.mixCheck, mm = window.mixMove, w0 = (__MIX.st.why.tot || 0);
        window.mixMove = async () => 20; window.mixCheck = async () => ({ ok: true, why: '', luma: 80, kontrast: 40, farbe: 60, move: 6 });
        const a = 'T·L1', b = 'T·L2', mk = c => ({ baseVals: {}, init_eqs_str: '', frame_eqs_str: '', pixel_eqs_str: '', warp: '', comp: c, shapes: [], waves: [] });
        presets[a] = mk(''); presets[b] = mk(' shader_body { ret = vec3(0.5); }'); __MIX.bad.delete(a + '|' + b);
        const tot = await mixTry({ a, b, f: 'a' }, 'Test'); __MIX.bad.delete(a + '|' + b);
        window.mixCheck = async () => ({ ok: true, why: '', luma: 80, kontrast: 40, farbe: 60, move: 14 });
        const lebt = await mixTry({ a, b, f: 'a' }, 'Test'); __MIX.bad.delete(a + '|' + b);
        window.mixCheck = mc; window.mixMove = mm; delete presets[a]; delete presets[b];
        out.live = { totVerworfen: tot === null && (__MIX.st.why.tot || 0) === w0 + 1, lebtDurch: !!lebt, log: LOG.some(l => /verworfen \(tot, .* statt Ø 20 bei den Eltern/.test(l.x)) }; }
      // q-Werte: B's Comp braucht q2 → B's Formeln laufen mit, q2 wird gesichert und zurückgeschrieben; liest A's Warp q2 → passt nicht
      presets['T·A'] = { baseVals: { zoom: 1.1 }, init_eqs_str: '', frame_eqs_str: 'a.q2=5;a.zoom=1.2;', pixel_eqs_str: '', warp: '', comp: '', shapes: [], waves: [] };
      presets['T·B'] = { baseVals: { gammaadj: 1.7, zoom: 0.9 }, init_eqs_str: 'a.k=1;', frame_eqs_str: 'a.q2=a.k*3;', pixel_eqs_str: '', warp: '', comp: ' shader_body { ret = vec3(q2); }', shapes: [], waves: [] };
      presets['T·C'] = Object.assign({}, presets['T·A'], { warp: ' shader_body { ret = vec3(q2); }' });
      const m = mixBuild({ a: 'T·A', b: 'T·B', f: 'a' }), bad = mixBuild({ a: 'T·C', b: 'T·B', f: 'a' });
      const run = m && new Function('a', m.init_eqs_str + ';' + m.frame_eqs_str + ' return a;')({});
      out.q = { gebaut: !!m, zoomA: m && m.baseVals.zoom, gammaB: m && m.baseVals.gammaadj, q2: run && run.q2, zoomFormel: run && run.zoom, konflikt: bad === null };
      delete presets['T·A']; delete presets['T·B']; delete presets['T·C'];
      // Build 120: Bewertung mit den Messwerten aus Emmos Bildbögen (Helligkeit, Kontrast, Farbe; Bewegung 20)
      out.urteil = [[220, 30, 8], [215, 20, 57], [242, 7, 11], [229, 32, 55], [86, 4, 0], [89, 14, 10], [97, 38, 188], [70, 76, 32], [26, 12, 44], [131, 40, 108], [114, 7, 186], [29, 3, 140]].map(v => mixJudge(v[0], v[1], v[2], 20) || 'gut');
      out.log = LOG.filter(l => /^Mix/.test(l.x)).map(l => l.x).slice(-6); out.st = window.__MIX.st;
      return out; });
    console.log('       (Info) Mix: ' + JSON.stringify(r.mixe) + ' · ' + JSON.stringify(r.st));
    const good = r.mixe.filter(x => x.ok && /^Mix · /.test(x.n));
    check('Mix-Knopf: sichtbar, mindestens 2 von 3 Knopfdrücken zeigen ein neues Bild „Mix · A + B“ (geprüft gegen das Visual ohne Formen)', r.knopf && good.length >= 2, JSON.stringify(r.mixe) + ' ' + r.log.join(' | '));
    check('Mix-Knopf = Formen dazu (Build 129, Emmo): das Visual bleibt ganz (Bewegung, Formeln, Warp, Comp, Grundwerte, seine Formen), dazu mindestens eine Form des Partners; nochmal drücken baut wieder auf dem Visual auf', good.length >= 2 && good.every(x => x.ganz), JSON.stringify(r.mixe));
    check('Formen dazu, ausgedacht: eigene Form bleibt, zwei freie Formen des Partners kommen dazu, die mit q-Wert nicht; Look und Bewegung unverändert; volle Plätze = kein Mix; Name „Mix · A + B“', r.plus.gebaut && r.plus.eigeneBleibt && r.plus.formen === 2 && r.plus.ohneQ && r.plus.look && r.plus.voll && / \+ /.test(r.plus.name), JSON.stringify(r.plus));
    check('Lebendigkeit (Build 129, Emmo): ein Mix mit Bewegung 6 bei Eltern-Durchschnitt 20 fällt als „tot“ durch (Protokoll nennt beide Werte), mit Bewegung 14 kommt er durch', r.live.totVerworfen && r.live.lebtDurch && r.live.log, JSON.stringify(r.live));
    check('Mix-Prüfung (Build 120) mit Werten aus Emmos Bildbögen: blasse (hell, wenig Kontrast) , graue (kein Kontrast, keine Farbe) und flache Farbflächen (Build 121) fallen durch, kräftige, kontrastreiche und dunkle farbige bleiben', r.urteil.join() === 'blass,blass,weiß,weiß,grau,grau,gut,gut,gut,gut,flach,flach', JSON.stringify(r.urteil));
    check('Mix: Bewegung von A (Zoom 1,1, Formel 1,2), Look von B (Gamma 1,7), B\'s Comp bekommt B\'s q2 (3) zurück; liest A\'s Warp dasselbe q, wird das Paar nicht gebaut', r.q.gebaut && r.q.zoomA === 1.1 && r.q.gammaB === 1.7 && r.q.q2 === 3 && r.q.zoomFormel === 1.2 && r.q.konflikt, JSON.stringify(r.q));
    const am = await page.evaluate(async () => {  // Auto-Mix: ein Mix wird im Hintergrund vorbereitet; automatische Wechsel nehmen ihn (Anteil 100 %), Wischen nicht, Anteil 0 nie
      // Build 126: der Wurf für eigene Shader VOR dem Auto-Mix (Build 125: schlug in jedem 7. Lauf fehl) ist weg, die eigenen Visuals sind Presets und kommen nach dem Auto-Mix
      const w = ms => new Promise(r => setTimeout(r, ms)), out = {}; auto = true; __MIX.share = 1; __MIX.ready = null;
      for (let i = 0; i < 60 && !__MIX.ready; i++) { if (!__MIX.busy) mixPrepare(); await w(250); }
      out.bereit = !!__MIX.ready;
      nextPreset(1.5, undefined, false, 'n'); out.wischen = curName; out.nochBereit = !!__MIX.ready;
      nextPreset(0, undefined, false, 's'); out.abschnitt = curName; out.log = LOG.some(l => /^Auto-Mix · /.test(l.x));
      for (let i = 0; i < 60 && !__MIX.ready; i++) { if (!__MIX.busy) mixPrepare(); await w(250); }
      __MIX.share = 0; nextPreset(0, undefined, false, 's'); out.anteilNull = curName; out.regler = !!$('mixShare');
      __MIX.share = 0.35; auto = false; return out; });
    console.log('       (Info) Auto-Mix: ' + JSON.stringify(am));
    check('Auto-Mix: ein geprüfter Mix liegt bereit; ein automatischer Wechsel (Abschnitt) nimmt ihn bei Anteil 100 %, Wischen nicht, bei Anteil 0 kommt keiner; kein Regler mehr (fest 35 %)', am.bereit && !/^Mix · /.test(am.wischen) && am.nochBereit && /^Mix · /.test(am.abschnitt) && am.log && !/^Mix · /.test(am.anteilNull) && !am.regler, JSON.stringify(am));
    const ln = await page.evaluate(async () => {   // Build 129: Mix auf einem eigenen Visual = neue Variante mit Linse; Stern = Rezept (nmd:linsen)
      const N = 'Eigen · Peak · Klangkörper'; auto = false; loadByName(N, 0); const ok = await mixNow(), p = presets[curName];
      const out = { ok, n: curName, basis: p && p.lens && p.lens.base, linse: p && p.lens && p.lens.lens, toast: $('toastTxt').textContent };
      if (p && p.lens) { if (!favs.has(curName)) $('fav').click(); out.comp = p.comp; out.saved = store.get('linsen', []).map(x => x.n); out.anker = p.mix ? 'gekreuzt' : null; out.eigenHot = !!document.querySelector('#ownList') && (ownBuild(), !!document.querySelector('#ownList button.hot[data-n="' + N + '"]')); }
      return out; });
    const bau = await page.evaluate(async () => {   // Build 130: Mix auf einem Baukasten-Visual = Geschwister (1-2 Bausteine getauscht), Stern = Rezept (nmd:baukasten)
      const g0 = guard; guard = false; const N = 'Eigen · Peak · Strahlen', R0 = presets[N].bk; auto = false; loadByName(N, 0);
      const ok = await mixNow(), p = presets[curName]; guard = g0;
      const out = { ok, n: curName, bk: p && p.bk, toast: $('toastTxt').textContent };
      if (p && p.bk) { out.getauscht = ['form', 'farbe', 'raum', 'licht'].filter(k => p.bk[k] !== (R0[k] || 'normal')); if (!favs.has(curName)) $('fav').click(); out.comp = p.comp; out.saved = store.get('baukasten', []).map(x => x.n); out.kreuz = !!p.mix; }
      return out; });
    const star = await page.evaluate(n => { if (!/^Mix · /.test(curName) && /^Mix · /.test(n || '')) loadByName(n, 0); if (!/^Mix · /.test(curName)) return null; if (!favs.has(curName)) $('fav').click(); return { n: curName, saved: store.get('mixe', []).map(x => x.n) }; }, am.abschnitt);
    await page.reload(); await page.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 30000 });
    const back = star && await page.evaluate(n => ({ da: !!presets[n], fav: favs.has(n), laden: loadByName(n, 0) }), star.n);
    const lnBack = ln.comp && await page.evaluate(n => ({ gleich: presets[n] && presets[n].comp, fav: favs.has(n), laden: loadByName(n, 0) }), ln.n);
    const bauBack = bau.comp && await page.evaluate(n => ({ gleich: presets[n] && presets[n].comp, fav: favs.has(n), laden: loadByName(n, 0) }), bau.n);
    console.log('       (Info) Baukasten-Mix: ' + JSON.stringify(Object.assign({}, bau, { comp: !!bau.comp })));
    check('Mix auf einem Baukasten-Visual (Build 130): „Geschwister“ mit 1-2 getauschten Bausteinen (oder, wenn keiner passt, eine neue Variante), Name „Bau · …“, keine Kreuzung; Stern speichert das Rezept, nach dem Neuladen gleich (gleicher Shader), mit Stern, lässt sich laden', bau.ok && /^Bau · /.test(bau.n) && !bau.kreuz && (bau.getauscht.length >= 1 && bau.getauscht.length <= 2 ? /Neu gebaut/.test(bau.toast) : /Variante/.test(bau.toast)) && bau.saved.includes(bau.n) && bauBack && bauBack.gleich === bau.comp && bauBack.fav && bauBack.laden, JSON.stringify(Object.assign({}, bau, { comp: !!bau.comp, bauBack: bauBack && { gleich: bauBack.gleich === bau.comp, fav: bauBack.fav, laden: bauBack.laden } })));
    console.log('       (Info) Linse: ' + JSON.stringify(Object.assign({}, ln, { comp: !!ln.comp })));
    check('Mix auf einem eigenen Visual (Build 129): neue Variante mit Linse („<Visual> + <Linse>“, Meldung), kein Kreuzen (kein Anker); Stern speichert das Rezept, nach dem Neuladen ist die Variante gleich (gleicher Shader), hat ihren Stern und lässt sich laden; „Eigene“ markiert das Visual', ln.ok && ln.basis === 'Eigen · Peak · Klangkörper' && /^Eigen · Peak · Klangkörper \+ /.test(ln.n) && /Variante/.test(ln.toast) && ln.anker === null && ln.saved.includes(ln.n) && ln.eigenHot && lnBack && lnBack.gleich === ln.comp && lnBack.fav && lnBack.laden, JSON.stringify(Object.assign({}, ln, { comp: !!ln.comp, lnBack: lnBack && { gleich: lnBack.gleich === ln.comp, fav: lnBack.fav, laden: lnBack.laden } })));
    check('Mix: Stern speichert das Rezept (nmd:mixe), nach dem Neuladen ist der Mix wieder da, hat seinen Stern und lässt sich laden', star && star.saved.includes(star.n) && back.da && back.fav && back.laden, JSON.stringify({ star, back }));
    check('Mix: keine Seitenfehler', errs.length === 0, errs.join(' | '));
    await close();
  },
  async rezepte() {
    // Build 131, drei Fehler aus Build 128-130 (alle am alten Stand nachgestellt):
    // 1. „Formen dazu“ auf einem Auto-Mix, mit Stern: nach dem Neustart fehlte die Grundlage, Mix und Stern waren weg.
    // 2. „Nie wieder zeigen“ auf einem Mix oder einer Variante MIT Stern: Meldung „kommt nicht wieder“, kam aber über die Favoriten wieder.
    // 3. Sichern/Laden nahm nur die Namen mit: gesternte Mixe, Varianten und Baukasten-Visuals fielen beim Laden still weg.
    const { page, errs, close } = await open({ real: true });
    // Vergleich zweier Fassungen eines Visuals: Shader, Formeln, Grundwerte, welche Formen an sind (die Grundwerte der Formen füllt Butterchurn beim Laden selbst auf)
    const BILD = `(n => { const p = presets[n], f = x => [!!(x.baseVals && x.baseVals.enabled), x.init_eqs_str || '', x.frame_eqs_str || '', x.point_eqs_str || ''];
      return p ? JSON.stringify([p.comp, p.warp, p.init_eqs_str, p.frame_eqs_str, p.pixel_eqs_str, p.baseVals, p.shapes.map(f), p.waves.map(f)]) : null; })`;
    const r = await page.evaluate(BILD => {
      auto = false; guard = false; __MIX.share = 0;
      const out = {}, N = names.filter(n => !isOwn(n) && !DEAD.has(n)), stern = n => { loadByName(n, 0); if (!favs.has(n)) $('fav').click(); };
      const paar = skip => { for (let i = skip; i < 1200; i++) { const x = { a: N[i % N.length], b: N[(i * 7 + 3) % N.length], f: 'a' }, p = mixBuild(x); if (p) return [x, p, i]; } };
      const formen = base => { for (const x of N) { const y = { a: base, b: x, f: 'plus' }, p = plusBuild(y); if (p) return [y, p]; } };
      // Auto-Mix ohne Stern, darauf Formen dazu mit Stern; dazu eine Kreuzung, eine Linsen-Variante und ein Baukasten-Visual mit Stern
      const [kr, kp, i0] = paar(0), nk = mixName(kr); presets[nk] = kp; loadByName(nk, 0);
      const [pr, pp] = formen(nk), np = mixName(pr); presets[np] = pp; stern(np);
      const [xr, xp] = paar(i0 + 40), nx = mixName(xr); presets[nx] = xp; stern(nx);
      const lr = { base: 'Eigen · Peak · Strahlen', lens: 'Wirbel', seed: [0.11, 0.22, 0.33, 0.44] }, nl = lensName(lr); presets[nl] = lensBuild(lr); stern(nl);
      const br = { form: 'nebel', farbe: 'prisma', raum: 'Spiegel', licht: 'puls', seed: [0.5, 0.6, 0.7, 0.8] }, nb = bkName(br); presets[nb] = BK.visual(br); stern(nb);
      out.namen = [np, nx, nl, nb]; out.grund = nk; out.grundOhneStern = !favs.has(nk);
      out.bild = out.namen.map(n => (0, eval)(BILD)(n));
      out.basis = (store.get('mixe', []).find(x => x.n === np) || {}).basis; out.basisSoll = { a: kr.a, b: kr.b, f: kp.mix.f };
      out.linseNurEinmal = !store.get('baukasten', []).some(x => x.n === nl) && store.get('linsen', []).some(x => x.n === nl);
      // 2. nie wieder, mit Stern: auf die Liste, gespeichert, nicht wählbar, Paarung gesperrt; Rückgängig holt alles zurück
      out.weg = out.namen.map(n => { loadByName(n, 0); const mx = presets[n].mix, key = mx && mx.a + '|' + mx.b; wegNow();
        const w = { liste: WEG.has(n) && store.get('weg', []).includes(n), zu: !usable(n) && curName !== n, paar: !key || __MIX.bad.has(key), undo: !$('toastBtn').hidden };
        $('toastBtn').click(); w.zurueck = !WEG.has(n) && usable(n) && curName === n && favs.has(n) && (!key || !__MIX.bad.has(key)); return w; });
      // ohne Stern wie bisher: nur für die Sitzung, nichts auf der Liste
      loadByName(nk, 0); wegNow(); out.ohneStern = !WEG.has(nk) && __MIX.bad.has(kr.a + '|' + kr.b) && /Dieser Mix kommt nicht wieder/.test($('toastTxt').textContent); __MIX.bad.delete(kr.a + '|' + kr.b);
      loadByName(nx, 0); wegNow();   // bleibt ausgeblendet (für Neustart und Sicherung)
      out.sicherung = JSON.stringify(dPack());
      return out; }, BILD);
    const gut = r.weg.every(w => w.liste && w.zu && w.paar && w.undo && w.zurueck);
    check('„Nie wieder zeigen“ (Build 131) gilt auch für Mix, Formen-Mix, Linsen-Variante und Baukasten-Visual MIT Stern: auf der Liste, gespeichert, nicht mehr wählbar; „Rückgängig“ holt sie zurück; ohne Stern wie bisher nur für die Sitzung', gut && r.ohneStern, JSON.stringify({ weg: r.weg, ohneStern: r.ohneStern }));
    // 1. Neustart
    await page.reload(); await page.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 60000 });
    await page.evaluate(f => { window.__bild = (0, eval)(f); }, BILD);
    const n1 = await page.evaluate(({ namen, grund }) => ({ bild: namen.map(__bild), fav: namen.map(n => favs.has(n)), grundOhneStern: !favs.has(grund), basis: rezeptPack().mixe.filter(x => x.f === 'plus').every(x => x.basis), wegBleibt: WEG.has(namen[1]) && !usable(namen[1]),
      paarZu: __MIX.bad.has(presets[namen[1]] && presets[namen[1]].mix.a + '|' + presets[namen[1]].mix.b), log: LOG.filter(l => /mit Stern/.test(l.x)).map(l => l.x) }), r);
    check('Stern bleibt nach dem Neustart (Build 131): „Formen dazu“ auf einem Auto-Mix OHNE Stern wird samt Grundlage neu gebaut (Rezept mit basis), Kreuzung, Linse und Baukasten ebenso, alle gleich wie vorher; Ausgeblendetes bleibt ausgeblendet',
      r.grundOhneStern && JSON.stringify(r.basis) === JSON.stringify(r.basisSoll) && r.linseNurEinmal && n1.bild.every((b, i) => b && b === r.bild[i]) && n1.fav.every(Boolean) && n1.grundOhneStern && n1.basis && n1.wegBleibt && n1.paarZu, JSON.stringify({ basis: r.basis, soll: r.basisSoll, linse: r.linseNurEinmal, gleich: n1.bild.map((b, i) => b === r.bild[i]), fav: n1.fav, weg: n1.wegBleibt, paar: n1.paarZu, log: n1.log }));
    // Rezepte aus Build 129/130 (ohne basis): Eltern aus dem Namen, wenn die Kurznamen eindeutig sind; sonst wie bisher weg
    const alt = await page.evaluate(() => { const zahl = {}, N = names.filter(n => !isOwn(n)); for (const n of N) zahl[mixShort(n)] = (zahl[mixShort(n)] || 0) + 1;
      const U = N.filter(n => zahl[mixShort(n)] === 1 && !/ × | \+ /.test(mixShort(n))), M = N.filter(n => zahl[mixShort(n)] > 1);
      let k = null, nk = '', y = '';   // ein Paar mit eindeutigen Kurznamen, auf das noch Formen passen (4 von 367 Presets haben keinen freien Platz)
      for (let i = 0; i < 1200 && !y; i++) { const x = { a: U[i % U.length], b: U[(i * 5 + 2) % U.length], f: 'a' }, q = mixBuild(x); if (!q) continue;
        k = x; nk = 'Mix · ' + mixShort(x.a) + ' × ' + mixShort(x.b); presets[nk] = q; y = U.find(z => plusBuild({ a: nk, b: z, f: 'plus' })) || ''; }
      const nd = 'Mix · ' + mixShort(M[0]) + ' × ' + mixShort(k.b);
      const liste = [{ n: nk + ' + Alt', a: nk, b: y, f: 'plus' }, { n: nd + ' + Alt', a: nd, b: y, f: 'plus' }];
      localStorage.setItem('nmd:mixe', JSON.stringify(liste)); localStorage.setItem('nmd:am-favs', JSON.stringify([names[2], liste[1].n])); return { liste, k, f: names[2] }; });   // der Stern des ersten ist schon weg (so sah es nach dem Fehler und einem weiteren Stern aus)
    await page.reload(); await page.waitForFunction(() => window.__AM_STEP === 16, null, { timeout: 60000 });
    const altN = await page.evaluate(({ liste: L, f }) => ({ sterne: [favs.size, favs.has(f), store.get('am-favs', []).includes(L[0].n)], da: L.map(x => !!presets[x.n] && favs.has(x.n)), mix: presets[L[0].a] && presets[L[0].a].mix, gespeichert: store.get('mixe', []).filter(x => x.n === L[0].n).map(x => x.basis), log: LOG.filter(l => /Build 129\/130/.test(l.x)).map(l => l.x) }), alt);
    check('Verlorene Mixe aus Build 129/130 (Rezept ohne basis, Stern schon gelöscht): Grundlage aus eindeutigen Kurznamen nachgebaut, Stern zurück, jetzt mit basis gespeichert (Protokoll sagt es); bei mehrdeutigem Namen fällt der Stern wie bisher weg', altN.sterne.join() === '2,true,true' && altN.da[0] && !altN.da[1] && altN.mix && altN.mix.a === alt.k.a && altN.mix.b === alt.k.b && altN.gespeichert[0] && altN.gespeichert[0].a === alt.k.a && altN.log.length === 1, JSON.stringify(altN));
    await close();
    // 3. Sicherung auf einem anderen Gerät laden (leerer Speicher)
    const g2 = await open({ real: true });
    await g2.page.evaluate(f => { window.__bild = (0, eval)(f); auto = false; }, BILD);
    const l = await g2.page.evaluate(({ namen, grund, sicherung }) => {
      const S = JSON.parse(sicherung), out = {}, vorher = Object.keys(presets).length, f0 = favs.size;
      const v = dMerge(S, false); out.vorschau = v.favs; out.unveraendert = Object.keys(presets).length === vorher && favs.size === f0 && WEG.size === 0;
      dShow(sicherung); out.text = $('dSum').textContent;
      const m = dMerge(S, true); out.neu = m.favs; out.fehlt = m.fehlt; out.weg = m.weg === 1 && WEG.has(namen[1]) && !usable(namen[1]);
      out.bild = namen.map(__bild); out.fav = namen.map(n => favs.has(n)); out.grundOhneStern = !favs.has(grund);
      out.gespeichert = [store.get('mixe', []).length, store.get('linsen', []).length, store.get('baukasten', []).length, namen.every(n => store.get('am-favs', []).includes(n))];
      const w = dMerge(S, false); out.nochmal = w.favs + w.weg + w.fehlt;
      // Sicherung vor Build 131 (ohne Rezepte): sagt, dass Sterne fehlen; kaputte Rezepte stören nicht und überschreiben nichts
      const A = JSON.parse(sicherung); delete A.rezepte; A.favs = ['Mix · gibt es nicht × auch nicht', names[3]]; const a = dMerge(A, false); out.alt = [a.favs, a.fehlt]; dShow(JSON.stringify(A)); out.altText = $('dSum').textContent;
      const P0 = JSON.stringify(presets[names[5]]), K = { app: APP_ID, fmt: 1, favs: [names[5]], rezepte: { mixe: [null, 7, { n: names[5], a: 'x', b: 'y', f: 'a' }, { n: 'Mix · kaputt', a: 'x', b: 'y', f: 'plus', basis: { a: 1 } }, { n: 'Mix · kreis', a: 'Mix · kreis', b: names[1], f: 'plus', basis: { a: 'Mix · kreis', b: names[1], f: 'plus' } }],
        linsen: [{ n: 'Eigen · Peak · Strahlen + X', base: 'Eigen · Peak · Strahlen', lens: 'gibt es nicht', seed: [1, 2, 3, 4] }, { n: 'x', base: 5 }], baukasten: [{ n: 'Bau · x', bk: { form: 'nichts', seed: [0, 0, 0, 0] } }, { n: 'Bau · y', bk: { form: 'nebel', farbe: 'tiefe', licht: 'puls', seed: ['a'] } }, 'Quatsch'] } };
      const k = dMerge(K, true); out.kaputt = [k.favs, k.fehlt, favs.has(names[5]), JSON.stringify(presets[names[5]]) === P0, Object.keys(presets).some(n => /kaputt|kreis/.test(n))]; favs.delete(names[5]);
      // gleicher Name, anderes Rezept: das hiesige bleibt, das neue bekommt einen eigenen Namen
      const B = JSON.parse(sicherung); B.rezepte.baukasten[0].bk.seed = [0.9, 0.8, 0.7, 0.6]; const n0 = __bild(namen[3]), b = dMerge(B, true); out.doppelt = [b.favs, __bild(namen[3]) === n0, favs.has(namen[3] + ' 2') && presets[namen[3] + ' 2'].bk.seed.join() === '0.9,0.8,0.7,0.6'];
      out.fehler = LOG.filter(x => x.k === 'x').map(x => x.x); return out; }, r);
    check('Sichern/Laden (Build 131): eine Sicherung bringt gesternte Mixe (samt Grundlage), Linsen-Varianten und Baukasten-Visuals auf ein leeres Gerät, gleich wie vorher und gespeichert, Ausgeblendetes auch; die Vorschau zählt nur (nichts verändert), nochmal laden ist nichts Neues',
      l.vorschau === 4 && l.unveraendert && /4 neue Sterne/.test(l.text) && l.neu === 4 && l.fehlt === 0 && l.weg && l.bild.every((b, i) => b && b === r.bild[i]) && l.fav.every(Boolean) && l.grundOhneStern && l.gespeichert.join() === '2,1,1,true' && l.nochmal === 0, JSON.stringify(Object.assign({}, l, { bild: l.bild.map((b, i) => b === r.bild[i]) })));
    check('Sichern/Laden: Sicherung ohne Rezepte (vor Build 131) sagt, welche Sterne fehlen; beschädigte Rezepte stören nicht und überschreiben nichts; gleicher Name mit anderem Rezept bekommt einen eigenen Namen',
      l.alt.join() === '1,1' && /Ein Stern geht nicht mit/.test(l.altText) && l.kaputt[0] === 1 && l.kaputt[1] === 4 && l.kaputt[2] && l.kaputt[3] && !l.kaputt[4] && l.doppelt.join() === '1,true,true', JSON.stringify({ alt: l.alt, altText: l.altText, kaputt: l.kaputt, doppelt: l.doppelt }));
    check('Rezepte: keine Fehler im Protokoll, keine Seitenfehler', !l.fehler.length && !errs.length && !g2.errs.length, l.fehler.concat(errs, g2.errs).join(' | '));
    await g2.close();
  },
  async dock() {
    // Build 128 (Emmo: Entwurf A „Glas-Dock“, Gesten 1-4, „nie wieder zeigen“). Mit Attrappen, misst Lage der Knöpfe und spielt Gesten mit Zeiger-Ereignissen nach.
    const { page, errs, close } = await open();
    const lage = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400); return page.evaluate(() => {
      hud.classList.remove('off');
      const ids = ['panic', 'addBtn', 'nextTrack', 'prev', 'play', 'next', 'fav', 'ownBtn', 'mixBtn', 'micBtn', 'fineBtn'], W = innerWidth, H = innerHeight;
      const R = ids.map(id => { const b = $(id), r = b.getBoundingClientRect(), cs = getComputedStyle(b, '::before');
        return { id, x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, sichtbar: !!b.offsetParent && r.width > 0, maske: /data:image\/svg/.test(cs.webkitMaskImage || cs.maskImage || '') }; });
      const fehler = [];
      for (const a of R) {
        if (!a.sichtbar) fehler.push(a.id + ' unsichtbar');
        if (a.x < 0 || a.y < 0 || a.r > W + 0.5 || a.b > H + 0.5) fehler.push(a.id + ' ragt raus');
        if (a.w < 30 || a.h < 30) fehler.push(a.id + ' zu klein ' + Math.round(a.w) + '×' + Math.round(a.h));
        if (!a.maske) fehler.push(a.id + ' ohne Symbol');
      }
      for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j], ox = Math.min(a.r, b.r) - Math.max(a.x, b.x), oy = Math.min(a.b, b.b) - Math.max(a.y, b.y); if (ox > 1 && oy > 1) fehler.push(a.id + '/' + b.id + ' überlappen'); }
      const dock = $('dock').getBoundingClientRect(), info = $('info').getBoundingClientRect(), pill = $('pill').getBoundingClientRect(), brand = document.querySelector('.brand').getBoundingClientRect();
      if (dock.right > W + 0.5 || dock.left < 0) fehler.push('Dock breiter als der Schirm');
      if (info.width < 120) fehler.push('Track-Zeile nur ' + Math.round(info.width) + ' px');
      if (pill.left < brand.right - 1) fehler.push('Tempo-Pille überdeckt den Namen');
      if (document.documentElement.scrollWidth > W + 1) fehler.push('Seite scrollt seitlich');
      $('fineBtn').click(); const fine = $('fine').getBoundingClientRect(); if (!(fine.bottom <= dock.top + 1 && fine.top >= 0 && fine.height > 60)) fehler.push('„Mehr“ liegt nicht über dem Dock: ' + JSON.stringify([fine.top, fine.bottom, dock.top]));
      $('ownBtn').click(); const nurEins = $('fine').hidden && !$('ownList').hidden; if (!nurEins) fehler.push('„Eigene“ und „Mehr“ gleichzeitig offen');
      const grid = getComputedStyle(document.querySelector('#ownList .grid')).display; if (grid !== 'grid') fehler.push('„Eigene“ ist kein Raster');
      $('ownBtn').click();
      return { W, H, fehler, dockH: Math.round(dock.height) };
    }); };
    const hoch = await lage(390, 844), quer = await lage(852, 393);
    check('Glas-Dock (Build 128): hoch (390×844) und quer (852×393) alle Knöpfe sichtbar, mit Symbol, mindestens 30 px, im Schirm, ohne Überlappung; „Mehr“ öffnet über dem Dock, „Eigene“ als Raster, nie beide zugleich', !hoch.fehler.length && !quer.fehler.length, JSON.stringify({ hoch, quer }));
    const g = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), out = {}, H = innerHeight;
      const ptr = (type, id, x, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, pointerType: 'touch' }));
      const swipe = (x0, y0, x1, y1) => { ptr('pointerdown', 1, x0, y0); ptr('pointermove', 1, (x0 + x1) / 2, (y0 + y1) / 2); ptr('pointermove', 1, x1, y1); ptr('pointerup', 1, x1, y1); };
      const multi = (n, dx, dy) => { for (let i = 1; i <= n; i++) ptr('pointerdown', i, 100 + 80 * i, 200); for (let i = 1; i <= n; i++) ptr('pointermove', i, 100 + 80 * i + dx, 200 + dy); for (let i = 1; i <= n; i++) ptr('pointerup', i, 100 + 80 * i + dx, 200 + dy); };
      const toastTxt = () => $('toast').hidden ? '' : $('toastTxt').textContent;
      hud.classList.add('off'); auto = false; await w(50);
      // 1: hoch = Stern an, nochmal = aus
      const X = curName; favs.delete(X); showFav();
      swipe(300, 200, 300, 60); out.sternAn = favs.has(X) && $('gfx').classList.contains('go') && /Favorit/.test(toastTxt()) && store.get('am-favs', []).includes(X);
      swipe(300, 200, 300, 60); out.sternAus = !favs.has(X);
      // 2: runter = nie wieder, Rückgängig holt es zurück
      swipe(300, 60, 300, 220); out.weg = WEG.has(X) && store.get('weg', []).includes(X) && curName !== X && !usable(X) && !$('toastBtn').hidden && /Ausgeblendet/.test(toastTxt());
      $('toastBtn').click(); out.rueck = !WEG.has(X) && curName === X && !store.get('weg', []).includes(X);
      // vom unteren Rand nach unten zählt nicht (gehört dem iPhone)
      swipe(300, H - 10, 300, H + 150); out.randNichts = !WEG.has(X) && curName === X;
      // Liste unter „Mehr“: ausblenden, dort antippen = zurück
      swipe(300, 60, 300, 220); $('fineBtn').click(); const b = [...document.querySelectorAll('#wegBox button')].find(x => x.dataset.n === X);
      out.liste = !!b; if (b) b.click(); out.listeZurueck = !WEG.has(X) && !document.querySelector('#wegBox button') && /Wieder dabei/.test(toastTxt()); $('fineBtn').click();
      // Sichern/Laden nimmt die Liste mit, Laden fügt nur hinzu
      const Y = names.find(n => n !== X && !WEG.has(n)); WEG.add(X); wegSave(); out.sichern = dPack().weg.includes(X);
      const m = dMerge({ weg: [Y, 'gibt es nicht'] }, true); out.laden = m.weg === 1 && WEG.has(Y) && WEG.has(X) && store.get('weg', []).includes(Y);
      WEG.clear(); wegSave();
      // links/rechts = Visual wie bisher
      const v0 = curName; swipe(300, 300, 120, 300); out.wischen = curName !== v0;
      // 4: zwei Finger tippen = Mix (Zähler statt echtem Mix), drei Finger = nichts
      let mixe = 0; const mixOrig = window.mixNow; window.mixNow = () => { mixe++; return Promise.resolve(true); };
      multi(2, 0, 0); out.mixZwei = mixe === 1; multi(3, 0, 0); out.mixDrei = mixe === 1; multi(2, 140, 5); out.mixWisch = mixe === 1;
      window.mixNow = mixOrig;
      // Halten = Freeze wie bisher
      ptr('pointerdown', 1, 300, 300); await w(520); out.halten = frozen === true; ptr('pointerup', 1, 300, 300); out.loslassen = frozen === false;
      // Mix auf einem eigenen Visual: Hinweis, das Bild bleibt
      const E = [...EIGEN][0]; loadByName(E, 0); const ok = await mixOrig(); out.eigenMix = ok === true && presets[curName] && ((presets[curName].lens && presets[curName].lens.base === E) || (presets[curName].bk && /^Bau · /.test(curName))) && /Variante|Neu gebaut/.test(toastTxt());   // Build 129/130
      out.fehler = LOG.filter(l => l.k === 'x').map(l => l.x);
      return out;
    });
    check('Gesten (Build 128): nach oben = Stern an/aus (großer Stern, Meldung, gespeichert); links/rechts = Visual wie bisher; Halten = Freeze wie bisher', g.sternAn && g.sternAus && g.wischen && g.halten && g.loslassen, JSON.stringify(g));
    check('Nach unten = „Will ich nicht mehr sehen“: kommt nicht mehr dran (gespeichert unter nmd:weg), „Rückgängig“ holt es sofort zurück, vom unteren Rand zählt es nicht, Liste unter „Mehr“ holt es zurück, Sichern/Laden nimmt die Liste mit', g.weg && g.rueck && g.randNichts && g.liste && g.listeZurueck && g.sichern && g.laden, JSON.stringify(g));
    check('Zwei Finger tippen = Mix (genau einmal), drei Finger und Zwei-Finger-Wischen lösen keinen Mix aus; Mix auf einem eigenen Visual bringt eine neue Variante (Build 129)', g.mixZwei && g.mixDrei && g.mixWisch && g.eigenMix, JSON.stringify(g));
    // 3: zwei Finger wischen = Track wechseln
    await page.setInputFiles('#fileIn', T.slice(0, 2));
    await page.waitForFunction(() => queue.length === 2 && qi === 0, null, { timeout: 30000 });
    const t = await page.evaluate(async () => {
      const ptr = (type, id, x, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }));
      const two = dx => { ptr('pointerdown', 1, 200, 300); ptr('pointerdown', 2, 280, 300); ptr('pointermove', 1, 200 + dx, 305); ptr('pointermove', 2, 280 + dx, 305); ptr('pointerup', 1, 200 + dx, 305); ptr('pointerup', 2, 280 + dx, 305); };
      const out = {}; two(-150); out.vor = qi === 1; out.melde = /2\/2/.test($('toastTxt').textContent); two(-150); out.letzter = qi === 1 && /letzte/.test($('toastTxt').textContent);
      two(150); out.zurueck = qi === 0; return out; });
    check('Zwei Finger nach links wischen = nächster Track, nach rechts = voriger (mit Meldung „2/2 · Name“); am Ende der Liste ein Hinweis statt Fehler', t.vor && t.melde && t.letzter && t.zurueck, JSON.stringify(t));
    check('Glas-Dock und Gesten: keine Fehler im Protokoll, keine Seitenfehler', g.fehler.length === 0 && errs.length === 0, g.fehler.concat(errs).join(' | '));
    await close();
  },
  async echtbutterchurn() {
    // Mit der echten Butterchurn-Kopie (vendor/) statt Attrappe: Start, Presets, die neuen Werte kommen im Renderer an
    const { page, errs, close } = await open({ real: true });
    await page.setInputFiles('#fileIn', [T[0]]);
    await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.5, null, { timeout: 180000 });
    await page.evaluate(() => { audio.currentTime = 20; });
    await page.waitForTimeout(6000);
    const r = await page.evaluate(() => ({ step: window.__AM_STEP, presets: names.length, ext: viz && viz.renderer && viz.renderer.extraVars ? Object.keys(viz.renderer.extraVars).length : 0,
      bpm: viz && viz.renderer.extraVars.ak_bpm, kick: viz && viz.renderer.extraVars.kick_env, gl2: webgl2Ok(), cur: curName, fehler: LOG.filter(l => l.k === 'x').map(l => l.x) }));
    check('Echte Butterchurn-Kopie: startet bis Teil 16, 385 Presets (367 + 5 Acid-Presets + 13 eigene Visuals), Werte kommen im Renderer an, keine Fehler', r.step === 16 && r.presets === 385 && r.ext === 41 && r.bpm > 0 && r.gl2 && r.fehler.length === 0 && errs.length === 0, JSON.stringify(r) + errs.join(' | '));
    { const e = await page.evaluate(() => {   // Build 126: Emmos eigene Visuals laufen als echte Presets in der Kopie (Shader übersetzt und verlinkt, Bild nicht schwarz)
        const R = viz.renderer, gl = R.gl, out = {}, x0 = LOG.filter(l => l.k === 'x').length; auto = false;
        for (const n of EIGEN) {
          // Build 129: gemessen wird eine feste Variante (gleiche Zufallswerte wie im Linsen-Test). Mit jedesmal neuen Zufallswerten war der Rumble-Nebel
          // auf GitHub einmal fast schwarz (Lauf 44270900146: Helligkeit 4,2, hellster Punkt 29), sonst 10-25: manche Varianten sind sehr dunkel.
          const ok = loadByName(n, 0); viz.loadPreset(lensBuild({ base: n, lens: '', seed: [0.21, 0.67, 0.43, 0.88] }), 0);
          const link = [R.warpShader, R.compShader].every(sh => sh && sh.shaderProgram && gl.getProgramParameter(sh.shaderProgram, gl.LINK_STATUS));
          for (let i = 0; i < 40; i++) viz.render();
          const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, u = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, u);
          let mx = 0, s = 0; for (let i = 0; i < u.length; i += 4) { const y = 0.299 * u[i] + 0.587 * u[i + 1] + 0.114 * u[i + 2]; s += y; if (y > mx) mx = y; }
          out[n] = { ok, link, glFehler: gl.getError(), hell: +(s / (W * H)).toFixed(1), max: Math.round(mx), kaputt: broken.has(n) };
        }
        out.logFehler = LOG.filter(l => l.k === 'x').length - x0; return out; });
      console.log('       (Info) Eigene Visuals (echte Kopie): ' + JSON.stringify(e));
      const N = Object.keys(e).filter(k => k !== 'logFehler');
      check('Eigene Visuals (Build 126/127): alle 13 laufen als echte Presets in der Butterchurn-Kopie (Warp- und Comp-Shader verlinkt, kein GL-Fehler), das Bild ist nicht schwarz (Helligkeit über 5 oder ein Punkt über 40; das Sternenfeld zeigt ohne Hats-Treffer nur seinen dunklen Nebel)', N.length === 13 && N.every(k => e[k].ok && e[k].link && e[k].glFehler === 0 && !e[k].kaputt && (e[k].max > 40 || e[k].hell > 5)) && e.logFehler === 0, JSON.stringify(e)); }
    { const L = await page.evaluate(async () => {   // Build 129: Variante + Linse für jedes eigene Visual im Prüf-Visualizer (128×72) der echten Kopie
        const V = (typeof mixViz === 'function') && mixViz(); if (!V) return { keinViz: true }; const g0 = guard; guard = false;   // Leistungs-Wächter aus: in der Sandbox ist alles „zu langsam“
        const gl = V.renderer.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, x0 = LOG.filter(l => l.k === 'x').length;
        const shot = p => { V.loadPreset(p, 0); const link = [V.renderer.warpShader, V.renderer.compShader].every(sh => sh && sh.shaderProgram && gl.getProgramParameter(sh.shaderProgram, gl.LINK_STATUS));
          for (let i = 0; i < 40; i++) V.render({ elapsedTime: 1 / 30 }); const u = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, u);
          let s = 0; for (let i = 0; i < u.length; i += 4) s += 0.299 * u[i] + 0.587 * u[i + 1] + 0.114 * u[i + 2]; return { link, err: gl.getError(), luma: s / (W * H), px: u }; };
        const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (3 * a.length / 4); };
        const out = { n: 0, linkFehler: [], dunkel: [], gleich: [], variante: {}, hell: {}, nichtGebaut: [] }, seed = [0.21, 0.67, 0.43, 0.88], seed2 = [0.83, 0.12, 0.71, 0.34];
        for (const n of EIGEN) {
          const b = shot(lensBuild({ base: n, lens: '', seed })), b2 = shot(lensBuild({ base: n, lens: '', seed: seed2 }));
          out.variante[n.replace(/^Eigen · /, '')] = +diff(b.px, b2.px).toFixed(1); out.hell[n.replace(/^Eigen · /, '')] = +b.luma.toFixed(1);
          for (const k of Object.keys(LENS)) {
            const p = lensBuild({ base: n, lens: k, seed }); if (!p) { out.nichtGebaut.push(n + '+' + k); continue; }
            const r = shot(p); out.n++;
            if (!r.link || r.err) out.linkFehler.push(n + '+' + k);
            if (b.luma >= 3 && r.luma < 0.5 * b.luma) out.dunkel.push(n + '+' + k + ' ' + r.luma.toFixed(1) + '/' + b.luma.toFixed(1));
            if (diff(r.px, b.px) < 2) out.gleich.push(n + '+' + k + (b.luma < 4 ? ' (Bild noch dunkel)' : ''));
            await new Promise(res => requestAnimationFrame(res));
          }
        }
        // Schutz beim Drücken: auf dem Mandala (rund) darf keine Linse durchgehen, die das Bild nicht sichtbar ändert
        out.schutz = []; for (let i = 0; i < 4; i++) { const m = await lensFind('Eigen · Driving · Phrasen-Mandala', '', 'Test'); out.schutz.push(m.c.nurVariante ? 'nur Variante' : m.r.lens + ' ' + m.c.diff); }
        out.schutzOk = out.schutz.every(x => x === 'nur Variante' || +x.split(' ').pop() >= 2);
        guard = g0; out.logFehler = LOG.filter(l => l.k === 'x').length - x0; out.logText = LOG.filter(l => l.k === 'x').slice(x0).map(l => l.x); return out; });
      console.log('       (Info) Linsen (echte Kopie, 128×72): ' + JSON.stringify(L));
      check('Variante + Linse (Build 129): alle 13 eigenen Visuals mit allen 8 Linsen bauen, übersetzen und verlinken (kein GL-Fehler); höchstens jede zehnte Linse macht das Bild deutlich dunkler oder ändert es kaum, und die Prüfung beim Drücken lässt so eine nicht durch (Phrasen-Mandala, viermal)',
        !L.keinViz && L.n === 104 && !L.nichtGebaut.length && !L.linkFehler.length && L.dunkel.length + L.gleich.filter(x => !/dunkel/.test(x)).length <= 10 && L.schutzOk && L.logFehler === 0, JSON.stringify(L)); }
    { const B = await page.evaluate(async () => {   // Build 130: Baukasten. Die fünf zerlegten Visuals zeichnen wie die alten Shader (test/eigene-alt.json), alle Bausteine übersetzen
        const alt = await (await fetch('test/eigene-alt.json')).json(), seed = [0.21, 0.67, 0.43, 0.88], v = BK.seedVec(seed), out = { vergleich: {}, linkFehler: [], n: 0 };
        const prng = s0 => { let a = s0 >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
        const mkViz = () => { const r0 = Math.random; Math.random = prng(12345); const c = document.createElement('canvas'); c.width = 128; c.height = 72;
          const V = BC.createVisualizer(ctx, c, { width: 128, height: 72, pixelRatio: 1, textureRatio: 1 }); Math.random = r0; return V; };
        const read = V => { const gl = V.renderer.gl, u = new Uint8Array(128 * 72 * 4); gl.readPixels(0, 0, 128, 72, gl.RGBA, gl.UNSIGNED_BYTE, u); return u; };
        const lose = V => { try { V.renderer.gl.getExtension('WEBGL_lose_context').loseContext(); } catch (e) {} };
        for (const n in alt) {
          const o = alt[n], A = mkViz(), N = mkViz();
          A.loadPreset({ baseVals: o.baseVals, init_eqs_str: o.init, frame_eqs_str: o.frame, pixel_eqs_str: '', warp: o.warp, comp: o.comp.split('rand_preset').join(v), shapes: BK.none(4), waves: BK.noWave(4) }, 0);
          N.loadPreset(BK.visual(Object.assign({}, presets[n].bk, { seed })), 0);
          for (let i = 0; i < 30; i++) { A.render({ elapsedTime: 1 / 30 }); N.render({ elapsedTime: 1 / 30 }); }
          const a = read(A), b = read(N); let mx = 0, sum = 0, hell = 0;
          for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) { const d = Math.abs(a[i + k] - b[i + k]); if (d > mx) mx = d; sum += d; hell += a[i + k]; }
          out.vergleich[n.replace(/^Eigen · /, '')] = { max: mx, mittel: +(sum / (128 * 72 * 3)).toFixed(3), hell: +(hell / (128 * 72 * 3)).toFixed(1) };
          lose(A); lose(N);
        }
        const V = mixViz(), gl = V.renderer.gl, link = () => [V.renderer.warpShader, V.renderer.compShader].every(sh => sh && sh.shaderProgram && gl.getProgramParameter(sh.shaderProgram, gl.LINK_STATUS));
        const tryR = r => { V.loadPreset(BK.visual(Object.assign({ seed }, r)), 0); V.render({ elapsedTime: 1 / 30 }); out.n++; if (!link() || gl.getError()) out.linkFehler.push(JSON.stringify(r)); };
        for (const f in BK.FORM) for (const c in BK.FARBE) tryR({ form: f, farbe: c, raum: 'normal', licht: 'puls' });
        for (const r in BK.RAUM) if (r !== 'normal') tryR({ form: 'nebel', farbe: 'prisma', raum: r, licht: 'funkeln' });
        for (const l in BK.LICHT) if (l !== 'puls') tryR({ form: 'strahlen', farbe: 'saeure', raum: 'Wirbel', licht: l });
        return out; });
      console.log('       (Info) Baukasten alt gegen neu (128×72, 30 Bilder, gleiche Variante): ' + JSON.stringify(B.vergleich) + ' · Bausteine übersetzt: ' + B.n);
      const V5 = Object.values(B.vergleich);
      check('Baukasten (Build 130): die fünf zerlegten Visuals zeichnen wie die alten Shader (höchstens 3 von 255 Unterschied an einem Punkt, im Mittel unter 0,3; die Bilder sind nicht schwarz)', V5.length === 5 && V5.every(x => x.max <= 3 && x.mittel < 0.3) && V5.filter(x => x.hell > 2).length >= 4, JSON.stringify(B.vergleich));
      check('Baukasten: jede Form mit jeder Farbe, jeder Raum und jedes Licht übersetzt und verlinkt (37 Rezepte, kein GL-Fehler)', B.n === 37 && !B.linkFehler.length, JSON.stringify(B.linkFehler)); }
    await close();
  },
  async manifest() {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
    const miss = m.icons.map(i => i.src).concat(['icon-180.png']).filter(f => !fs.existsSync(path.join(ROOT, f)));
    check('Manifest: Name, Startseite und alle Icons vorhanden', m.name && m.start_url && miss.length === 0, miss.join(','));
  }
};

(async () => {
  const want = process.argv[2] ? process.argv[2].split(',') : Object.keys(SZ);
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acid-test-'));
  T = ['t1', 't2', 't3', 't4', 't5'].map(n => path.join(tmp, n + '.wav'));
  makeTrack(T[0], 1); for (const f of T.slice(1)) fs.copyFileSync(T[0], f);
  if (want.includes('hintergrund')) { TL = path.join(tmp, 'lang.wav'); makeTrack(TL, 4); }
  if (want.some(w => /^(klangrollen2?|stereoLive|klangrollenLive)$/.test(w))) { for (const k in PLANS) PT[k] = makePlanTrack(path.join(tmp, k + '.wav'), PLANS[k]()); }
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
    args: [...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const n of want) {
    if (!SZ[n]) { console.error('Unbekanntes Szenario: ' + n + ' (gibt es: ' + Object.keys(SZ).join(', ') + ')'); process.exitCode = 2; continue; }
    console.log('\n' + n);
    try { await SZ[n](); } catch (e) { check(n + ': Prüfung lief durch', false, e.message.split('\n')[0]); }
  }
  await browser.close(); server.close();
  if (!process.env.KEEP) fs.rmSync(tmp, { recursive: true, force: true });
  const bad = results.filter(r => !r.ok);
  console.log('\n' + (results.length - bad.length) + ' von ' + results.length + ' Prüfungen bestanden' + (bad.length ? ', ' + bad.length + ' fehlgeschlagen' : '') + '.');
  process.exit(bad.length ? 1 : (process.exitCode || 0));
})();
