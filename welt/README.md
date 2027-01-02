# Neue Welt (Testseite)

Seite: https://inkognito420.github.io/new-milkdrop-/welt/ · eigener Ordner, New Milkdrop selbst ist davon unberührt.

**Idee:** Drehbuch statt Diashow. Der Track wird einmal ganz gehört, daraus entsteht ein Drehbuch (Kapitel mit Form, Farbe, Spur). Eine Welt aus Teilchen spielt es ab und baut sich an den Abschnitten um, statt zwischen fertigen Bildern umzuschalten.

**Warum es sie gibt:** Emmo fragte am 01.01.2027, was am Visualizer Quatsch ist und ob es ein moderneres Konzept gibt. Ergebnis: Das Ohr ist stark, der alte Grafik-Motor (Butterchurn, WebGL) nutzt es kaum. Sein iPhone kann WebGPU (Würfel-Test bestanden). Abmachung: Diese eine Welt muss gegen seine Lieblings-Sterne gewinnen. Nur dann ziehen Baukasten und Generator hierher um.

## Dateien (Reihenfolge wie geladen)
| Datei | Aufgabe |
|---|---|
| `huelle.js` | Protokoll und die paar Namen, die das Ohr aus der alten App erwartet |
| `../js/analyse.js`, `08b`, `14`, `14b` | das Ohr von New Milkdrop, unverändert geliehen |
| `ohr.js` | hört den Track einmal durch und schreibt alles mit: 60 Mal pro Sekunde Kick, 303, Hats, Flächen; 30 Mal das Klangbild in 32 Bändern; jeden Kick und Hat. Zieht Raster, Takt-Eins und Drops nach. Datenbank `nmd-welt` |
| `regie.js` | Drehbuch und die Werte für jedes Bild. Reine Rechnung, läuft auch in Node. Hier stehen Farben, Kamera, Benehmen je Abschnitt, Spur-Stile |
| `kern.js` | die Programme für den Grafikchip (WGSL): zehn Formen, Bewegung, Malen, Spur, Leuchten, Zusammenbau |
| `motor.js` | WebGPU-Gerüst: Speicher, Zwischenbilder, Ablauf eines Bildes |
| `start.js`, `index.html` | Bedienung, Ton (nur ein `<audio>`), Uhr, Qualitäts-Automatik, Protokoll |

## So läuft ein Bild
`REGIE.bild(...)` liefert alle Werte → Teilchen bewegen → Teilchen malen → Spur (letztes Bild gezoomt, gedreht, verströmt, geätzt) → Leuchten → Zusammenbau mit Druckwelle und Filmkurve.
- **Aufgaben der Teilchen** (`rolle = i & 15`): 0–10 Körper, 11–13 303-Band, 14 Hat-Funken, 15 Staub.
- **Kick** wirkt erst beim Malen (`beule`) und damit sofort; die Feder allein käme zu spät.
- **Tunnel und Landschaft** zeigen die Zukunft: die nächsten 64 Sechzehntel bzw. 64 Schläge. Die **Blume** zeigt die letzten 24 Takte der 303.
- **Drop:** letzter Schlag Implosion und dunkel, dann Blitz und Druckwelle, nach etwa 1 Takt steht die neue Form.

## Regeln
- Jede Änderung an einer Datei: `?v=` in `index.html` hochzählen (der Offline-Speicher von New Milkdrop liefert sonst die alte). Neuer Build der App: `?b=` der vier geliehenen Dateien mitziehen. `test/welt.test.js` prüft beides.
- Ändert sich, was `ohr.js` aufschreibt: `V` hochzählen.
- Gespeichert wird nur `nmd:welt-bt` (Bluetooth-Versatz) und die Datenbank `nmd-welt`.
- Keine Schalter. Kein Pausieren der Automatik. Blitze mäßig (ein Blitz pro Drop).
- WGSL vorsichtig schreiben, Safari ist streng: nur `vec4f` in Speicher-Strukturen, kein `smoothstep` mit vertauschten Grenzen, `textureSampleLevel` statt `textureSample`.

## Prüfen
- `node test/welt.test.js` (Drehbuch, ohne Browser), `node test/welt-browser.js` (ganze Seite mit Software-Grafik: Takt, Kicks, Drop, alle Formen, Kick-Wirkung).
- Aussehen lässt sich in der Sandbox ansehen: `MOTOR.start(canvas, { foto: true })` malt in ein Bild statt auf den Schirm. Chromium braucht `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --disable-gpu-watchdog`, für die echte Seite zusätzlich die Vulkan-Schalter aus dem Test.
- Zweitprüfung der WGSL-Programme: `naga` (Übersetzer von Firefox). Safaris eigener Übersetzer läuft nur auf Apple-Geräten.

## Stand
- **Nicht am iPhone gesehen:** Bildrate, Wärme, Gleichlauf von Ton und Bild, Übersetzung durch Safari.
- Gemessen (Sandbox): Raster auf 1–4 ms, alle Kicks zweier künstlicher Tracks (278 und 152) gefunden, Drop auf der Eins, Bewegung beim Kick 3,6-fach.
