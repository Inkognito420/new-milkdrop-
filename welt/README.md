# Neue Welt (Testseite)

Seite: https://inkognito420.github.io/new-milkdrop-/welt/ · eigener Ordner, New Milkdrop selbst ist davon unberührt.

**Idee:** Drehbuch statt Diashow. Der Track wird einmal ganz gehört, daraus entsteht ein Drehbuch (Kapitel mit Form, Farbe, Spur). Eine Welt aus Teilchen spielt es ab und baut sich an den Abschnitten um, statt zwischen fertigen Bildern umzuschalten.

**Jede Show anders (Testseite 2):** Emmo fand die erste Fassung am 02.01.2027 „immer gleich“: derselbe Track brachte dieselbe Show, und jeder Track fing gleich an. Seitdem gilt: *Wann* etwas passiert, kommt aus dem Track. *Was* passiert, wird bei jedem Start neu ausgelost.

**Warum es sie gibt:** Emmo fragte am 01.01.2027, was am Visualizer Quatsch ist und ob es ein moderneres Konzept gibt. Ergebnis: Das Ohr ist stark, der alte Grafik-Motor (Butterchurn, WebGL) nutzt es kaum. Sein iPhone kann WebGPU (Würfel-Test bestanden). Abmachung: Diese eine Welt muss gegen seine Lieblings-Sterne gewinnen. Nur dann ziehen Baukasten und Generator hierher um.

## Dateien (Reihenfolge wie geladen)
| Datei | Aufgabe |
|---|---|
| `huelle.js` | Protokoll und die paar Namen, die das Ohr aus der alten App erwartet |
| `../js/analyse.js`, `08b`, `14`, `14b` | das Ohr von New Milkdrop, unverändert geliehen |
| `ohr.js` | hört den Track einmal durch und schreibt alles mit: 60 Mal pro Sekunde Kick, 303, Hats, Flächen; 30 Mal das Klangbild in 32 Bändern; jeden Kick und Hat. Zieht Raster, Takt-Eins und Drops nach. Datenbank `nmd-welt` |
| `regie.js` | Auslosung, Drehbuch und die Werte für jedes Bild. Reine Rechnung, läuft auch in Node. Hier stehen Farben, Kamera, Benehmen je Abschnitt, Spur-Stile |
| `kern.js` | die Programme für den Grafikchip (WGSL): 16 Formen, Anordnungen, Bewegung, Malen, Spur, Leuchten, Zusammenbau |
| `motor.js` | WebGPU-Gerüst: Speicher, Zwischenbilder, Ablauf eines Bildes |
| `start.js`, `index.html` | Bedienung, Ton (nur ein `<audio>`), Uhr, Qualitäts-Automatik, Protokoll |

## So entsteht eine Show
`REGIE.bauen(D, saat, zuletzt)`: gleiche Saat = gleiche Show. Die Saat steht im Protokoll hinter `#` (sechzehnersystem), damit lässt sich jede Show nachstellen: `REGIE.bauen(D, 0x…, [])`. `zuletzt` zählt mit und steht im Protokoll in der Zeile „Gesperrt“ (als `[…]` übernehmen).
- **Pro Show** (`entwurf`): Hauptrolle und zweite Rolle (wechseln sich in den Drops ab), erste Form, Besetzung (rund 10 von 16 Formen), Farbwelt (Farbton + Regel, wie er wandert), Pinsel (Korn, Striche, Perlen), Kick-Art (Beule, Dreher, Stauchung), Art der Hat-Funken, zwei Arten des 303-Bandes (Ring, Spirale, Flügel, Spule, jeweils ein- bis achtfach um die Mitte), Auftritt.
- **Pro Kapitel:** Werte der Form (`WERTE`: Zahl der Arme, Zacken, Drall …; lange Kapitel wechseln nach 8 Takten, die Klangfigur alle 4), Anordnung (`anordnung`: allein, Kranz, Schachtel, Stern, Spiegel, Turm), Farbe, Spur, Kamerafahrt.
- **Gedächtnis** (`zuletzt`, 8 Shows): Die letzten 6 Anfänge, 3 Hauptrollen, Farbtöne, 2 Arten des 303-Bandes und der letzte Pinsel sind gesperrt.
- **Würfel-Knopf:** derselbe Track, dieselbe Stelle, neue Show. Es wird so lange gelost, bis an dieser Stelle keine der letzten fünf Formen und eine andere Farbe steht.
- **Abgleich** (`abgleich`): Ein Abschnitt „drop“ ohne Kick wird zum Aufbau. Ein Groove, in dem der Kick nach vier Takten Pause voll einsetzt oder in dem das Ohr einen Drop gehört hat, beginnt mit 8 Takten Drop.
- Die Form des nächsten Drops wird im Kapitel davor nie gezeigt (`geheim`).

## Neue Form dazubauen
1. `kern.js`: Funktion `fName(r, v)` (Ort + Helligkeit), in `formen()` eintragen, in `straff()` festlegen, wie fest die Feder zieht (feine Zeichnung = 0.9). 2. `regie.js`: `FORM`, `NAME`, `KAMERA`, `PASST`, `WERTE`, `KANN`. 3. `node test/welt.test.js` und `node test/welt-browser.js` (dort die Zahl 21 anpassen).

## So läuft ein Bild
`REGIE.bild(...)` liefert alle Werte → Teilchen bewegen → Teilchen malen → Spur (letztes Bild gezoomt, gedreht, verströmt, geätzt) → Leuchten → Zusammenbau mit Druckwelle und Filmkurve.
- **Aufgaben der Teilchen** (`rolle = i & 15`): 0–10 Körper, 11–13 303-Band, 14 Hat-Funken, 15 Staub.
- **Kick** wirkt erst beim Malen (`beule`) und damit sofort; die Feder allein käme zu spät.
- **Tunnel und Landschaft** zeigen die Zukunft: die nächsten 64 Sechzehntel bzw. 64 Schläge. Die **Blume** zeigt die letzten 24 Takte der 303.
- **Blende** (`motor.js`, `SOLL`): Das kleinste Bild der Leucht-Kette zeigt die mittlere Helligkeit. Sie wird etwa alle 5 Bilder zurückgelesen, dann geht die Blende langsam zu oder auf. Ohne sie war rund jedes sechste Groove-Bild fast weiß.
- **Drop:** letzter Schlag Implosion und dunkel, dann Blitz und Druckwelle, nach etwa 1 Takt steht die neue Form.

## Regeln
- Jede Änderung an einer Datei: `?v=` in `index.html` hochzählen (der Offline-Speicher von New Milkdrop liefert sonst die alte). Neuer Build der App: `?b=` der vier geliehenen Dateien mitziehen. `test/welt.test.js` prüft beides.
- Ändert sich, was `ohr.js` aufschreibt: `V` hochzählen.
- Gespeichert werden nur `nmd:welt-bt` (Bluetooth-Versatz), `nmd:welt-zuletzt` (die letzten 8 Anfänge) und die Datenbank `nmd-welt`.
- Keine Schalter. Kein Pausieren der Automatik. Blitze mäßig (ein Blitz pro Drop).
- WGSL vorsichtig schreiben, Safari ist streng: nur `vec4f` in Speicher-Strukturen, kein `smoothstep` mit vertauschten Grenzen, `textureSampleLevel` statt `textureSample`.

## Prüfen
- `node test/welt.test.js` (Drehbuch, ohne Browser), `node test/welt-browser.js` (ganze Seite mit Software-Grafik: Takt, Kicks, Drop, alle Formen und Anordnungen, Kick-Wirkung, zweimal laden = zwei Shows).
- Aussehen lässt sich in der Sandbox ansehen: `MOTOR.start(canvas, { foto: true })` malt in ein Bild statt auf den Schirm. Chromium braucht `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --disable-gpu-watchdog`, für die echte Seite zusätzlich die Vulkan-Schalter aus dem Test.
- Zweitprüfung der WGSL-Programme: `naga` (Übersetzer von Firefox). Safaris eigener Übersetzer läuft nur auf Apple-Geräten.

## Stand (02.01.2027, Testseite 3)
- **Erstes Protokoll vom iPhone** (Testseite 2, iOS 27.3.1, 3 Minuten, 17 Würfe): 60 Bilder/s, Grafikchip 8 bis 11 ms, keine Fehler, Track in 5,8 s gehört. Ob die Shows verschieden genug sind und ob der Kick sitzt, hat Emmo noch nicht gesagt.
- **Daraus repariert (Testseite 3, nicht am iPhone gesehen):** Die Schärfe sank beim Einlesen des Tracks (37 Bilder/s bei freiem Chip) und kam nie zurück, er sah die ganze Zeit 472×834 statt 566×1000 und 130 statt 170 Tausend Teilchen. 3 von 17 Würfen zeigten dieselbe Form noch einmal. Ein Abschnitt „drop“ stand bei 15 s, gehört hatte das Ohr den Drop bei 28 s. Zerschossene Dateinamen werden lesbar angezeigt.
- Abtastung: Dekodiert mit 48 kHz, Klangrollen 60 Mal und Klangbild 30 Mal pro Sekunde, Kick-Anschläge in Schritten von 2,5 ms.
- Gemessen an einem echten Track (4:41, 147 BPM): Raster 8 ms neben dem Kick-Klick, keine Drift, 423 Kicks, alle drei großen Drops auf der Eins. Künstliche Tracks: 278 von 278 Kicks (1 zu viel) und 152 von 152.
- Ein Kick zählt nur, wenn Anschlag (150–600 Hz), voller Tiefbass (unter 110 Hz) und die Klangrolle zusammenkommen. Vorher zündete ein Stimm-Schnipsel einen Drop zwei Schläge zu früh.
