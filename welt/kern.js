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
  ink3: vec4f,     // Zug (Rauch treibt in eine Richtung), Farbdrehung, Deckel, Strömungsgröße
  mix0: vec4f,     // fertiges Bild: Anteil Teilchen, Anteil Spur, Anteil Leuchten, Belichtung
  mix1: vec4f,     // Farbsaum, Vignette, Blitz, Korn
  band: vec4f,     // 303-Band: Art (-1 keins, 0 Ring, 0.4 Sonne, 1 Schlange, 2 Spirale, 3 Flügel, 4 Spule), Radius, Hub, Dicke
  trk: vec4f,      // Zahl der Bilder in rec, Zahl der Zeilen in sp, hoch-Faktor fürs Hochformat, Abzug der Spur pro Bild
  aus: vec4f,      // Breite, Höhe, 1/Breite, 1/Höhe der Anzeige
  welle: vec4f,    // Druckwelle beim Drop: Halbmesser, Breite, Stärke · Richtung des Zugs
  va: vec4f, vb: vec4f,   // Werte der Form A und B (Zahl der Arme, Zacken …)
  ka: vec4f, kb: vec4f,   // Anordnung der Form A und B: Art, Zahl, Größe, Tempo
  pin: vec4f,      // Pinsel: Korn, Strichlänge, Perlen, Art des Kicks (0 Beule, 1 Dreher, 2 Stauchung)
  mus: vec4f,      // Farbverteilung: Art, Stärke · Art der Hat-Funken (0 seitlich, 1 Fontäne, 2 Wirbel) · wie oft das 303-Band um die Mitte steht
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

// ===== Die Formen =====  r = vier feste Zufallszahlen des Teilchens · v = Werte des Kapitels (werden pro Show ausgelost, siehe WERTE in regie.js)
// Ergebnis: Ort, w = wie hell dieser Platz ist
fn fGalaxie(r: vec4f, v: vec4f) -> vec4f {   // v: Arme, Windung, Dicke, Welle in der Scheibe
  let arm = floor(r.x * v.x); let q = pow(r.y, 0.7); let rad = 0.06 + 1.75 * q;
  let s = (r.z + fract(r.x * 97.0) - 1.0); let st = s * s * s * 1.6;
  let a = arm * TAU / v.x + v.y * log(0.35 + rad) + st / (0.25 + rad) - U.zeit.z * 0.12;
  let dick = (r.w - 0.5) * (0.5 * exp(-2.2 * rad) + 0.05 + 0.30 * v.z);
  let g = klang(q * 30.0, U.zeit.x - rad * 0.12);
  return vec4f(cos(a) * rad, dick + 0.10 * g * sin(a * 2.0 + U.takt.x * 0.785) + v.w * rad * sin(a + U.zeit.z * 0.3), sin(a) * rad, 0.35 + 1.1 * exp(-2.5 * rad) + 0.9 * g);
}
fn fKugel(r: vec4f, v: vec4f) -> vec4f {   // v: Ringe, Körper (1 Oktaeder, 2 Kugel, 7 Würfel), Höhe der Wellen, Wiederholungen
  let n = v.x; let k = floor(r.x * n); let z = sin(((k + 0.5) / n - 0.5) * PI); let a = r.y * TAU; let q = sqrt(max(0.0, 1.0 - z * z));
  if (r.z > 0.84) { let d = normalize(vec3f(r.x, r.y, fract(r.z * 57.0)) * 2.0 - 1.0001); let w = klang(2.0, U.zeit.x); return vec4f(d * (0.20 + 0.16 * r.w + 0.22 * w * w), 0.9 + 1.2 * w); }   // Kern: atmet mit dem Bass
  // Jeder Breitenkreis zeigt das Klangbild, von der Mitte zu den Polen immer etwas später: die Wellen laufen über die Kugel
  let m = abs(fract(a / TAU * v.w + 0.04 * k + U.zeit.z * 0.02) * 2.0 - 1.0); let g = klang(1.0 + m * 29.0, U.zeit.x - abs(z) * 0.30); let g3 = g * g * g;
  let d = vec3f(cos(a) * q, z, sin(a) * q); let e = abs(d) + 0.0001; let ecke = pow(pow(e.x, v.y) + pow(e.y, v.y) + pow(e.z, v.y), -1.0 / v.y) * pow(3.0, 0.5 / v.y - 0.25);
  return vec4f(d * ecke * (1.0 + v.z * g3 * q) + vec3f(0.0, (r.w - 0.5) * 0.010, 0.0), 0.07 + 3.4 * g3);
}
fn fKnoten(r: vec4f, v: vec4f) -> vec4f {   // v: Umläufe p und q, Strähnen, Dicke
  let n = v.z; let k = floor(r.y * n); let a = (r.x + U.zeit.z * 0.006) * TAU;
  let c = vec3f((2.0 + cos(v.y * a)) * cos(v.x * a), (2.0 + cos(v.y * a)) * sin(v.x * a), 1.2 * sin(v.y * a)) * 0.40;
  let a2 = a + 0.01; let c2 = vec3f((2.0 + cos(v.y * a2)) * cos(v.x * a2), (2.0 + cos(v.y * a2)) * sin(v.x * a2), 1.2 * sin(v.y * a2)) * 0.40;
  let d = normalize(c2 - c); let n1 = normalize(cross(d, vec3f(0.13, 0.27, 0.95))); let n2 = cross(d, n1);
  let g = klang(r.x * 62.0 % 31.0, U.zeit.x - 0.05 * k); let w = k / n * TAU + a * 7.0 + U.takt.x * 0.3927;
  let ro = v.w + 0.11 * g + 0.05 * U.m1.y; let fein = (r.z - 0.5) * 0.02;
  return vec4f(c + (n1 * cos(w) + n2 * sin(w)) * (ro + fein), 0.35 + 1.5 * g);
}
// Tunnel: die Ringe sind die nächsten Sechzehntel des Tracks. Jeder erreicht dich genau dann, wenn du ihn hörst.
fn tunnelMitte(z: f32) -> vec2f { let x = z * 0.42 + U.zeit.z * 0.21; return vec2f(sin(x) * 0.55, cos(x * 0.77) * 0.42) * min(1.0, z * z * 0.10); }
fn fTunnel(r: vec4f, v: vec4f) -> vec4f {   // v: Ecken (0 = rund), Drehung von Ring zu Ring, Tiefe der Wellen, Wiederholungen
  let n = 64.0; let st = U.takt.x * 4.0; let vor = fract((floor(r.x * n) - st) / n) * n; let z = vor * 0.17;
  let schritt = round(st + vor); let t = U.zeit.x + vor * U.takt.w * 0.25;
  let a0 = r.y * TAU; let m = abs(fract(r.y * v.w) * 2.0 - 1.0); var ecke = 1.0;
  if (v.x > 2.5) { let b = TAU / v.x; ecke = mix(1.0, cos(b * 0.5), 0.55) / cos((fract(a0 / b) - 0.5) * b) * 1.06; }
  let g = klang(1.0 + m * 28.0, t); let eins = 1.0 - step(0.5, schritt % 16.0); let schlag = 1.0 - step(0.5, schritt % 4.0);
  let rad = (1.05 - v.z * g * g + 0.02 * (r.z - 0.5)) * ecke; let c = tunnelMitte(z); let a = a0 + v.y * (schritt % 512.0);
  return vec4f(c.x + cos(a) * rad, c.y + sin(a) * rad * U.trk.z, 1.2 - z, (0.18 + 1.1 * g * g) * (0.55 + 1.3 * schlag + 2.2 * eins) * (1.0 - smoothstep(5.0, 11.0, z)));
}
fn fGitter(r: vec4f, v: vec4f) -> vec4f {   // v: Linien je Richtung, Verdrehung, Wölbung (0 Würfel, 1 Kugel), Wellenzahl
  let n = v.x; let ax = floor(r.x * 3.0); let u = fract(r.x * 3.0) * 2.0 - 1.0;
  let b = floor(r.y * n) / (n - 1.0) * 2.0 - 1.0; let c = floor(r.z * n) / (n - 1.0) * 2.0 - 1.0;
  var p = vec3f(u, b, c); if (ax == 1.0) { p = vec3f(b, u, c); } else if (ax == 2.0) { p = vec3f(b, c, u); }
  let d = length(p); let w = sin(d * v.w - U.takt.x * PI) * 0.5 + 0.5;
  let g = klang(d / 1.75 * 30.0, U.zeit.x - d * 0.1);
  let id = floor(r.y * n) * 7.0 + floor(r.z * n) * 13.0 + ax * 31.0; let lauf = fract(u * 0.5 + 0.5 - U.takt.x * 0.25 + fract(id * 0.618));
  p = mix(p, p / max(d, 0.001) * max(abs(p.x), max(abs(p.y), abs(p.z))) * 1.3, v.z); let dx = rot2(v.y * p.y * (1.0 + 0.4 * sin(U.takt.x * 0.0982))) * vec2f(p.x, p.z); p = vec3f(dx.x, p.y, dx.y);
  p *= 0.98 + 0.13 * g + 0.10 * w * U.m1.x;
  return vec4f(p + (vec3f(r.w, fract(r.w * 17.0), fract(r.w * 31.0)) - 0.5) * 0.006, (0.16 + 1.8 * exp(-lauf * 9.0) + 1.1 * g * g) * min(1.0, 7.0 / n));
}
// Verschlungene Kreise (Hopf-Faserung, mit p/q auch verknotet): dreht sich in der vierten Dimension, darum stülpt sie sich ständig um
fn fHopf(r: vec4f, v: vec4f) -> vec4f {   // v: Schalen, Fasern, p, q
  let k = floor(r.x * v.x); let eta = mix(0.15, 0.86, (k + 0.5) / v.x) * PI * 0.5 + 0.10 * sin(U.zeit.z * 0.21); let f = floor(r.y * v.y) / v.y * TAU / v.w; let s = r.z * TAU;
  var q = vec4f(cos(eta) * cos(v.z * s + f), cos(eta) * sin(v.z * s + f), sin(eta) * cos(v.w * s), sin(eta) * sin(v.w * s));
  let a = U.zeit.z * 0.23 + U.takt.x * 0.0982; let b = U.zeit.z * 0.17; let xw = rot2(a) * vec2f(q.x, q.w); let yz = rot2(b) * vec2f(q.y, q.z);
  q = vec4f(xw.x, yz.x, yz.y, xw.y); var p = q.xyz / (1.18 - q.w); let l = length(p); p *= 1.35 * tanh(l * 0.75) / max(l, 0.001);
  let g = klang(k / v.x * 28.0 + 2.0, U.zeit.x - 0.03 * k); let lauf = fract(r.z * v.w - U.takt.x * 0.125 + f);
  return vec4f(p * (1.0 + 0.05 * g) + (r.w - 0.5) * 0.008, 0.22 + 1.2 * g * g + 1.3 * exp(-lauf * 7.0));
}
// Landschaft: jede Linie ist ein Schlag des Tracks. Vorne ist jetzt, am Horizont ist in 16 Takten. Ein Drop kommt als Gebirge auf dich zu.
fn fLand(r: vec4f, v: vec4f) -> vec4f {   // v: Berge (0 in der Mitte, 1 am Rand), Krümmung des Bodens, Himmel (1 = Spiegelbild oben), Schlangenlinie
  let n = 64.0; let vor = fract((floor(r.x * n) - U.takt.x) / n) * n; let x = (r.y * 2.0 - 1.0); let ax = abs(x); let lage = mix(ax, 1.0 - ax, v.x);
  let t = U.zeit.x + (vor + 0.10) * U.takt.w; let g = 0.5 * (klang(1.0 + lage * 30.0, t) + klang(1.0 + lage * 30.0, t + 0.5 * U.takt.w));
  let welle = 0.06 * sin(x * 9.0 + vor * 0.7 + U.zeit.z * 0.5); let z = vor * 0.19; let breit = 2.1 + z * 0.16;
  let eins = 1.0 - step(0.5, round(U.takt.x + vor) % 4.0); let oben = step(0.5, v.z) * step(0.55, r.w);
  var y = -0.80 + (1.55 * g * g + welle) * (0.30 + 0.70 * smoothstep(0.0, 0.25, 1.0 - ax)) + v.y * z * z * 0.014; y = mix(y, 0.95 - 0.55 * (y + 0.80), oben);
  return vec4f(x * breit + v.w * sin(z * 0.45 + U.zeit.z * 0.13) * min(1.0, z * 0.3), y, 1.5 - z, (0.30 + 2.4 * g * g) * (0.75 + 1.3 * eins) * (1.0 - smoothstep(8.0, 12.5, z)) * (1.0 - 0.35 * oben));
}
fn fAuge(r: vec4f, v: vec4f) -> vec4f {   // v: Fasern, Pupille (1 rund … 0.2 Schlitz), Welligkeit, Zacken
  let n = v.x; let id = floor(r.x * n); let sd = fract(id * 0.61803); let wi = id / n * TAU; let auf = (0.30 + 0.16 * U.m1.y + 0.10 * U.m1.x) * (1.0 - 0.72 * U.m4.y);
  let pup = auf * (1.0 + 0.22 * step(2.5, v.w) * cos(wi * v.w)) / sqrt(cos(wi) * cos(wi) / (v.y * v.y) + sin(wi) * sin(wi) * mix(0.42, 1.0, v.y));
  let q = pow(r.y, 0.85); let rand = step(0.86, r.z); let g = klang(2.0 + 28.0 * abs(fract(id / n * 2.0) * 2.0 - 1.0), U.zeit.x - q * 0.18);
  let rad = mix(mix(pup, 1.04 - 0.16 * sd, q), 1.10 + 0.05 * g + 0.03 * (r.w - 0.5), rand);
  let a = wi + v.z * sin(rad * (9.0 + 8.0 * sd) + sd * 40.0 + U.zeit.z * 0.35) + 0.012 * (r.w - 0.5) + rand * r.w * TAU + 0.10 * g * (1.0 - q);
  let hell = mix(0.22 + 1.5 * exp(-6.0 * q) + 1.4 * g * g * (1.0 - 0.4 * q), 0.30 + 0.9 * g, rand);
  return vec4f(cos(a) * rad, sin(a) * rad, 0.24 * rad * rad - 0.12 + 0.10 * g * (1.0 - q), hell);
}
fn fHelix(r: vec4f, v: vec4f) -> vec4f {   // v: Stränge, Steigung, Taille (+ Sanduhr, - Spindel), Anteil Sprossen
  let h = 2.3; let y = fract(r.x + U.takt.x * 0.0156) * 2.0 * h - h; let a = y * v.y + U.zeit.z * 0.35; let g = klang(abs(y) / h * 29.0, U.zeit.x - abs(y) * 0.08);
  let taille = 1.0 + v.z * (y * y / (h * h) * 1.6 - 0.5); let rad = (0.52 + 0.34 * g * g) * taille; let j = floor(r.y * v.x); let seite = j / v.x * TAU;
  if (r.z > 1.0 - v.w) { let s = floor((y + h) * 5.0) / 5.0 - h; let as1 = s * v.y + U.zeit.z * 0.35 + seite; let d = fract(r.y * v.x); let gl = klang(fract(s * 1.37) * 30.0, U.zeit.x); return vec4f(cos(as1) * rad * d, s + 0.10, sin(as1) * rad * d, 0.14 + 1.6 * gl * gl); }
  let w = fract(r.y * v.x) * TAU; let fein = 0.035 + 0.05 * g;
  return vec4f(cos(a + seite) * rad + cos(w) * fein, y + sin(w) * fein, sin(a + seite) * rad + cos(w * 2.0) * fein, 0.35 + 1.4 * g);
}
// Blume: die 303 der letzten 24 Takte. Ein Blatt-Ring = ein Takt. Geht der Filter auf, geht die Blume auf.
fn fBlume(r: vec4f, v: vec4f) -> vec4f {   // v: Blätter, Tiefe von Ring zu Ring, Drall, Öffnung
  let n = 24.0; let k = floor(r.x * n); let s = r.y; let alt = k + fract(U.takt.z - fract(s * v.x)); let t = U.zeit.x - alt * 4.0 * U.takt.w;
  let a4 = nach(t, 0u); let g = klang(10.0 + 12.0 * a4.w, t); let rad = (0.34 + v.w * a4.w * sqrt(a4.z) + 0.34 * g * g) * (1.0 + 0.012 * k); let a = s * TAU + v.z * alt;
  let z = -12.0 * v.y * (1.0 - k / 12.0); let ok = step(0.0, t);
  return vec4f(cos(a) * rad, sin(a) * rad, z + 0.004 * (r.z - 0.5), ok * (0.14 + 1.7 * a4.z * a4.z + 0.5 * g) * (1.0 - 0.75 * k / n) * (1.0 + 2.5 * exp(-alt * 9.0)));
}
// Kristall: gestapelte Scheiben aus einer einzigen Formel (Superformel): Sterne, Blüten, Zahnräder. Jede Scheibe ist ein Tonbereich.
fn zacke(a: f32, m: f32, e: f32) -> f32 { let x = a * m * 0.25; return 1.0 / ((pow(abs(cos(x)) + 0.0001, e) + pow(abs(sin(x)) + 0.0001, e)) * max(1.0, exp2(e * 0.5 - 1.0))); }
fn fKristall(r: vec4f, v: vec4f) -> vec4f {   // v: Zacken, Schärfe (unter 2 Stern, darüber Blüte), Umriss (1 Doppelkegel, 2 Kugel, 4 Säule), Drall von Scheibe zu Scheibe
  let nb = 17.0; let ph = ((floor(r.y * nb) + 0.5) / nb - 0.5) * PI * 0.96; let th = r.x * TAU; let hoch = abs(ph) / (0.5 * PI);
  let g = klang(1.0 + 29.0 * hoch, U.zeit.x - hoch * 0.10); let a = zacke(th, v.x, v.y * (1.0 + 0.10 * sin(U.takt.x * 0.0982))); let b = zacke(ph, 4.0, v.z); let s = 1.28 * (1.0 + 0.26 * g * g);
  let w = th + v.w * ph * (1.0 + 0.5 * sin(U.takt.x * 0.0491)); let fein = (vec3f(r.z, r.w, fract(r.z * 31.0)) - 0.5) * 0.012;
  return vec4f(vec3f(a * cos(w) * b * cos(ph), b * sin(ph) * 0.95, a * sin(w) * b * cos(ph)) * s + fein, 0.24 + 0.9 * pow(a, 8.0) * (0.4 + g) + 1.7 * g * g * g);
}
// Fraktal: jeder Punkt springt neunmal in eine verkleinerte, gedrehte Kopie des Ganzen. Jeder Arm hört auf seinen eigenen Tonbereich.
fn fFraktal(r: vec4f, v: vec4f) -> vec4f {   // v: Arme (+0.5 = mit Mitte), Verkleinerung, Drall, Kippung
  let n = floor(v.x); let mitte = step(0.25, v.x - n); let nn = n + mitte; var x = r.x; var y = r.y; var p = (vec3f(r.z, r.w, fract(r.z * 91.7)) - 0.5) * 0.6; var k1 = 0.0; var k2 = 0.0;
  let dr = rot2(v.z + 0.16 * sin(U.takt.x * 0.0491) + 0.05 * U.m1.x); let ki = rot2(v.w * (1.0 + 0.3 * sin(U.zeit.z * 0.11)));
  for (var i = 0; i < 9; i++) {
    var k: f32; if (i < 4) { x *= nn; k = floor(x); x = fract(x); } else { y *= nn; k = floor(y); y = fract(y); }
    let q = dr * p.xy * v.y; let kz = ki * vec2f(q.y, p.z * v.y); p = vec3f(q.x, kz.x, kz.y); k2 = k1; k1 = k;
    if (k < n) { let w = rot2(k / n * TAU) * vec2f(p.x + 1.0 - v.y, p.y); p = vec3f(w, p.z); }
  }
  let l = length(p); let g = klang(abs(fract((k2 + 0.5) / nn + k1 * 0.5) * 2.0 - 1.0) * 29.0 + 1.0, U.zeit.x - l * 0.30);
  return vec4f(p * (1.34 + 0.16 * g * g), 0.30 + 1.1 * g * g * g + 0.5 * exp(-7.0 * abs(l - fract(U.takt.x * 0.25) * 1.4)));
}
// Seide: ein Tuch aus Fäden, dreimal durch dieselbe Formel gefaltet. Steht immer mehrfach um die Mitte, sonst hinge es schief im Bild
fn fSeide(r: vec4f, v: vec4f) -> vec4f {   // v: vier Falt-Zahlen
  let fad = (floor(r.x * 26.0) + 0.5) / 26.0; var p = (vec2f(fad, r.y) * 2.0 - 1.0) * 1.15; var z = 0.0;
  let w = v + vec4f(sin(U.takt.x * 0.0245), cos(U.takt.x * 0.0196), sin(U.takt.x * 0.0164 + 1.0), cos(U.takt.x * 0.0291 + 2.0)) * 0.09; let g = klang(fad * 29.0 + 1.0, U.zeit.x - r.y * 0.25);
  for (var i = 0; i < 3; i++) { let q = vec2f(sin(w.x * p.y) + w.z * cos(w.x * p.x), sin(w.y * p.x) + w.w * cos(w.y * p.y)); z = 0.45 * z + 0.62 * sin(p.x * 1.3 - p.y * 0.9 + f32(i)); p = q / vec2f(1.0 + 0.45 * abs(w.z), 1.0 + 0.45 * abs(w.w)); }
  return vec4f(vec3f(p * 0.98, z * 0.85) * (1.0 + 0.16 * g * g) + (r.z - 0.5) * 0.008, 0.22 + 1.5 * g * g * g + 0.9 * exp(-40.0 * abs(r.y - fract(U.takt.x * 0.25 + fad * 3.0))));
}
// Klangfigur: Sand auf einer schwingenden Platte. Er sammelt sich dort, wo sie still steht (Chladni 1787). Jeder Kick wirft ihn hoch.
fn platte(p: vec2f, v: vec4f) -> f32 {
  if (v.z < 0.5) { let a = (p + 1.0) * 0.5 * PI; return cos(v.x * a.x) * cos(v.y * a.y) + v.w * cos(v.y * a.x) * cos(v.x * a.y); }
  let l = length(p); let w = atan2(p.y, p.x); return cos(v.x * w) * sin(v.y * PI * l + 0.3) + v.w * cos(v.y * 0.5 * PI * l + 0.6 * f32(i32(v.x) % 3));
}
fn fKlang(r: vec4f, v: vec4f) -> vec4f {   // v: Wellen quer, Wellen längs, Platte (0 eckig, 1 rund), Mischung. Wechselt alle 4 Takte
  let wurf = U.m1.y * (0.25 + 0.75 * r.z * r.z); var p0 = r.xy * 2.0 - 1.0; if (v.z > 0.5) { let w = r.x * TAU; let l = sqrt(r.y); p0 = vec2f(cos(w), sin(w)) * l; } var p = p0;
  for (var i = 0; i < 4; i++) { let f = platte(p, v); let gr = vec2f(platte(p + vec2f(0.004, 0.0), v) - f, platte(p + vec2f(0.0, 0.004), v) - f) / 0.004; var s = f * gr / (dot(gr, gr) + 0.4); let l = length(s); if (l > 0.12) { s *= 0.12 / l; } p -= s; }
  let rest = platte(p, v); let g = klang(length(p) / 1.3 * 29.0 + 1.0, U.zeit.x - length(p) * 0.12); let f0 = platte(p0, v); p = mix(p, p0, 0.16 * wurf);
  return vec4f(p.x * 1.22, 0.42 * wurf * r.w + 0.20 * f0 * g * g * r.z, p.y * 1.22, (0.10 + 1.1 * exp(-rest * rest * 60.0)) * (0.45 + 1.7 * g * g) + 0.5 * wurf);
}
// Sonnenblume: jeder Samen sitzt einen festen Winkel weiter. Der Klang läuft von der Mitte nach außen und treibt die Samen hoch.
fn fSonne(r: vec4f, v: vec4f) -> vec4f {   // v: Winkel von Samen zu Samen, Wölbung, Zahl der Samen, Stiele (Anteil)
  let n = v.z; let k = floor(r.x * n); let q = sqrt((k + 0.5) / n); let a = k * (v.x + 0.00035 * sin(U.takt.x * 0.0491)) + U.zeit.z * 0.05; let rad = 1.38 * q;
  let g = klang(q * 29.0 + 1.0, U.zeit.x - q * 0.35); let hoch = v.y * (1.0 - 1.7 * q * q) + 0.50 * g * g; let b = r.y * TAU; let gr = (0.55 + 1.5 * g * g) * 0.9 / sqrt(n);
  if (r.z < v.w) { let s = fract(r.z / v.w * 7.0 + r.y); return vec4f(cos(a) * rad * mix(0.55, 1.0, s), mix(-0.25 + 0.5 * v.y * (1.0 - 1.7 * q * q), hoch, s), sin(a) * rad * mix(0.55, 1.0, s), (0.06 + 1.1 * g * g) * s); }
  return vec4f(cos(a) * rad + cos(b) * gr, hoch, sin(a) * rad + sin(b) * gr, 0.34 + 2.1 * g * g);
}
// Ringe: ein Kreisel aus Reifen, außen der Bass, innen die Höhen. Sie kippen nacheinander, auf jedem läuft ein Licht im Takt.
fn fRinge(r: vec4f, v: vec4f) -> vec4f {   // v: Reifen, Kippung, Versatz von Reif zu Reif, Zacken
  let n = v.x; let k = floor(r.x * n); let q = (k + 0.5) / n; let a = r.y * TAU; let g = klang((1.0 - q) * 28.0 + 1.0, U.zeit.x); let m = klang(1.0 + 29.0 * abs(fract(r.y * v.w) * 2.0 - 1.0), U.zeit.x - 0.04 * (n - k)); let m3 = m * m * m;
  let rad = mix(0.30, 1.34, q) * (1.0 + 0.06 * g * g + 0.10 * m3); let dn = (r.z + fract(r.z * 53.0) - 1.0) * (0.006 + 0.022 * g);
  let p = vec3f(cos(a) * rad, dn, sin(a) * rad); let ti = v.y * sin(k * v.z + U.takt.x * 0.0982); let t2 = v.y * 0.8 * cos(k * v.z * 0.7 + U.takt.x * 0.0736);
  let yz = rot2(ti) * p.yz; let xy = rot2(t2) * vec2f(p.x, yz.x); return vec4f(xy, yz.y, 0.26 + 0.6 * g * g + 2.2 * m3 + 0.9 * exp(-9.0 * fract(r.y - U.takt.x * 0.125 + k * 0.382)));
}
fn formen(id: f32, r: vec4f, v: vec4f) -> vec4f {
  var o = vec4f(0.0);
  switch (i32(id + 0.5)) {
    case 0: { o = fGalaxie(r, v); } case 1: { o = fKugel(r, v); } case 2: { o = fKnoten(r, v); } case 3: { o = fTunnel(r, v); }
    case 4: { o = fGitter(r, v); } case 5: { o = fHopf(r, v); } case 6: { o = fLand(r, v); } case 7: { o = fAuge(r, v); }
    case 8: { o = fHelix(r, v); } case 9: { o = fBlume(r, v); } case 10: { o = fKristall(r, v); } case 11: { o = fFraktal(r, v); }
    case 12: { o = fSeide(r, v); } case 13: { o = fKlang(r, v); } case 14: { o = fSonne(r, v); } default: { o = fRinge(r, v); }
  }
  return o;
}
fn fahrt(id: f32) -> f32 { if (abs(id - 3.0) < 0.5) { return 0.68 / U.takt.w; } if (abs(id - 6.0) < 0.5) { return 0.19 / U.takt.w; } return 0.0; }   // so schnell kommen Tunnel und Landschaft näher
fn straff(id: f32) -> f32 {   // feine Zeichnungen brauchen eine straffe Feder und wenig Strömung, sonst verwischen sie
  var o = 0.0;
  switch (i32(id + 0.5)) { case 3, 6: { o = 1.0; } case 11, 12, 15: { o = 0.90; } case 10, 13: { o = 0.75; } case 14: { o = 0.60; } case 4: { o = 0.45; } case 2, 5, 8: { o = 0.15; } default: {} }
  return o;
}
fn fest(id: f32) -> bool { return abs(id - 3.0) < 0.5 || abs(id - 6.0) < 0.5; }   // Tunnel und Landschaft stehen fest vor der Kamera, alles andere dreht sich
fn drehen(p0: vec3f) -> vec3f {
  var p = p0; let a = rot2(U.dreh.x) * vec2f(p.x, p.z); p = vec3f(a.x, p.y, a.y); let b = rot2(U.dreh.y) * p.yz; p = vec3f(p.x, b.x, b.y); let c = rot2(U.dreh.z) * p.xy; return vec3f(c.x, c.y, p.z);   // erst um die eigene Achse, dann kippen: eine Scheibe steht nie hochkant
}
// Anordnung: eine Form allein oder mehrere Kopien. k: Art, Zahl, Größe, Tempo
fn platz(id: f32, r: vec4f, v: vec4f, k: vec4f) -> vec4f {
  let f = formen(id, r, v); if (fest(id)) { return f; } var p = drehen(f.xyz); let art = i32(k.x + 0.5); if (art == 0) { return vec4f(p, f.w); }
  let nr = min(floor(fract(r.w * 61.7 + r.z * 13.3) * k.y), k.y - 1.0); let u = nr / k.y * TAU + U.zeit.z * k.w;
  switch (art) {
    case 1: { let q = rot2(u) * (p.xy * k.z + vec2f(1.40 - 1.15 * k.z, 0.0)); p = vec3f(q, p.z * k.z); }   // Kranz: Kopien im Kreis, alle schauen nach innen
    case 2: { let s = pow(k.z, nr); let q = rot2(nr * 0.9 + select(1.0, -1.0, nr % 2.0 > 0.5) * U.zeit.z * k.w) * p.xy * s; p = vec3f(q, p.z * s); }   // Schachtel: kleiner und gegenläufig ineinander
    case 3: { p = vec3f(rot2(u) * p.xy, p.z); }   // Stern: am selben Platz, um die Mitte verdreht
    case 4: { if (nr % 2.0 > 0.5) { p.x = -p.x; } if (nr > 1.5) { p.y = -p.y; } }   // Spiegel: zwei- oder vierfach
    default: { let d = (nr - (k.y - 1.0) * 0.5) * 1.95 * k.z; if (nr % 2.0 > 0.5) { p = vec3f(-p.x, p.y, p.z); } p *= k.z; if (U.bild.x < 1.0) { p.y += d; } else { p.x += d; } }   // Turm: über die lange Seite des Schirms
  }
  return vec4f(p, f.w);
}

@compute @workgroup_size(64) fn rechnen(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x; if (i >= u32(U.bild.w)) { return; }
  let r = h4(i); let rolle = i & 15u; let dt = U.zeit.y; let roh = T[i]; var q: Punkt; q.p = roh.a.xyz; q.hell = roh.a.w; q.v = roh.b.xyz; q.ton = roh.b.w; let neu = q.ton < 0.0;
  if (rolle < 11u) {
    // Körper
    let m0 = U.form.z * 1.6 - r.w * 0.6; let m = smoothstep(0.0, 1.0, m0); var ziel = vec4f(0.0);
    for (var j = 0; j < 2; j++) { let an = select(1.0 - m, m, j == 1); if (an > 0.0) { ziel += an * platz(select(U.form.x, U.form.y, j == 1), r, select(U.va, U.vb, j == 1), select(U.ka, U.kb, j == 1)); } }   // nur beim Umbau werden beide Formen gerechnet
    let um = 4.0 * m * (1.0 - m); let zu = U.dreh.w; ziel = vec4f(ziel.xyz * zu, ziel.w * mix(1.0, 0.30, sat((1.0 - zu) * 1.5)));
    let locker = 0.55 + 0.9 * fract(r.w * 7.3);
    let zv = vec3f(0.0, 0.0, mix(fahrt(U.form.x), fahrt(U.form.y), sat(m)) * zu);
    if (m >= 1.0 && U.m4.z > 3.0 && distance(ziel.xyz, q.p) > 3.0) { q.p = ziel.xyz; q.v = zv; q.hell = 0.0; }   // hinten wieder einsteigen, statt quer durchs Bild zu fliegen
    let fe = mix(straff(U.form.x), straff(U.form.y), sat(m));
    var a = (ziel.xyz - q.p) * (U.dyn.x * mix(locker, 1.0, fe) + 45.0 * fe) - (q.v - zv) * (U.dyn.y + 6.0 * fe);
    a += strom(q.p * U.dyn.w, U.zeit.z) * (U.dyn.z * (0.12 + 1.9 * r.z * r.z * r.z * r.z) * (1.0 - 0.92 * fe) + 5.0 * um);
    // Kick: eine Druckwelle läuft von der Mitte nach außen durch den Körper
    var stoss = 0.0; let l = max(length(q.p), 0.02); let hin = q.p / l;
    for (var k = 0; k < 4; k++) { let kk = U.kicks[k]; let w = (l - kk.x * 5.2) / 0.22; stoss += kk.y * exp(-w * w) * exp(-kk.x * 3.2); }
    a += hin * stoss * 26.0;
    // Drop: alles fliegt auseinander
    let dr = U.m4.z; if (dr < 0.12) { a += (hin + 0.5 * (vec3f(r.x, r.y, r.z) - 0.5)) * U.m4.w * 95.0 * (0.3 + r.w); }
    q.v += a * dt; let vl = length(q.v); if (vl > 9.0) { q.v *= 9.0 / vl; } q.p += q.v * dt;
    q.hell = mix(q.hell, ziel.w * (1.0 + 2.6 * stoss) + 0.35 * um, 0.35); var mu = 0.0; let ma = i32(U.mus.x + 0.5);   // wo auf der Form welche Farbe sitzt
    if (ma == 1) { mu = l - 0.8; } else if (ma == 2) { mu = 0.5 * sin(atan2(q.p.y, q.p.x) * 3.0 + U.zeit.z * 0.4); } else if (ma == 3) { mu = q.p.y * 0.5; } else if (ma == 4) { mu = r.x - 0.5; }
    q.ton = sat(0.25 + 0.30 * ziel.w + 0.5 * stoss + 0.05 * vl + U.mus.y * mu);
    if (neu) { q.p = ziel.xyz * (0.2 + 2.0 * r.w); q.v = vec3f(0.0); q.ton = 0.0; }
  } else if (rolle < 14u) {
    // 303-Band: als Ring (einmal herum = ein Takt) oder als Schlange, die vorausfliegt
    var ziel: vec3f; var h: f32; let s = r.x; let bn = max(1.0, U.mus.w); let bk = min(floor(r.w * bn), bn - 1.0); let dn = (r.y + fract(r.y * 53.0) - 1.0); let w = r.z * TAU;
    if (U.band.x < -0.5) { ziel = q.p; h = 0.0; }   // dieses Kapitel hat kein Band
    else if (U.band.x > 3.5) {   // Spule: wickelt sich um die lange Achse des Schirms, die jüngsten Töne in der Mitte
      let u = s * 2.0 - 1.0; let alt = abs(u) * 2.0; let t = U.zeit.x - alt * 4.0 * U.takt.w; let a4 = nach(t, 0u); let b4 = nach(t, 1u); let d = U.band.w * (0.4 + 2.2 * b4.x * abs(dn)) * dn;
      let a = u * 11.0 + U.takt.x * 0.19635 + bk / bn * TAU; let rad = 0.62 + 0.75 * (a4.w - 0.40) * smoothstep(0.02, 0.2, a4.z) + d; let x = u * 2.9;
      ziel = select(vec3f(x, cos(a) * rad, sin(a) * rad), vec3f(cos(a) * rad, x, sin(a) * rad), U.bild.x < 1.0); h = a4.z * (0.45 + 2.0 * exp(-alt * 4.0)) * (1.0 - 0.6 * abs(u)) * (0.65 + 0.35 * sin(a)) * sqrt(bn);
    } else if (U.band.x > 2.5) {   // Flügel: die letzten anderthalb Takte laufen von der Mitte zu beiden Enden des Schirms
      let u = s * 2.0 - 1.0; let alt = abs(u) * 1.5; let t = U.zeit.x - alt * 4.0 * U.takt.w; let a4 = nach(t, 0u); let b4 = nach(t, 1u); let d = U.band.w * (0.4 + 2.2 * b4.x * abs(dn)) * dn;
      let x = u * 2.9; let y = sign(u) * 1.1 * (a4.w - 0.40) * smoothstep(0.02, 0.2, a4.z) * smoothstep(0.0, 0.25, abs(u)) + sin(w) * d + 0.05 * sin(x * 2.0 + U.zeit.z * 0.7); let zz = 0.35 * cos(x * 1.1 + U.zeit.z * 0.3) + cos(w) * d;
      ziel = select(vec3f(x, y, zz), vec3f(y, x, zz), U.bild.x < 1.0); ziel = vec3f(rot2(bk / bn * PI) * ziel.xy, ziel.z); h = a4.z * (0.5 + 2.6 * exp(-alt * 5.0)) * (1.0 - 0.6 * abs(u)) * sqrt(bn);
    } else if (U.band.x > 1.5) {   // Spirale: jede Note wird in der Mitte geboren und wandert in 5 Takten nach außen
      let alt = s * 5.0; let t = U.zeit.x - alt * 4.0 * U.takt.w; let a4 = nach(t, 0u); let b4 = nach(t, 1u); let a = (U.takt.z - alt + bk / bn) * TAU - 0.5 * PI; let d = U.band.w * (0.4 + 2.2 * b4.x * abs(dn)) * dn;
      let rad = 0.14 + 0.27 * alt + 0.34 * (a4.w - 0.40) * smoothstep(0.02, 0.2, a4.z) + d; ziel = vec3f(cos(a) * rad, sin(a) * rad, 0.5 - 0.22 * alt + sin(w) * d);
      let ky = rot2(0.45 * sin(U.zeit.z * 0.23)) * ziel.yz; ziel = vec3f(ziel.x, ky.x, ky.y); h = a4.z * (0.75 * exp(-alt * 0.45) + 2.6 * exp(-alt * 14.0)) * sqrt(bn);
    } else if (U.band.x < 0.5) {
      let alt = select(fract(U.takt.z - s), abs(fract(s * bn) * 2.0 - 1.0), bn > 1.5); let t = U.zeit.x - alt * 4.0 * U.takt.w; let a4 = 0.25 * (nach(t - 0.035, 0u) + 2.0 * nach(t, 0u) + nach(min(t + 0.035, U.zeit.x), 0u)); let b4 = nach(t, 1u); let a = s * TAU - 0.5 * PI;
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
    let fa = i32(U.mus.z + 0.5); let lauf = 1.0 - exp(-e.x * 7.0); q.v = dir * (0.5 + 2.2 * u.w) * exp(-e.x * 7.0) * 1.6; q.p = dir * (0.92 + 0.25 * u.x + (0.25 + 0.55 * u.w) * lauf);
    if (fa == 1) { let d = normalize(vec3f(seite * 0.9 + cos(a) * 0.35, 1.5, sin(a) * 0.5)); let x = lauf * (1.2 + 1.5 * u.w); q.p = vec3f(seite * 0.35, -1.25, 0.2) + d * x - vec3f(0.0, 4.5 * e.x * e.x, 0.0); q.v = d * 2.4 * exp(-e.x * 5.0) - vec3f(0.0, 9.0 * e.x, 0.0); }
    else if (fa == 2) { let w2 = a + seite * lauf * 1.6; let l2 = 1.05 + 0.5 * u.x + 0.35 * lauf; q.p = vec3f(cos(w2) * l2, sin(w2) * l2, hoehe * 0.4); q.v = vec3f(-sin(w2), cos(w2), 0.0) * seite * 2.2 * exp(-e.x * 7.0); }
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
  if (q.ton < 3.5) { let f = beule(length(q.p)); q.hell *= 1.0 + 5.0 * f; if (U.pin.w > 1.5) { q.p *= vec3f(1.0 - 0.75 * f, 1.0 + 1.9 * f, 1.0 - 0.75 * f); } else if (U.pin.w > 0.5) { q.p = vec3f(rot2(f * 2.3) * q.p.xy, q.p.z) * (1.0 + 0.45 * f); } else { q.p *= 1.0 + f; } }
  let cp = U.vp * vec4f(q.p, 1.0); let w = cp.w;
  if (w < 0.06 || q.hell < 0.004) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  // Farbe nach Aufgabe
  var c: vec3f; var gr = 1.0; var hell = q.hell;
  if (q.ton < 1.5) { let x = q.ton; c = mix(mix(U.f0.rgb, U.f1.rgb, smoothstep(0.10, 0.55, x)), U.f2.rgb, smoothstep(0.55, 1.0, x)); gr = (0.75 + 0.5 * r.x) * U.pin.x + U.pin.z * 3.2 * step(0.985, r.y) * r.z; }
  else if (q.ton < 3.5) { c = mix(U.f3.rgb, vec3f(1.0), 0.55 * sat((q.ton - 2.45) * 2.2)); gr = 0.9; hell *= 1.5; }
  else if (q.ton < 5.5) { c = mix(U.f2.rgb, vec3f(1.0), 0.6); gr = 0.7 + 0.5 * r.y; }
  else { c = mix(U.f0.rgb, U.f1.rgb, 0.5) ; gr = 0.9 + 1.4 * r.z * r.z; }
  // Größe auf dem Bild: nah = groß; außerhalb der Schärfe wird der Punkt zur weichen Scheibe
  let px = U.res.y * 0.5 * U.kamR.w; var s = U.bild.z * gr * px / w; let un = abs(1.0 / w - 1.0 / U.kamU.w) * U.kamP.w * px; let g0 = max(s, 0.55); let g1 = min(sqrt(g0 * g0 + un * un), 22.0);
  // Bewegung zieht den Punkt zum Strich
  let cq = U.vp * vec4f(q.p - q.v * 0.014 * U.pin.y, 1.0); var d = (cp.xy / w - cq.xy / max(cq.w, 0.06)) * U.res.xy * 0.5; let dl = min(length(d), 60.0); let n = select(vec2f(1.0, 0.0), d / max(length(d), 0.0001), dl > 0.3);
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
  let q = rot2(U.ink.y) * p / U.ink.x + f * U.ink.z - U.ink3.x * vec2f(cos(U.welle.w), sin(U.welle.w)); let suv = q / asp + 0.5;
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
