// new-milkdrop- · Baukasten (ab Build 130, Emmo: „die Bausteine klingen mega, da würde ich die meiste Arbeit reinstecken“)
// Eigene Visuals bestehen aus vier austauschbaren Bausteinen, die alle zueinander passen:
//   FORM   was gezeichnet wird. GLSL-Körper von bkForm(vec2 p0, vec2 sh, out I1, out I2, out H, out X):
//          p0 = Bildpunkt um die Mitte (eiUvc, nach dem Raum), sh = Versatz im Muster (für Prisma, sonst 0),
//          I1 = Hauptlicht, I2 = Akzent, H = Farbton (ganz, mit u_hue), X = Maske, wo die Form ist (0..1).
//   FARBE  wie Hauptlicht und Akzent eingefärbt werden. Körper von vec3 bkFarbe(vec2 p0, float I1, float I2, float H, float X); darf bkForm erneut aufrufen (Prisma).
//   RAUM   wie das Bild liegt: normal oder eine der Linsen aus Build 129 (setzt am Bildpunkt an, gl_FragCoord → nmdFC()).
//   LICHT  was obendrauf kommt (Takt-Blitz, Aufbau, Vignette …). Körper von vec3 bkLicht(vec3 c, vec2 p0, float X), endet mit return c.
// Build 130: die fünf Visuals ohne Spur (Strahlen, Sog-Tunnel, Rumble-Nebel, 303-Welle, Säure-Kaleidoskop) sind in Bausteine zerlegt.
// Der Code jedes Bausteins ist aus dem Original übernommen; der Test „Baukasten alt = neu“ vergleicht die Bilder Punkt für Punkt mit den alten Shadern
// (test/eigene-alt.json). Die übrigen acht folgen (Build 131: die mit Spur im Warp und q-Werten).
// Ein Rezept ist { form, farbe, raum, licht, seed }; seed = vier feste Zufallswerte (sonst bei jedem Einblenden neue, wie bisher).
(function () {
  // Gemeinsamer Kopf aller eigenen Visuals (bis Build 129 in eigene-visuals.js, Text unverändert)
  const HEAD = `
#define u_time time
#define u_res texsize.xy
#define u_bass clamp(kick_env, 0.0, 1.0)
#define u_mid clamp(acid_env, 0.0, 1.0)
#define u_treb clamp(hats_env, 0.0, 1.0)
#define u_beat clamp(kick_hit, 0.0, 1.0)
#define u_bar exp(-ak_bar * 960.0 / max(ak_bpm, 60.0))
#define u_build clamp(ak_build_strength, 0.0, 1.0)
#define u_hue fract(rand_preset.x + time * 0.003)
#define u_flash 1.0
#define u_v rand_preset
#define u_w fract(rand_preset.yzwx * 7.13 + 0.37)
vec3 eiHsv(float h, float s, float v) { vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }
float eiHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float eiNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(sampler_noise_lq, (i + f + 0.5) / 256.0, 0.0).r; }
vec2 eiUvc() { return (gl_FragCoord.xy - 0.5 * u_res) / u_res.y; }
float eiHash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;
  const EIUVC = 'vec2 eiUvc() { return (gl_FragCoord.xy - 0.5 * u_res) / u_res.y; }';
  const none = n => Array.from({ length: n }, () => ({ baseVals: { enabled: 0 }, init_eqs_str: '', frame_eqs_str: '' }));
  const noWave = n => Array.from({ length: n }, () => ({ baseVals: { enabled: 0 }, init_eqs_str: '', frame_eqs_str: '', point_eqs_str: '' }));
  // Keine eingebauten Milkdrop-Teile: keine Welle, keine Ränder, keine Bewegungsvektoren, kein Zoom/Drehen im Gitter (das machen die Shader selbst)
  const BASE = { rating: 5, gammaadj: 1, decay: 1, zoom: 1, rot: 0, warp: 0, wrap: 0, echo_zoom: 1, echo_alpha: 0, wave_a: 0, ob_size: 0, ob_a: 0, ib_size: 0, ib_a: 0,
    mv_a: 0, darken_center: 0, brighten: 0, darken: 0, solarize: 0, invert: 0 };
  const BLACK_WARP = 'shader_body { ret = vec3(0.0); }';   // Bild entsteht ganz im Comp: der Warp-Durchgang schreibt nur Schwarz (billig)
  const mk = (comp, warp, eq) => ({ baseVals: Object.assign({}, BASE), init_eqs_str: eq ? eq.init : '', frame_eqs_str: eq ? eq.frame : '', pixel_eqs_str: '', shapes: none(4), waves: noWave(4),
    warp: warp || BLACK_WARP, comp });

  // Linsen (Build 129, js/10b): c = Bildpunkt um die Mitte, Höhe -0,5 … 0,5 (wie eiUvc)
  const ROT = 'float cs = cos(k), sn = sin(k); return vec2(cs * c.x - sn * c.y, sn * c.x + cs * c.y);';
  const LINSEN = {
    'Kaleidoskop 6': 'float r = length(c), a = atan(c.y, c.x) + time * 0.05, s = 6.2831853 / 6.0; a = mod(a, s); a = abs(a - 0.5 * s); return r * vec2(cos(a), sin(a));',
    'Kaleidoskop 8': 'float r = length(c), a = atan(c.y, c.x) - time * 0.04, s = 6.2831853 / 8.0; a = mod(a, s); a = abs(a - 0.5 * s); return r * vec2(cos(a), sin(a));',
    'Spiegel': 'return vec2(abs(c.x), c.y);',
    'Kacheln': 'vec2 w = vec2(u_res.x / u_res.y, 1.0); vec2 u = c * 2.0 / w + 0.5; u = 1.0 - abs(1.0 - mod(u, 2.0)); return (u - 0.5) * w;',
    'Fischauge': 'return c * (0.55 + 0.9 * dot(c, c));',
    'Wirbel': 'float k = (1.0 - smoothstep(0.0, 0.8, length(c))) * (1.6 + 2.2 * u_bass); ' + ROT,
    'Pixel': 'float g = (1.0 / 56.0) * (1.0 + 1.5 * u_beat); return (floor(c / g) + 0.5) * g;',
    'Drehung': 'float k = time * 0.12 + 0.25 * sin(time * 0.3); ' + ROT
  };
  // Raum an einen fertigen Comp-Text anlegen: jeder Bildpunkt (gl_FragCoord.xy, auch in eiUvc) läuft durch die Linse
  function raumAn(comp, code) {
    if (comp.indexOf(EIUVC) < 0) return null;
    return comp.replace(EIUVC, '@@NMDLINSE@@' + EIUVC).split('gl_FragCoord.xy').join('nmdFC()').replace('@@NMDLINSE@@',
      'vec2 nmdLens(vec2 c) { ' + code + ' }\n' +
      'vec2 nmdFC() { return nmdLens((gl_FragCoord.xy - 0.5 * u_res) / u_res.y) * u_res.y + 0.5 * u_res; }\n');
  }

  // Hilfsfunktionen, die einzelne Formen brauchen (aus Rumble-Nebel und Säure-Kaleidoskop, unverändert)
  const HILF = {
    fbm: 'float eiFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * eiNoise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }',
    pat: `float eiPat(vec2 p, float t) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float seg = 6.2831853 / floor(4.0 + 8.0 * u_v.x);
  a = abs(mod(a, seg) - 0.5 * seg);
  vec2 q = r * vec2(cos(a), sin(a));
  float sc = 0.7 + 0.6 * u_v.y;
  float v = sin(q.x * 9.0 * sc + t) + sin(q.y * 11.0 * sc - t * 1.3) + sin(r * 14.0 * sc - t * 2.0);
  return 0.5 + 0.5 * sin(v * 2.0 + u_mid * 4.0);
}`
  };

  const FORM = {
    strahlen: { name: 'Strahlen', hilf: [], code: `
  vec2 p = p0 - (u_v.zw - 0.5) * 0.35 + sh;
  float r = length(p);
  float a = atan(p.y, p.x);
  float wob = sin(r * 4.0 - u_time * 1.2) * (0.8 + u_mid);
  float rays = 0.5 + 0.5 * sin(a * floor(8.0 + 16.0 * u_v.x) + u_time * 0.5 + wob + (u_v.y - 0.5) * 8.0 * r);
  rays = pow(rays, 2.0 + 5.0 * (1.0 - u_bass));
  float fade = exp(-r * 1.6);
  float rRing = 1.1 * (1.0 - u_beat);
  float ring = exp(-abs(r - rRing) * 14.0) * u_beat;
  float core = 0.05 / (r + 0.05) * (0.5 + 0.8 * u_bass);
  I1 = rays * fade * (0.8 + u_build) + core;
  I2 = ring * 1.2;
  H = u_hue + 0.08 * r + 0.05 * sin(a * 3.0);
  X = fade;` },
    tunnel: { name: 'Tunnel', hilf: [], code: `
  vec2 p = p0;
  p += 0.03 * vec2(sin(u_time * 0.3), cos(u_time * 0.23));
  p += sh;
  float r = length(p) + 0.0001;
  float a = atan(p.y, p.x) / 6.2831853;
  float z = 0.35 / r + u_time * (0.35 + 0.45 * u_v.y);
  float w = a * floor(6.0 + 10.0 * u_v.x) + 0.3 * sin(z * 0.7) + (u_v.z - 0.5) * 0.6 / r;
  float gz = abs(fract(z) - 0.5);
  float gw = abs(fract(w) - 0.5);
  float line = smoothstep(0.06, 0.0, gz) + smoothstep(0.04, 0.0, gw) * 0.6;
  float fog = smoothstep(0.0, 0.5, r);
  float pulse = 0.65 + 0.35 * u_beat + 0.2 * u_bass;
  I1 = line * fog * pulse;
  I2 = (1.0 - fog) * 0.6;
  H = u_hue + 0.04 * sin(z * 0.5);
  X = fog;` },
    nebel: { name: 'Nebel', hilf: ['fbm'], code: `
  vec2 p = p0 * (1.5 + 1.5 * u_v.x) + sh;
  float t = u_time * (0.05 + 0.07 * u_v.z);
  vec2 q = vec2(eiFbm(p + t), eiFbm(p + vec2(5.2, 1.3) - t));
  float f = eiFbm(p + 2.0 * q + vec2(0.0, t * 2.0) + 0.6 * u_bass);
  float dens = smoothstep(0.25, 0.9, f);
  I1 = dens * (0.35 + 0.55 * u_bass + 0.2 * u_beat);
  I2 = pow(dens, 3.0) * 0.4 * u_mid;
  H = u_hue + 0.1 * q.x;
  X = dens;` },
    welle: { name: 'Welle', hilf: [], code: `
  vec2 p = p0 * (2.0 + 2.0 * u_v.x) + sh;
  float k = 0.5 + 1.3 * u_mid;
  float fq = 1.0 + 0.8 * u_v.y;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    p += k * vec2(sin(p.y * fq + u_time * 0.7 + fi), cos(p.x * fq - u_time * 0.6 + fi * 1.7)) * 0.55;
  }
  float v = sin(p.x * 2.0) + sin(p.y * 2.0) + sin((p.x + p.y) * 1.5);
  float band = 0.5 + 0.5 * sin(v * (2.0 + 3.0 * u_v.z) + u_time);
  float edge = smoothstep(0.35, 0.0, abs(band - 0.5));
  I1 = 0.25 + 0.75 * band;
  I2 = edge * (0.5 + 0.8 * u_beat);
  H = u_hue + v * 0.12 + u_mid * 0.35;
  X = band;` },
    muster: { name: 'Muster', hilf: ['pat'], code: `
  vec2 p = p0;
  float dr = u_v.z < 0.5 ? -0.15 : 0.15;
  float sn = sin(u_time * dr), c0 = cos(u_time * dr);
  p = mat2(c0, -sn, sn, c0) * p;
  p *= 1.0 + 0.25 * u_beat - 0.1 * u_build;
  float t = u_time * 0.8;
  float vg = eiPat(p + sh, t);
  I1 = vg;
  I2 = pow(vg, 6.0) * 0.6;
  H = u_hue + 0.1 * length(p);
  X = vg;` }
  };
  const FARBE = {
    pastell: { name: 'Pastell', code: `
  vec3 c = eiHsv(H, 0.55, 1.0) * I1;
  c += eiHsv(H + 0.12, 0.35, 1.0) * I2;
  return c;` },
    tiefe: { name: 'Tiefe', code: `
  vec3 c = eiHsv(H, 0.65, 1.0) * I1;
  c += eiHsv(H + 0.3 + 0.4 * u_v.w, 0.5, 0.25) * I2;
  c += vec3(0.04, 0.04, 0.06);
  return c;` },
    nebel: { name: 'Dunst', code: `
  vec3 c = eiHsv(H, 0.6, 1.0) * I1;
  c += eiHsv(H + 0.2 + 0.6 * u_v.y, 0.5, 1.0) * I2;
  return c;` },
    saeure: { name: 'Säure', code: `
  vec3 c = eiHsv(H, 1.0, 1.0) * I1;
  c += eiHsv(H + 0.2 + 0.3 * u_v.w, 1.0, 1.0) * I2;
  return c;` },
    prisma: { name: 'Prisma', code: `
  float off = 0.01 + 0.03 * u_treb + 0.02 * u_beat;
  float r1, r2, rh, rx, b1, b2, bh, bx;
  bkForm(p0, vec2(off, 0.0), r1, r2, rh, rx);
  bkForm(p0, -vec2(off, 0.0), b1, b2, bh, bx);
  vec3 base = eiHsv(H, 0.9, 1.0);
  vec3 c = vec3(r1, I1, b1) * base;
  c += base.zxy * I2;
  return c;` }
  };
  const LICHT = {
    funkeln: { name: 'Funkeln', code: `
  c *= 1.0 + 0.6 * u_bar * u_flash;
  c += vec3(1.0) * u_treb * 0.08 * X;` },
    aufbau: { name: 'Aufbau', code: `
  c *= 0.85 + 0.4 * u_build;` },
    vignette: { name: 'Vignette', code: `
  float vig = 1.0 - 0.9 * dot(p0, p0);
  c *= clamp(vig, 0.0, 1.0);
  c *= 0.9 + 0.5 * u_build;` },
    puls: { name: 'Puls', code: `
  c *= 1.0 + 0.35 * u_bar * u_flash;
  c *= 0.85 + 0.5 * u_build;` },
    sanft: { name: 'Puls sanft', code: `
  c *= 1.0 + 0.35 * u_bar * u_flash;
  c *= 0.85 + 0.4 * u_build;` }
  };
  const RAUM = { normal: { name: 'normal', code: '' } };
  for (const k in LINSEN) RAUM[k] = { name: k, code: LINSEN[k] };

  const seedVec = s => 'vec4(' + s.map(x => (+x).toFixed(4)).join(', ') + ')';
  const okSeed = s => Array.isArray(s) && s.length === 4 && s.every(x => isFinite(+x));
  // Comp-Text aus einem Rezept. null, wenn ein Baustein fehlt.
  function comp(r) {
    const F = FORM[r.form], C = FARBE[r.farbe], L = LICHT[r.licht], R = RAUM[r.raum || 'normal'];
    if (!F || !C || !L || !R) return null;
    let s = HEAD + F.hilf.map(h => HILF[h] + '\n').join('') +
      'void bkForm(vec2 p0, vec2 sh, out float I1, out float I2, out float H, out float X) {' + F.code + '\n}\n' +
      'vec3 bkFarbe(vec2 p0, float I1, float I2, float H, float X) {' + C.code + '\n}\n' +
      'vec3 bkLicht(vec3 c, vec2 p0, float X) {' + L.code + '\n  return c;\n}\n' +
      'shader_body {\n  vec2 p0 = eiUvc();\n  float I1, I2, H, X;\n  bkForm(p0, vec2(0.0), I1, I2, H, X);\n  ret = bkLicht(bkFarbe(p0, I1, I2, H, X), p0, X);\n}';
    if (R.code) s = raumAn(s, R.code);
    if (s && r.seed) { if (!okSeed(r.seed)) return null; s = s.split('rand_preset').join(seedVec(r.seed)); }
    return s;
  }
  // Fertiges Preset aus einem Rezept (p.bk = Rezept)
  function visual(r) {
    const c = comp(r); if (!c) return null;
    const p = mk(c);
    p.bk = { form: r.form, farbe: r.farbe, raum: r.raum || 'normal', licht: r.licht };
    if (r.seed) p.bk.seed = r.seed.map(x => +x);
    return p;
  }
  // Name eines neuen Baukasten-Visuals: alle Bausteine („Bau · Strahlen · Säure · Wirbel · Funkeln“, Raum „normal“ weggelassen)
  function name(r) {
    return 'Bau · ' + [FORM[r.form].name, FARBE[r.farbe].name, r.raum && r.raum !== 'normal' ? RAUM[r.raum].name : '', LICHT[r.licht].name].filter(Boolean).join(' · ');
  }
  window.BK = { HEAD, EIUVC, BASE, BLACK_WARP, mk, none, noWave, LINSEN, raumAn, HILF, FORM, FARBE, LICHT, RAUM, comp, visual, name, seedVec, okSeed };
})();
