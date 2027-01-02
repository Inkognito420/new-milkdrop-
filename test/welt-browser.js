// Browser-Prüfung der Testseite „Neue Welt“ (welt/): startet die echte Seite mit WebGPU (Software-Grafik), lädt einen künstlichen Track und prüft
// Start, Hören (Takt, Kicks, Drops), Abspielen, Springen, Protokoll und das Bild selbst (nicht schwarz, nicht weiß, jede Form malt, der Kick ist zu sehen).
// Aufruf: node test/welt-browser.js      Umgebung wie test/browser.js (PLAYWRIGHT_MODULE, CHROMIUM_PATH)
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { makeTrack } = require('./gen-track');
let pw; try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.PLAYWRIGHT_MODULE); } catch (e2) { console.error('Playwright fehlt'); process.exit(2); } }
const ROOT = path.join(__dirname, '..'), PRE = '/new-milkdrop-/', PORT = 8890 + Math.floor(Math.random() * 100), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(ROOT, u.slice(PRE.length)); if (!u.startsWith(PRE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let fehl = 0; const check = (n, ok, d = '') => { if (!ok) fehl++; console.log((ok ? '  ok   ' : '  FEHL ') + n + (ok ? '' : '  → ' + d)); };
(async () => {
  await new Promise(r => server.listen(PORT, r)); const wav = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'welt-')), 'probe.wav'); makeTrack(wav, 1);   // 140 BPM: Intro 8, Groove 16, Break 8 (4 Aufbau), Drop 16, Outro 8 Takte; erster Schlag bei 0,35 s
  const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-vulkan-surface', '--disable-gpu-watchdog', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  // Ohne WebGPU muss die Seite freundlich absagen
  { const q = await b.newPage(); await q.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined })); await q.goto(`http://127.0.0.1:${PORT}${PRE}welt/`); await q.waitForFunction(() => document.body.dataset.z === 'halt', null, { timeout: 15000 }).catch(() => {}); check('ohne WebGPU: verständliche Absage', /iOS 26/.test(await q.textContent('#haltText')) && await q.isVisible('#tHalt')); await q.close(); }
  await p.goto(`http://127.0.0.1:${PORT}${PRE}welt/`); await p.waitForFunction(() => ['start', 'halt'].includes(document.body.dataset.z), null, { timeout: 60000 }).catch(() => {});
  if (await p.evaluate(async () => !navigator.gpu || !(await navigator.gpu.requestAdapter()))) { console.log('  ÜBERSPRUNGEN: dieser Chromium hat keine WebGPU-Software-Grafik'); await b.close(); server.close(); process.exit(fehl ? 1 : 0); }
  check('Startseite steht', await p.evaluate(() => document.body.dataset.z) === 'start', await p.evaluate(() => LOG.join(' | ')));
  await p.evaluate(() => { WELT.Q.stufen[0] = [0.3, 4]; WELT.Q.stufe = 0; window.dispatchEvent(new Event('resize')); }); await p.waitForTimeout(400);
  await p.setInputFiles('#datei', wav); await p.waitForFunction(() => ['bereit', 'start'].includes(document.body.dataset.z), null, { timeout: 120000 }).catch(() => {});
  check('Track gehört, Los-Knopf da', await p.isVisible('#los'), await p.evaluate(() => LOG.slice(-4).join(' | '))); await p.click('#los');
  await p.waitForFunction(() => document.getElementById('ton').currentTime > 1.5, null, { timeout: 20000 }).catch(() => {});
  const D = await p.evaluate(() => { const D = WELT.buch().D; return { bpm: D.bpm, b0: D.beat0, bs: D.beatS, teile: D.teile.map(s => [s.typ, s.t0]), drops: D.aufbau.drops.map(d => d.t), kicks: Array.from(D.kicks).filter((_, i) => i % 2 === 0), K: WELT.buch().K.length, z: document.body.dataset.z, t: document.getElementById('ton').currentTime }; });
  check('spielt', D.z === 'laeuft' && D.t > 1, JSON.stringify([D.z, D.t])); const bt = 60 / 140, rest = ((D.b0 - 0.35) / bt) % 1;
  check('Tempo 140 und Raster auf 12 ms genau', Math.abs(D.bpm - 140) < 0.05 && Math.min(Math.abs(rest), 1 - Math.abs(rest)) * bt < 0.012, D.bpm + ' / ' + D.b0);
  const soll = new Set(); for (const [a, n] of [[8, 16], [32, 16], [48, 6]]) for (let k = a * 4; k < (a + n) * 4; k++) soll.add(k); const ist = new Set(D.kicks.map(t => Math.round((t - 0.35) / bt)));
  check('alle 152 Kicks gefunden, höchstens 2 zu viel', [...soll].every(k => ist.has(k)) && [...ist].filter(k => !soll.has(k)).length <= 2, 'gefunden ' + ist.size);
  check('Drop genau auf der Eins von Takt 33', D.drops.some(t => Math.abs(t - (0.35 + 128 * bt)) < 0.02) && D.teile.some(s => s[0] === 'drop' && Math.abs(s[1] - (0.35 + 128 * bt)) < 0.02), JSON.stringify(D.teile));
  await p.evaluate(() => document.body.classList.remove('da')); await p.mouse.click(195, 300); await p.waitForTimeout(400);   // Leiste mit einem Tipp frisch holen, sonst blendet sie sich manchmal genau jetzt aus
   const box = await p.locator('#streifen').boundingBox(); await p.mouse.click(box.x + box.width * 0.6, box.y + 17); await p.waitForTimeout(500);
  const t2 = await p.evaluate(() => document.getElementById('ton').currentTime); check('Springen im Streifen', Math.abs(t2 - 0.6 * 97.35) < 3, t2); await p.click('#mehr'); check('Protokoll zeigt Kapitel', /Kapitel \d+\//.test(await p.textContent('#log')));
  // Jede Show anders: der Würfel, und derselbe Track noch einmal geladen
  const show = () => p.evaluate(() => { const B = WELT.buch(); return { t: B.text.slice(B.text.indexOf('|')), f: B.K[0].form, z: JSON.parse(localStorage.getItem('nmd:welt-zuletzt') || '[]').map(x => x.f) }; }), s1 = await show(); await p.click('#wuerfel'); const s2 = await show();
  check('Würfel: andere Show, anderer Anfang', s1.t !== s2.t && s1.f !== s2.f && s2.z[0] === s2.f && s2.z[1] === s1.f, JSON.stringify([s1.f, s2.f, s2.z]));
  // 15 schnelle Würfe an einer Stelle: nie eine der letzten fünf Formen, nie dieselbe Farbe wie eben
  const wurf = await p.evaluate(() => { const A = [], h = []; let fehler = 0, zeit = 0; for (let i = 0; i < 15; i++) { const k = WELT.kapitelBei(WELT.buch(), document.querySelector('audio').currentTime); A.unshift(k.form); const t0 = performance.now(); WELT.neueShow(); zeit = Math.max(zeit, performance.now() - t0); const m = WELT.kapitelBei(WELT.buch(), document.querySelector('audio').currentTime); if (A.slice(0, 5).includes(m.form) || m.farbe.name === k.farbe.name) fehler++; h.push(m.form + '/' + m.farbe.name); } return { fehler, zeit: Math.round(zeit), h }; });
  check('15 Würfe: immer eine andere Form und Farbe an dieser Stelle', wurf.fehler === 0, JSON.stringify(wurf));
  const u = await p.evaluate(() => [[37, 8, false, 2], [37, 8, true, 2], [30, 6, false, 2], [40, 25, false, 2], [40, 25, true, 2], [60, 7, false, 2], [60, 11, false, 2], [60, 10, false, 2], [60, 10, false, 1], [60, 11, false, 1]].map(a => WELT.urteil(...a)));
  check('Schärfe: nur ein überlasteter Grafikchip senkt sie, nicht das Hören eines Tracks', JSON.stringify(u) === '[0,0,0,-1,0,1,0,0,1,0]', JSON.stringify(u));
  const nm = await p.evaluate(() => ['KI\u00e2\u00a7\u00b8KI - 5 Mins Of Acid.flac', 'T\u00fcrkis \u2013 \u00c4\u00d6.mp3', 'Stra\u00dfe.wav'].map(WELT.schoen)); check('Zerschossene Dateinamen', nm[0] === 'KI/KI - 5 Mins Of Acid' && nm[1] === 'T\u00fcrkis \u2013 \u00c4\u00d6' && nm[2] === 'Stra\u00dfe', JSON.stringify(nm));
  const s0 = await show(); await p.evaluate(() => WELT.spiele(0, true)); await p.waitForFunction(() => document.body.dataset.z === 'laeuft', null, { timeout: 60000 }).catch(() => {}); const s3 = await show();
  check('derselbe Track noch einmal: wieder anders', s3.t !== s0.t && s3.f !== s0.f && await p.evaluate(() => LOG.some(z => /Track bekannt/.test(z))), JSON.stringify([s0.f, s3.f]));
  await p.click('#spiel'); await p.waitForTimeout(200); check('Pause', await p.evaluate(() => document.getElementById('ton').paused));
  // Das Bild selbst: zweiter Motor, der in eine Datei statt auf den Schirm malt (die Schleife der Seite steht so lange still)
  const r = await p.evaluate(async () => {
    WELT.G().tot = true; const c = document.createElement('canvas'); c.width = 96; c.height = 208; const B = WELT.buch(), N = 4000, G = await MOTOR.start(c, { foto: true, max: N }), fehler = []; G.onFehler = m => fehler.push(m); G.groesse(96, 208); G.track(B.D);
    const knips = R => new Promise(res => { G.fotoWill = async (b, bpr) => { await b.mapAsync(GPUMapMode.READ); const a = new Uint8Array(b.getMappedRange()), o = new Float32Array(96 * 208); for (let y = 0; y < 208; y++) for (let x = 0; x < 96; x++) { const q = y * bpr + x * 4; o[y * 96 + x] = (a[q] + a[q + 1] + a[q + 2]) / 3; } b.unmap(); b.destroy(); res(o); }; G.bild(R, N, true); });
    const m = a => { let s = 0; for (const v of a) s += v; return s / a.length; }, diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; }, aus = {};
    const lauf = async (K, t, warm, fotos, kickArt = 0) => { const alt = B.K, ad = B.drops; let z = 7; const r = () => (z = (z * 16807) % 2147483647) / 2147483647; B.K = [Object.assign({}, alt[0], { t0: 0, t1: 999, typ: 'groove', spur: 'flamme', ink: REGIE.SPUR.flamme.ink, zug: [0, 0], g0: 0, tempo: 0, neig: 0.7, roll: 0, ab: [1, 1], band: K.form === 'tunnel' ? [1, 1] : [0, 1], vor: 0, nach: 1, jeBar: 999, v: [REGIE.WERTE[K.form](r)], ord: { art: 'allein', k: [0, 1, 1, 0], r: 1, hell: 1 }, farbe: { f: REGIE.farbe(150, 45, 170, 1) } }, K)]; B.drops = []; B.S.pinsel = 'fein'; B.S.kick = kickArt; G.frisch(); const o = []; for (let i = 0; i <= warm + fotos; i++) { const R = REGIE.bild(B, t + (i - warm) / 60, 1 / 60, t + i / 60, 96 / 208, N); if (i >= warm) o.push(await knips(R)); else { G.bild(R, N, false, i > warm - 14); await G.dev.queue.onSubmittedWorkDone(); } } B.K = alt; B.drops = ad; return o; };
    const kick = 0.35 + 140 * 60 / 140;                  // mitten im Drop
    for (const form of Object.keys(REGIE.FORM)) { const [a] = await lauf({ form }, kick - 0.1, 45, 0); aus[form] = +m(a).toFixed(1); }
    // alle drei Kick-Arten (Beule, Dreher, Stauchung), dazu jede Anordnung einmal
    const d = []; for (const art of [0, 1, 2]) { const o = await lauf({ form: 'auge' }, kick - 0.1, 50, 12, art); d.push(o.slice(1).map((x, i) => +diff(x, o[i]).toFixed(2))); }
    for (const [art, ...k] of [['kranz', 1, 5, 0.42, 0.1], ['schachtel', 2, 3, 0.55, 0.1], ['stern', 3, 3, 1, 0.1], ['spiegel', 4, 4, 1, 0], ['turm', 5, 3, 0.74, 0]]) { const [a] = await lauf({ form: 'knoten', ord: { art, k, r: 1, hell: 1 } }, kick - 0.1, 30, 0); aus[art] = +m(a).toFixed(1); }
    const tot = G.tot; G.stopp(); return { aus, d, fehler, tot };
  }).catch(e => ({ aus: {}, d: [], fehler: [String(e)], tot: true }));
  check('Grafikchip-Programme ohne Fehler', !r.tot && !r.fehler.length, r.fehler.slice(0, 2).join(' | ')); const w = Object.entries(r.aus);
  check('alle 16 Formen und 5 Anordnungen malen (Helligkeit 4 bis 170 von 255)', w.length === 21 && w.every(([, v]) => v > 4 && v < 170), JSON.stringify(r.aus));
  check('Kick ist sofort zu sehen, alle drei Arten (Bewegung mindestens 1,6-fach)', r.d.length === 3 && r.d.every(d => Math.max(...d.slice(5, 9)) > 1.6 * Math.max(...d.slice(0, 5))), JSON.stringify(r.d));
  const log = await p.evaluate(() => LOG.filter(z => /FEHLER/.test(z))); check('keine Fehler im Protokoll', !log.length && !errs.length, log.concat(errs).slice(0, 3).join(' | '));
  await b.close(); server.close(); console.log(fehl ? 'welt-browser.js: ' + fehl + ' FEHLGESCHLAGEN' : 'welt-browser.js: alles ok'); process.exit(fehl ? 1 : 0);
})().catch(e => { console.error('ABBRUCH', e); process.exit(1); });
