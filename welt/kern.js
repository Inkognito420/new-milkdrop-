// Neue Welt · Teil 4: Kern (läuft komplett auf dem Grafikchip, Sprache WGSL)
// Eine Welt aus Teilchen. Jedes Teilchen hat eine Aufgabe: Körper (baut die Form), 303-Band, Hat-Funken oder Staub.
// Jeder Körper-Punkt kennt seinen Platz in JEDER Form. Wechselt das Kapitel, fliegt er an seinen neuen Platz: die Welt baut sich um, sie schaltet nicht um.
// Der ganze gehörte Track liegt als Daten auf dem Chip (rec, sp). Formen dürfen deshalb auch in die Zukunft und in die Vergangenheit schauen.
const KERN_BASIS = /* wgsl */`
struct Uni {
  res: vec4f,      // Breite, Höhe, 1/Breite, 1/Höhe der Rechenfläche
  bild: vec4f,     // Seitenverhältnis, Helligkeit pro Teilchen, Teilchengröße, Zahl der Teilchen
  zeit: vec4f,     // Trackzeit (s), dt (s), laufende Zeit (s), Zufall pro Bild
  takt: vec4f,     // Schläge seit der ersten Eins, Platz im Schlag 0..1, Platz im Takt 0..1, Länge eines Schlags (s)
  vp: mat4x4f,     // Kamera
  kamR: vec4f,     // Kamera rechts, w = Brennweite
  kamU: vec4f,     // Kamera oben,  w = Schärfe-Abstand
  kamP: vec4f,     // Kamera Ort,   w = Unschärfe-Stärke
  m1: vec4f,       // Kick-Hülle, Kick-Puls, 303-Hülle, 303-Filter
  m2: vec4f,       // Resonanz, Quietschen, Hats-Hülle, Hats-Dichte
  m3: vec4f,       // Flächen, Flächen-Tonhöhe, Neuheit, Pegel
  m4: vec4f,       // Seite (-1..1), Aufbau 0..1, Sekunden seit dem Drop, Stärke des Drops
  form: vec4f,     // Form A, Form B, Umbau 0..1, Saat des Kapitels
  dyn: vec4f,      // Federkraft, Dämpfung, Strömung, Größe der Strömung
  dreh: vec4f,     // Drehung der Form um y, x, z; w = Zusammenziehen (1 = normal)
  f0: vec4f, f1: vec4f, f2: vec4f, f3: vec4f,   // Farben: tief, mittel, heiß, 303
  ink: vec4f,      // Nachziehen: Zoom, Drehung, Strömung, Ätzen
  ink2: vec4f,     // Abklingen R, G, B, Anteil des frischen Bildes
  ink3: vec4f,     // frei, Farbdrehung, Deckel, Strömungsgröße
  mix0: vec4f,     // fertiges Bild: Anteil Teilchen, Anteil Spur, Anteil Leuchten, Belichtung
  mix1: vec4f,     // Farbsaum, Vignette, Blitz, Korn
  band: vec4f,     // 303-Band: Art (0 Ring, 0.4 Sonne, 1 Schlange), Radius, Hub, Dicke
  trk: vec4f,      // Zahl der Bilder in rec, Zahl der Zeilen in sp, hoch-Faktor fürs Hochformat, Abzug der Spur pro Bild
  aus: vec4f,      // Breite, Höhe, 1/Breite, 1/Höhe der Anzeige
  welle: vec4f,    // Druckwelle beim Drop: Halbmesser, Breite, Stärke, frei
  stil: vec4f,     // Spur: Schwelle gegen Schleier, Anteil Palette · wie stark Hinteres dunkler wird, Licht in der Mitte beim Kick
  kicks: array<vec4f, 4>,   // Sekunden seit dem Kick, Stärke
  hats: array<vec4f, 8>,    // Sekunden seit dem Hat, Stärke, Seite, Nummer
};
@group(0) @binding(0) var<uniform> U: Uni;
const PI = 3.14159265; const TAU = 6.28318531;
fn h4(n: u32) -> vec4f {
  var v = vec4u(n, n ^ 0x9E3779B9u, n + 0x7F4A7C15u, n * 3u + 11u);
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v = v ^ (v >> vec4u(16u, 16u, 16u, 16u));
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4f(v >> vec4u(8u, 8u, 8u, 8u)) / 16777216.0;
}
fn rot2(a: f32) -> mat2x2f { let c = cos(a); let s = sin(a); return mat2x2f(c, s, -s, c); }
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
// Strömung ohne Quellen und Senken (ABC-Strömung, drei Lagen): wirbelt, ohne Löcher zu reißen
fn strom(p0: vec3f, t: f32) -> vec3f {
  var p = p0; var a = vec3f(0.0); var k = 1.0;
  for (var i = 0; i < 3; i++) {
    let q = p + vec3f(t * 0.31, t * -0.23, t * 0.17) + f32(i) * 1.7;
    a += k * vec3f(sin(q.z) + 0.8 * cos(q.y), 1.1 * sin(q.x) + cos(q.z), 0.8 * sin(q.y) + 1.1 * cos(q.x));
    p = vec3f(p.y * 1.7 + p.z * 0.6, p.z * 1.7 - p.x * 0.6, p.x * 1.7 + p.y * 0.6); k *= 0.55;
  }
  return a;
}
`;

const KERN_RECHNEN = KERN_BASIS + /* wgsl */`
struct Teil { a: vec4f, b: vec4f };   // a = Ort, Helligkeit · b = Tempo, Farbton
struct Punkt { p: vec3f, hell: f32, v: vec3f, ton: f32 };
@group(0) @binding(1) var<storage, read_write> T: array<Teil>;
@group(0) @binding(2) var<storage, read> rec: array<u32>;
@group(0) @binding(3) var<storage, read> sp: array<u32>;

// Mitschrift nachschlagen: Gruppe g (4 Werte) zur Zeit t
fn nach(t: f32, g: u32) -> vec4f {
  let x = clamp(t * 60.0, 0.0, U.trk.x - 2.0); let i = u32(x);
  return mix(unpack4x8unorm(rec[i * 4u + g]), unpack4x8unorm(rec[i * 4u + 4u + g]), fract(x));
}
fn sb(i: u32, b: u32) -> f32 { return f32((sp[i * 8u + (b >> 2u)] >> ((b & 3u) * 8u)) & 255u) / 255.0; }
// Klangbild: Band 0..31 zur Zeit t
fn klang(band: f32, t: f32) -> f32 {
  let x = clamp(t * 30.0, 0.0, U.trk.y - 2.0); let i = u32(x); let b = clamp(band, 0.0, 30.99); let j = u32(b);
  return mix(mix(sb(i, j), sb(i, j + 1u), fract(b)), mix(sb(i + 1u, j), sb(i + 1u, j + 1u), fract(b)), fract(x));
}

// ===== Die Formen =====  r = vier feste Zufallszahlen des Teilchens. Ergebnis: Ort, w = wie hell dieser Platz ist
fn fGalaxie(r: vec4f) -> vec4f {
  let arm = floor(r.x * 3.0); let q = pow(r.y, 0.7); let rad = 0.06 + 1.75 * q;
  let s = (r.z + fract(r.x * 97.0) - 1.0); let st = s * s * s * 1.6;
  let a = arm * 2.0944 + 2.9 * log(0.35 + rad) + st / (0.25 + rad) - U.zeit.z * 0.12;
  let dick = (r.w - 0.5) * (0.5 * exp(-2.2 * rad) + 0.05);
  let g = klang(q * 30.0, U.zeit.x - rad * 0.12);
  return vec4f(cos(a) * rad, dick + 0.10 * g * sin(a * 2.0 + U.takt.x * 0.785), sin(a) * rad, 0.35 + 1.1 * exp(-2.5 * rad) + 0.9 * g);
}
fn fKugel(r: vec4f) -> vec4f {
  let n = 30.0; let k = floor(r.x * n); let z = sin(((k + 0.5) / n - 0.5) * PI); let a = r.y * TAU; let q = sqrt(max(0.0, 1.0 - z * z));
  if (r.z > 0.84) { let d = normalize(vec3f(r.x, r.y, fract(r.z * 57.0)) * 2.0 - 1.0001); let w = klang(2.0, U.zeit.x); return vec4f(d * (0.20 + 0.16 * r.w + 0.22 * w * w), 0.9 + 1.2 * w); }   // Kern: atmet mit dem Bass
  // Jeder Breitenkreis zeigt das Klangbild, von der Mitte zu den Polen immer etwas später: die Wellen laufen über die Kugel
  let m = abs(fract(a / TAU * 2.0 + 0.04 * k + U.zeit.z * 0.02) * 2.0 - 1.0); let g = klang(1.0 + m * 29.0, U.zeit.x - abs(z) * 0.30); let g3 = g * g * g;
  let rad = 1.0 + 0.36 * g3 * q; let fein = (r.w - 0.5) * 0.010;
  return vec4f(cos(a) * q * rad, z * rad + fein, sin(a) * q * rad, 0.07 + 3.4 * g3);
}
fn fKnoten(r: vec4f) -> vec4f {
  let s = U.form.w; var pq = vec2f(2.0, 3.0); if (s > 0.75) { pq = vec2f(3.0, 5.0); } else if (s > 0.5) { pq = vec2f(2.0, 5.0); } else if (s > 0.25) { pq = vec2f(3.0, 4.0); }
  let n = 9.0; let k = floor(r.y * n); let a = (r.x + U.zeit.z * 0.006) * TAU;
  let c = vec3f((2.0 + cos(pq.y * a)) * cos(pq.x * a), (2.0 + cos(pq.y * a)) * sin(pq.x * a), 1.2 * sin(pq.y * a)) * 0.40;
  let a2 = a + 0.01; let c2 = vec3f((2.0 + cos(pq.y * a2)) * cos(pq.x * a2), (2.0 + cos(pq.y * a2)) * sin(pq.x * a2), 1.2 * sin(pq.y * a2)) * 0.40;
  let d = normalize(c2 - c); let n1 = normalize(cross(d, vec3f(0.13, 0.27, 0.95))); let n2 = cross(d, n1);
  let g = klang(r.x * 62.0 % 31.0, U.zeit.x - 0.05 * k); let w = k / n * TAU + a * 7.0 + U.takt.x * 0.3927;
  let ro = 0.085 + 0.11 * g + 0.05 * U.m1.y; let fein = (r.z - 0.5) * 0.02;
  return vec4f(c + (n1 * cos(w) + n2 * sin(w)) * (ro + fein), 0.35 + 1.5 * g);
}
// Tunnel: die Ringe sind die nächsten Sechzehntel des Tracks. Jeder erreicht dich genau dann, wenn du ihn hörst.
fn tunnelMitte(z: f32) -> vec2f { let x = z * 0.42 + U.zeit.z * 0.21; return vec2f(sin(x) * 0.55, cos(x * 0.77) * 0.42) * min(1.0, z * z * 0.10); }
fn fTunnel(r: vec4f) -> vec4f {
  let n = 64.0; let st = U.takt.x * 4.0; let vor = fract((floor(r.x * n) - st) / n) * n; let z = vor * 0.17;
  let schritt = round(st + vor); let t = U.zeit.x + vor * U.takt.w * 0.25;
  let a = r.y * TAU; let m = abs(fract(a / TAU * 2.0) * 2.0 - 1.0);
  let g = klang(1.0 + m * 28.0, t); let eins = 1.0 - step(0.5, schritt % 16.0); let schlag = 1.0 - step(0.5, schritt % 4.0);
  let rad = 1.05 - 0.5 * g * g + 0.02 * (r.z - 0.5); let c = tunnelMitte(z);
  return vec4f(c.x + cos(a) * rad, c.y + sin(a) * rad * U.trk.z, 1.2 - z, (0.18 + 1.1 * g * g) * (0.55 + 1.3 * schlag + 2.2 * eins) * (1.0 - smoothstep(5.0, 11.0, z)));
}
fn fGitter(r: vec4f) -> vec4f {
  let n = 6.0; let ax = floor(r.x * 3.0); let u = fract(r.x * 3.0) * 2.0 - 1.0;
  let b = floor(r.y * n) / (n - 1.0) * 2.0 - 1.0; let c = floor(r.z * n) / (n - 1.0) * 2.0 - 1.0;
  var p = vec3f(u, b, c); if (ax == 1.0) { p = vec3f(b, u, c); } else if (ax == 2.0) { p = vec3f(b, c, u); }
  let d = length(p); let w = sin(d * 5.0 - U.takt.x * PI) * 0.5 + 0.5;
  let g = klang(d / 1.75 * 30.0, U.zeit.x - d * 0.1);
  let id = floor(r.y * n) * 7.0 + floor(r.z * n) * 13.0 + ax * 31.0; let lauf = fract(u * 0.5 + 0.5 - U.takt.x * 0.25 + fract(id * 0.618));
  p *= 0.98 + 0.13 * g + 0.10 * w * U.m1.x;
  return vec4f(p + (vec3f(r.w, fract(r.w * 17.0), fract(r.w * 31.0)) - 0.5) * 0.006, 0.16 + 1.8 * exp(-lauf * 9.0) + 1.1 * g * g);
}
// Verschlungene Kreise (Hopf-Faserung): dreht sich in der vierten Dimension, darum stülpt sie sich ständig um
fn fHopf(r: vec4f) -> vec4f {
  let k = floor(r.x * 5.0); let eta = (0.16 + 0.17 * k) * PI * 0.5 + 0.10 * sin(U.zeit.z * 0.21); let f = floor(r.y * 22.0) / 22.0 * TAU; let s = r.z * TAU;
  var q = vec4f(cos(eta) * cos(s + f), cos(eta) * sin(s + f), sin(eta) * cos(s), sin(eta) * sin(s));
  let a = U.zeit.z * 0.23 + U.takt.x * 0.0982; let b = U.zeit.z * 0.17; let xw = rot2(a) * vec2f(q.x, q.w); let yz = rot2(b) * vec2f(q.y, q.z);
  q = vec4f(xw.x, yz.x, yz.y, xw.y); var p = q.xyz / (1.18 - q.w); let l = length(p); p *= 1.35 * tanh(l * 0.75) / max(l, 0.001);
  let g = klang(k * 6.0 + 2.0, U.zeit.x - 0.03 * k); let lauf = fract(r.z - U.takt.x * 0.125 + f);
  return vec4f(p * (1.0 + 0.05 * g) + (r.w - 0.5) * 0.008, 0.22 + 1.2 * g * g + 1.3 * exp(-lauf * 7.0));
}
// Landschaft: jede Linie ist ein Schlag des Tracks. Vorne ist jetzt, am Horizont ist in 16 Takten. Ein Drop kommt als Gebirge auf dich zu.
fn fLand(r: vec4f) -> vec4f {
  let n = 64.0; let vor = fract((floor(r.x * n) - U.takt.x) / n) * n; let x = (r.y * 2.0 - 1.0); let ax = abs(x);
  let t = U.zeit.x + (vor + 0.10) * U.takt.w; let g = 0.5 * (klang(1.0 + ax * 30.0, t) + klang(1.0 + ax * 30.0, t + 0.5 * U.takt.w));
  let welle = 0.06 * sin(x * 9.0 + vor * 0.7 + U.zeit.z * 0.5); let z = vor * 0.19; let breit = 2.1 + z * 0.16;
  let eins = 1.0 - step(0.5, round(U.takt.x + vor) % 4.0);
  return vec4f(x * breit, -0.80 + (1.55 * g * g + welle) * (0.30 + 0.70 * smoothstep(0.0, 0.25, 1.0 - ax)), 1.5 - z, (0.30 + 2.4 * g * g) * (0.75 + 1.3 * eins) * (1.0 - smoothstep(8.0, 12.5, z)));
}
fn fAuge(r: vec4f) -> vec4f {
  let n = 150.0; let id = floor(r.x * n); let sd = fract(id * 0.61803); let pup = (0.30 + 0.16 * U.m1.y + 0.10 * U.m1.x) * (1.0 - 0.72 * U.m4.y);
  let q = pow(r.y, 0.85); let rand = step(0.86, r.z); let g = klang(2.0 + 28.0 * abs(fract(id / n * 2.0) * 2.0 - 1.0), U.zeit.x - q * 0.18);
  let rad = mix(mix(pup, 1.04 - 0.16 * sd, q), 1.10 + 0.05 * g + 0.03 * (r.w - 0.5), rand);
  let a = id / n * TAU + 0.06 * sin(rad * (9.0 + 8.0 * sd) + sd * 40.0 + U.zeit.z * 0.35) + 0.012 * (r.w - 0.5) + rand * r.w * TAU + 0.10 * g * (1.0 - q);
  let hell = mix(0.22 + 1.5 * exp(-6.0 * q) + 1.4 * g * g * (1.0 - 0.4 * q), 0.30 + 0.9 * g, rand);
  return vec4f(cos(a) * rad, sin(a) * rad, 0.24 * rad * rad - 0.12 + 0.10 * g * (1.0 - q), hell);
}
fn fHelix(r: vec4f) -> vec4f {
  let h = 2.3; let y = fract(r.x + U.takt.x * 0.0156) * 2.0 * h - h; let a = y * 1.9 + U.zeit.z * 0.35; let g = klang(abs(y) / h * 29.0, U.zeit.x - abs(y) * 0.08);
  let rad = 0.52 + 0.34 * g * g; var hell = 0.35 + 1.4 * g; var seite = step(0.5, r.y) * PI; var d = 1.0;
  if (r.z > 0.66) { let s = floor((y + h) * 5.0) / 5.0 - h; let as1 = s * 1.9 + U.zeit.z * 0.35; d = r.y * 2.0 - 1.0; let gl = klang(fract(s * 1.37) * 30.0, U.zeit.x); return vec4f(cos(as1) * rad * d, s + 0.10, sin(as1) * rad * d, 0.14 + 1.6 * gl * gl); }
  let w = fract(r.y * 2.0) * TAU; let fein = 0.035 + 0.05 * g;
  return vec4f(cos(a + seite) * rad + cos(w) * fein, y + sin(w) * fein, sin(a + seite) * rad + cos(w * 2.0) * fein, hell);
}
// Blume: die 303 der letzten 24 Takte. Ein Blatt-Ring = ein Takt, einmal herum = ein Takt. Geht der Filter auf, geht die Blume auf.
fn fBlume(r: vec4f) -> vec4f {
  let n = 24.0; let k = floor(r.x * n); let s = r.y; let alt = k + fract(U.takt.z - s); let t = U.zeit.x - alt * 4.0 * U.takt.w;
  let a4 = nach(t, 0u); let g = klang(10.0 + 12.0 * a4.w, t); let rad = (0.34 + 0.80 * a4.w * sqrt(a4.z) + 0.34 * g * g) * (1.0 + 0.012 * k); let a = s * TAU;
  let z = 0.35 - k * 0.075; let ok = step(0.0, t);
  return vec4f(cos(a) * rad, sin(a) * rad, z + 0.004 * (r.z - 0.5), ok * (0.14 + 1.7 * a4.z * a4.z + 0.5 * g) * (1.0 - 0.75 * k / n) * (1.0 + 2.5 * exp(-alt * 9.0)));
}
fn formen(id: f32, r: vec4f) -> vec4f {
  var o = vec4f(0.0);
  switch (i32(id + 0.5)) {
    case 0: { o = fGalaxie(r); } case 1: { o = fKugel(r); } case 2: { o = fKnoten(r); } case 3: { o = fTunnel(r); } case 4: { o = fGitter(r); }
    case 5: { o = fHopf(r); } case 6: { o = fLand(r); } case 7: { o = fAuge(r); } case 8: { o = fHelix(r); } default: { o = fBlume(r); }
  }
  return o;
}
fn fahrt(id: f32) -> f32 { if (abs(id - 3.0) < 0.5) { return 0.68 / U.takt.w; } if (abs(id - 6.0) < 0.5) { return 0.19 / U.takt.w; } return 0.0; }   // so schnell kommen Tunnel und Landschaft näher
fn fest(id: f32) -> bool { return abs(id - 3.0) < 0.5 || abs(id - 6.0) < 0.5; }   // Tunnel und Landschaft stehen fest vor der Kamera, alles andere dreht sich
fn drehen(p0: vec3f) -> vec3f {
  var p = p0; let a = rot2(U.dreh.x) * vec2f(p.x, p.z); p = vec3f(a.x, p.y, a.y); let b = rot2(U.dreh.y) * p.yz; p = vec3f(p.x, b.x, b.y); let c = rot2(U.dreh.z) * p.xy; return vec3f(c.x, c.y, p.z);   // erst um die eigene Achse, dann kippen: eine Scheibe steht nie hochkant
}
fn platz(id: f32, r: vec4f) -> vec4f { let f = formen(id, r); if (fest(id)) { return f; } return vec4f(drehen(f.xyz), f.w); }

@compute @workgroup_size(64) fn rechnen(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x; if (i >= u32(U.bild.w)) { return; }
  let r = h4(i); let rolle = i & 15u; let dt = U.zeit.y; let roh = T[i]; var q: Punkt; q.p = roh.a.xyz; q.hell = roh.a.w; q.v = roh.b.xyz; q.ton = roh.b.w; let neu = q.ton < 0.0;
  if (rolle < 11u) {
    // Körper
    let m0 = U.form.z * 1.6 - r.w * 0.6; let m = smoothstep(0.0, 1.0, m0); var ziel: vec4f;
    if (m <= 0.0) { ziel = platz(U.form.x, r); } else if (m >= 1.0) { ziel = platz(U.form.y, r); } else { ziel = mix(platz(U.form.x, r), platz(U.form.y, r), m); }
    let um = 4.0 * m * (1.0 - m); let zu = U.dreh.w; ziel = vec4f(ziel.xyz * zu, ziel.w * mix(1.0, 0.30, sat((1.0 - zu) * 1.5)));
    let locker = 0.55 + 0.9 * fract(r.w * 7.3);
    let zv = vec3f(0.0, 0.0, mix(fahrt(U.form.x), fahrt(U.form.y), sat(m)) * zu);
    if (m >= 1.0 && U.m4.z > 3.0 && distance(ziel.xyz, q.p) > 3.0) { q.p = ziel.xyz; q.v = zv; q.hell = 0.0; }   // hinten wieder einsteigen, statt quer durchs Bild zu fliegen
    let fe = mix(f32(fest(U.form.x)), f32(fest(U.form.y)), sat(m));   // Tunnel und Landschaft leben von klaren Linien: straffere Feder, kaum Strömung
    var a = (ziel.xyz - q.p) * (U.dyn.x * mix(locker, 1.0, fe) + 45.0 * fe) - (q.v - zv) * (U.dyn.y + 6.0 * fe);
    a += strom(q.p * U.dyn.w, U.zeit.z) * (U.dyn.z * (0.12 + 1.9 * r.z * r.z * r.z * r.z) * (1.0 - 0.92 * fe) + 5.0 * um);
    // Kick: eine Druckwelle läuft von der Mitte nach außen durch den Körper
    var stoss = 0.0; let l = max(length(q.p), 0.02); let hin = q.p / l;
    for (var k = 0; k < 4; k++) { let kk = U.kicks[k]; let w = (l - kk.x * 5.2) / 0.22; stoss += kk.y * exp(-w * w) * exp(-kk.x * 3.2); }
    a += hin * stoss * 26.0;
    // Drop: alles fliegt auseinander
    let dr = U.m4.z; if (dr < 0.12) { a += (hin + 0.5 * (vec3f(r.x, r.y, r.z) - 0.5)) * U.m4.w * 95.0 * (0.3 + r.w); }
    q.v += a * dt; let vl = length(q.v); if (vl > 9.0) { q.v *= 9.0 / vl; } q.p += q.v * dt;
    q.hell = mix(q.hell, ziel.w * (1.0 + 2.6 * stoss) + 0.35 * um, 0.35); q.ton = sat(0.25 + 0.30 * ziel.w + 0.5 * stoss + 0.05 * vl);
    if (neu) { q.p = ziel.xyz * (0.2 + 2.0 * r.w); q.v = vec3f(0.0); q.ton = 0.0; }
  } else if (rolle < 14u) {
    // 303-Band: als Ring (einmal herum = ein Takt) oder als Schlange, die vorausfliegt
    var ziel: vec3f; var h: f32; let s = r.x; let dn = (r.y + fract(r.y * 53.0) - 1.0); let w = r.z * TAU;
    if (U.band.x < 0.5) {
      let alt = fract(U.takt.z - s); let t = U.zeit.x - alt * 4.0 * U.takt.w; let a4 = 0.25 * (nach(t - 0.035, 0u) + 2.0 * nach(t, 0u) + nach(min(t + 0.035, U.zeit.x), 0u)); let b4 = nach(t, 1u); let a = s * TAU - 0.5 * PI;
      let rad = U.band.y + U.band.z * (a4.w - 0.40) * smoothstep(0.02, 0.2, a4.z) + 0.16 * (a4.z - 0.3); let d = U.band.w * (0.35 + 2.2 * b4.x * abs(dn)) * dn;
      ziel = vec3f(cos(a) * (rad + cos(w) * d), sin(a) * (rad + cos(w) * d), sin(w) * d + 0.16 * sin(a * 2.0 + U.zeit.z * 0.4)); let ky = rot2(0.34 * sin(U.zeit.z * 0.27)) * ziel.yz; ziel = vec3f(ziel.x, ky.x, ky.y); let kx = rot2(0.34 * sin(U.zeit.z * 0.21 + 1.0)) * vec2f(ziel.x, ziel.z); ziel = vec3f(kx.x, ziel.y, kx.y);
      h = a4.z * (0.9 * exp(-alt * 1.6) + 3.2 * exp(-alt * 22.0)); if (U.band.x > 0.3) { ziel = ziel * 1.25 + vec3f(0.0, 1.15, -4.2); h *= 1.6; }
    } else {
      let vor = s * 30.0 - 1.0; let t = U.zeit.x + vor * U.takt.w * 0.25; let a4 = nach(t, 0u); let z = vor * 0.17; let c = tunnelMitte(z); let a = -0.5 * PI + 2.6 * (a4.w - 0.4) + 0.25 * sin(vor * 0.3 + U.zeit.z);
      let rad = U.band.y; ziel = vec3f(c.x + cos(a) * rad + dn * U.band.w, c.y + sin(a) * rad * U.trk.z + sin(w) * dn * U.band.w, 1.2 - z); h = a4.z * (0.5 + 1.8 * exp(-vor * 0.25)) * (1.0 - smoothstep(18.0, 30.0, vor));
    }
    let e = 1.0 - exp(-dt * 26.0); let alt = q.p; q.p = mix(q.p, ziel * mix(1.0, U.dreh.w, 0.6), e); if (neu || distance(alt, ziel) > 1.2) { q.p = ziel; }
    q.v = (q.p - alt) / max(dt, 0.001) * 0.4; q.hell = h * (1.0 + 1.5 * U.m2.x); q.ton = 2.0 + sat(h * 0.5);
  } else if (rolle == 14u) {
    // Hat-Funken: jeder Hat-Schlag schießt eine Gruppe los, links oder rechts, wie man ihn hört
    let e = U.hats[(i >> 4u) & 7u]; let u = h4(i + u32(e.w) * 7919u); let seite = select(e.z, u.x * 2.0 - 1.0, abs(e.z) < 0.15);
    let a = u.y * TAU; let hoehe = (u.z * 2.0 - 1.0); let dir = normalize(vec3f(cos(a) * 0.7 + seite * 1.1, hoehe * U.trk.z, sin(a) * 0.8 + 0.2));
    let lauf = 1.0 - exp(-e.x * 7.0); q.v = dir * (0.5 + 2.2 * u.w) * exp(-e.x * 7.0) * 1.6; q.p = dir * (0.92 + 0.25 * u.x + (0.25 + 0.55 * u.w) * lauf);
    q.hell = e.y * exp(-e.x * (7.0 + 9.0 * u.x)) * 5.0; q.ton = 4.0 + u.w;
  } else {
    // Staub: macht den Raum tief, zieht langsam an der Kamera vorbei
    let weite = vec3f(3.2, 3.6, 5.0); let p = (r.xyz * 2.0 - 1.0) * weite + vec3f(0.0, 0.0, U.zeit.z * 0.22 + 0.10 * U.takt.x);
    let g = (fract(p / (2.0 * weite) + 0.5) * 2.0 - 1.0) * weite; q.p = g + 0.10 * strom(g * 0.9, U.zeit.z); q.v = vec3f(0.0, 0.0, 0.25);
    q.hell = (0.05 + 0.5 * U.m3.x + 0.25 * U.m3.z * r.w) * (0.3 + 1.6 * r.w * r.w * r.w); q.ton = 6.0 + 0.5 * r.w;
  }
  if (!(abs(q.p.x) + abs(q.p.y) + abs(q.p.z) < 60.0)) { q.p = (r.xyz - 0.5) * 2.0; q.v = vec3f(0.0); q.hell = 0.0; }   // Notbremse, falls sich eine Zahl verrechnet
  T[i].a = vec4f(q.p, q.hell); T[i].b = vec4f(q.v, q.ton);
}
`;

const KERN_MALEN = KERN_BASIS + /* wgsl */`
struct Teil { a: vec4f, b: vec4f };
struct Punkt { p: vec3f, hell: f32, v: vec3f, ton: f32 };
@group(0) @binding(1) var<storage, read> T: array<Teil>;
struct VA { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) c: vec3f, @location(2) @interpolate(flat) k: f32 };
// Kick: eine Beule läuft von der Mitte nach außen durch die Form, dazu springt alles kurz auf. Erst beim Malen, darum ohne jede Verzögerung.
fn beule(l: f32) -> f32 {
  var s = 0.0; for (var k = 0; k < 2; k++) { let kk = U.kicks[k]; let w = (l - 0.10 - kk.x * 6.0) / 0.34; s += kk.y * (0.17 * exp(-w * w) * exp(-kk.x * 3.5) + 0.055 * exp(-kk.x * 9.0)); } return s;
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VA {
  var o: VA; let roh = T[ii]; var q: Punkt; q.p = roh.a.xyz; q.hell = roh.a.w; q.v = roh.b.xyz; q.ton = roh.b.w; let e = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0; let r = h4(ii + 77u);
  if (q.ton < 3.5) { let f = beule(length(q.p)); q.p *= 1.0 + f; q.hell *= 1.0 + 5.0 * f; }
  let cp = U.vp * vec4f(q.p, 1.0); let w = cp.w;
  if (w < 0.06 || q.hell < 0.004) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  // Farbe nach Aufgabe
  var c: vec3f; var gr = 1.0; var hell = q.hell;
  if (q.ton < 1.5) { let x = q.ton; c = mix(mix(U.f0.rgb, U.f1.rgb, smoothstep(0.10, 0.55, x)), U.f2.rgb, smoothstep(0.55, 1.0, x)); gr = 0.75 + 0.5 * r.x; }
  else if (q.ton < 3.5) { c = mix(U.f3.rgb, vec3f(1.0), 0.55 * sat((q.ton - 2.45) * 2.2)); gr = 0.9; hell *= 1.5; }
  else if (q.ton < 5.5) { c = mix(U.f2.rgb, vec3f(1.0), 0.6); gr = 0.7 + 0.5 * r.y; }
  else { c = mix(U.f0.rgb, U.f1.rgb, 0.5) ; gr = 0.9 + 1.4 * r.z * r.z; }
  // Größe auf dem Bild: nah = groß; außerhalb der Schärfe wird der Punkt zur weichen Scheibe
  let px = U.res.y * 0.5 * U.kamR.w; var s = U.bild.z * gr * px / w; let un = abs(1.0 / w - 1.0 / U.kamU.w) * U.kamP.w * px; let g0 = max(s, 0.55); let g1 = min(sqrt(g0 * g0 + un * un), 22.0);
  // Bewegung zieht den Punkt zum Strich
  let cq = U.vp * vec4f(q.p - q.v * 0.014, 1.0); var d = (cp.xy / w - cq.xy / max(cq.w, 0.06)) * U.res.xy * 0.5; let dl = min(length(d), 60.0); let n = select(vec2f(1.0, 0.0), d / max(length(d), 0.0001), dl > 0.3);
  let lang = g1 + dl * 0.5; let off = n * e.x * lang + vec2f(-n.y, n.x) * e.y * g1;
  hell *= (s * s + 0.15) / (g1 * lang) * smoothstep(0.06, 0.5, w); if (q.ton < 1.5) { hell *= mix(1.0, 0.22 + 1.5 * (1.0 - smoothstep(-1.2, 1.2, w - U.kamP.z)), U.stil.z); }
  o.pos = vec4f(cp.xy / w + off * U.res.zw * 2.0, 0.5, 1.0); o.uv = e; o.c = c * hell * U.bild.y; o.k = 1.0; return o;
}
@fragment fn fs(a: VA) -> @location(0) vec4f { let d = dot(a.uv, a.uv); let f = max(0.0, exp(-3.2 * d) - 0.0408); return vec4f(a.c * f, 1.0); }
`;

const KERN_FLAECHE = KERN_BASIS + /* wgsl */`
@group(0) @binding(1) var S: sampler;
@group(0) @binding(2) var A: texture_2d<f32>;
@group(0) @binding(3) var B: texture_2d<f32>;
@group(0) @binding(4) var C: texture_2d<f32>;
@vertex fn voll(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0); }
fn hol(t: texture_2d<f32>, uv: vec2f) -> vec3f { return textureSampleLevel(t, S, uv, 0.0).rgb; }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.26, 0.60, 0.14)); }

// Die Spur: das letzte Bild, ein bisschen gezoomt, gedreht und verströmt, dazu das frische. Das ist das alte Milkdrop-Geheimnis, hier mit viel mehr Helligkeitsstufen.
@fragment fn spur(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let gr = vec2f(textureDimensions(A)); let uv = fc.xy / gr; let asp = vec2f(U.bild.x, 1.0); var p = (uv - 0.5) * asp;
  let t = U.zeit.z; let k = U.ink3.w; var f = vec2f(sin(p.y * k + t * 0.7) + 0.6 * sin(p.x * k * 1.9 - t * 0.5 + 1.3), sin(p.x * k * 1.1 - t * 0.6) + 0.6 * sin(p.y * k * 2.1 + t * 0.8 + 2.1));
  f += 0.45 * vec2f(sin(p.y * k * 3.7 - t * 1.1 + f.x), sin(p.x * k * 3.3 + t * 0.9 + f.y));
  let q = rot2(U.ink.y) * p / U.ink.x + f * U.ink.z; let suv = q / asp + 0.5;
  let o = vec2f(0.0034 * gr.y) / gr; var c = hol(A, suv); let b = 0.25 * (hol(A, suv + vec2f(o.x, 0.0)) + hol(A, suv - vec2f(o.x, 0.0)) + hol(A, suv + vec2f(0.0, o.y)) + hol(A, suv - vec2f(0.0, o.y)));
  c = max(c + (c - b) * U.ink.w, vec3f(0.0));
  let h = U.ink3.y; c = vec3f(mix(c.r, c.g, h), mix(c.g, c.b, h), mix(c.b, c.r, h));
  let rand = smoothstep(0.0, 0.02, min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y)));
  c = max(c * U.ink2.rgb * (0.9 + 0.1 * rand) - vec3f(U.trk.w), vec3f(0.0)) + hol(B, uv) * U.ink2.w; let m = max(c.r, max(c.g, c.b)); let deckel = U.ink3.z; c *= 1.0 / (1.0 + max(0.0, m - deckel) / (deckel * 2.0));
  return vec4f(clamp(c, vec3f(0.0), vec3f(40.0)), 1.0);
}
@fragment fn hellRaus(@builtin(position) fc: vec4f) -> @location(0) vec4f {   // Anfang des Leuchtens: Teilchen + Spur in halber Größe
  let d = vec2f(textureDimensions(A)); let uv = fc.xy * 2.0 / d; let o = 0.5 / d; var c = vec3f(0.0);
  for (var i = 0; i < 4; i++) { let e = vec2f(f32(i & 1) * 2.0 - 1.0, f32(i >> 1u) * 2.0 - 1.0); let x = hol(A, uv + e * o * 2.0) * U.mix0.x + hol(B, uv + e * o * 2.0) * U.mix0.y; c += x / (1.0 + 0.10 * lum(x)); }
  return vec4f(c * 0.25, 1.0);
}
@fragment fn runter(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let d = vec2f(textureDimensions(A)); let uv = fc.xy * 2.0 / d; let o = 1.0 / d;
  return vec4f(0.25 * (hol(A, uv + o) + hol(A, uv - o) + hol(A, uv + vec2f(o.x, -o.y)) + hol(A, uv + vec2f(-o.x, o.y))), 1.0);
}
@fragment fn rauf(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let d = vec2f(textureDimensions(A)); let uv = fc.xy * 0.5 / d; let o = 1.0 / d;
  let c = 4.0 * hol(A, uv) + 2.0 * (hol(A, uv + vec2f(o.x, 0.0)) + hol(A, uv - vec2f(o.x, 0.0)) + hol(A, uv + vec2f(0.0, o.y)) + hol(A, uv - vec2f(0.0, o.y))) + hol(A, uv + o) + hol(A, uv - o) + hol(A, uv + vec2f(o.x, -o.y)) + hol(A, uv + vec2f(-o.x, o.y));
  return vec4f(c / 16.0, 1.0);
}
@fragment fn fertig(@builtin(position) fc: vec4f) -> @location(0) vec4f {   // Zusammenbau: Teilchen scharf, Spur und Leuchten mit leichtem Farbsaum, dann Filmkurve
  var uv = fc.xy * U.aus.zw; let asp = vec2f(U.bild.x, 1.0) / min(1.0, U.bild.x); let p = (uv - 0.5) * asp; let l0 = length(p); let hin = p / max(l0, 0.001);
  let w0 = (l0 - U.welle.x) / U.welle.y; let stoss = exp(-abs(w0) * select(1.3, 4.5, w0 > 0.0)) * U.welle.z; var bieg = stoss * 0.10;
  for (var k = 0; k < 2; k++) { let kk = U.kicks[k]; let w = (l0 - kk.x * 2.6) / 0.16; bieg += exp(-w * w) * exp(-kk.x * 4.0) * kk.y * 0.016; }
  uv -= hin * bieg / asp; let m = uv - 0.5; let ca = m * (U.mix1.x * (0.25 + 2.2 * dot(m, m)) + 0.25 * bieg);
  var c = hol(A, uv) * U.mix0.x;
  var s = vec3f(hol(B, uv + ca).r, hol(B, uv).g, hol(B, uv - ca).b); let sl = max(s.r, max(s.g, s.b)); s *= sl / (sl + U.stil.x);
  let ramp = U.f0.rgb * 2.2 * smoothstep(0.0, 0.35, sl) * (1.0 - smoothstep(0.5, 1.4, sl)) + U.f1.rgb * smoothstep(0.12, 0.9, sl) * sl + U.f2.rgb * smoothstep(0.8, 2.6, sl) * sl * 0.8;
  s = mix(s, ramp, U.stil.y); c += s * U.mix0.y;
  c += vec3f(hol(C, uv + 2.0 * ca).r, hol(C, uv).g, hol(C, uv - 2.0 * ca).b) * U.mix0.z;
  c *= U.mix0.w * (1.0 + 0.8 * U.mix1.z); c += U.f1.rgb * U.stil.w * exp(-5.5 * l0); c += mix(U.f1.rgb, U.f2.rgb, exp(-2.2 * l0)) * (stoss * stoss * 0.9 + U.mix1.z * 1.1 * exp(-3.2 * l0)); c *= 1.0 - U.mix1.y * smoothstep(0.30, 0.78, length(m));
  let l = lum(c); c = mix(c, vec3f(l), 0.45 * smoothstep(1.2, 8.0, l));
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(0.45455));
  let n = h4(u32(fc.x) + u32(fc.y) * 4099u + u32(U.zeit.w * 65535.0) * 31u);
  return vec4f(c + (n.x + n.y - 1.0) * (1.0 / 255.0) * U.mix1.w, 1.0);
}
`;
