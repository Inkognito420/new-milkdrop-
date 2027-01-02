# new-milkdrop-

**New Milkdrop** ist ein Musik-Visualizer fürs Handy (iPhone/Safari, Android/Chrome) für Acid- und Peak-Time-Techno (135–155 BPM).
Er läuft im Browser oder als Home-Bildschirm-App. Nichts wird hochgeladen.

Das Projekt ist die Weiterentwicklung von **Acid Milkdrop** (Repo `Inkognito420/Acid`, Stand Build 54, Commit `b39306c`).
Acid ist die Version für Auftritte und bleibt unverändert. Hier wird weiterentwickelt. Neu gegenüber Acid:

1. **Eigene Butterchurn-Kopie** (`vendor/butterchurn/`, lesbar, MIT) statt Laden aus dem Internet (CDN). Die Kopie ist um neue
   Variablen erweitert, die 367 Standard-Presets laufen nachweislich bit-gleich wie vorher.
2. **Klangrollen-Analyse** (`js/08b-klangrollen.js`): erkennt Kick, Acid-Linie (303), Hi-Hats und Pads getrennt und gibt jedem Preset
   41 neue Werte (Einsatz, Anschlag, Aufbau, Ausklingen, Filter, Resonanz, Hats-Dichte, Pads-Tonhöhe, Tempo, Takt, Abschnitt, Aufbau- und Drop-Stärke, Stereo-Position, -Tempo und -Breite).
   Die eigenen Presets nutzen sie (ab Build 126 auch Emmos 7 eigene Visuals); die Schaltzentrale (Bildebenen über allen Presets) ist seit Build 126 entfernt.

Build-Nummern: new-milkdrop- zählt ab **Build 100** (steht im Protokoll), damit es nicht mit Acid verwechselt wird.

## Neue Welt (Testseite)

Im Ordner `welt/` liegt seit dem 02.01.2027 eine eigene Testseite mit neuem Grafik-Motor (WebGPU): eine Welt aus Teilchen, die der Track steuert.
Sie leiht sich die Track-Analyse dieser App, ändert hier aber nichts. Alles dazu steht in `welt/README.md`.

## Acid und new-milkdrop- nebeneinander auf dem Handy

Beide liegen später unter derselben Adresse `inkognito420.github.io`. Ein Browser trennt dort den Speicher nicht nach Ordnern. Damit
new-milkdrop- nie etwas von Acid verändert:

- Alle gespeicherten Einstellungen, Sterne, Sperren und Protokolle haben den Vorsatz `nmd:` (`KEY_NS` in `js/01-grundlagen.js`).
- Beim allerersten Start werden Acids Sterne und vermessene Presets einmal **gelesen** und kopiert. Acids Speicher bleibt unberührt.
  Später lassen sich Sterne mit „Sichern/Laden“ zwischen beiden Apps austauschen (gleiches Dateiformat).
- Offline-Speicher heißt `nmd-<Build>`, Hänger-Wächter-Datenbank `nmd-wd`, Partitur-Speicher `nmd-partitur`. Beim Aufräumen werden nur eigene `nmd-`-Speicher gelöscht.
- Name auf dem Home-Bildschirm: „New Milkdrop“ (Acid: „Acid“).

## Dateien

- `index.html`: Gerüst (Leiste, Menü, Knöpfe) und Loader. Build-Nummer `var B=...` steht nur hier.
- `app-files.js`: EINZIGE Liste der Bibliotheken (`AM_LIBS`) und Programmteile (`AM_FILES`) in Ladereihenfolge. Der Loader und `sw.js` lesen sie.
- `vendor/butterchurn/`: eigene Butterchurn-Kopie (`butterchurn.js`), Lizenz, `NOTICE.md` mit allen Änderungen, `original/` mit dem unveränderten Original.
- `vendor/butterchurn-presets/`: die Preset-Pakete `butterchurnPresets.min.js`, `butterchurnPresetsExtra.min.js` und `butterchurnPresetsExtra2.min.js` (unverändert, 100 + 146 + 122 Presets, 367 verschiedene Namen), Lizenz.
- `js/01-grundlagen.js` bis `js/16-start.js`: das Programm aus Acid in Teilen (ohne Teil 3 seit Build 126), dazu neu `js/08b-klangrollen.js`.
  Jeder Teil prüft am Anfang, ob der vorige fertig ist (`window.__AM_STEP`).
- `js/09c-mitschnitt.js` (ab Build 122): Mitschnitt, Video mit Ton der letzten Minuten zum Teilen, siehe unten „Mitschnitt“.
- `js/09b-bildbogen.js` (ab Build 117): Bildbogen, Vorschaubilder vom Bildschirm zum Teilen, siehe unten „Bildbogen“.
- `js/10b-mix.js` (ab Build 115): Mix-Knopf, kreuzt zwei Favoriten zu einem neuen Bild, siehe unten „Mix“.
- `js/14b-partitur.js` (ab Build 102): Klangrollen offline über den ganzen Track und Partitur-Speicher (siehe unten).
- `js/analyse.js`: Track-Analyse (Scan) aus Acid.
- `eigene-visuals.js` (ab Build 126): Emmos eigene Visuals als Butterchurn-Presets (7 frühere eigene Shader, 6 neue ab Build 127). `acid-presets.js`, `acid-profile.js`, `acid-bild-*.jpg`: die 5 eigenen Acid-Presets, vermessene Presets.
- `sw.js`, `manifest.webmanifest`, `icon-*.png`: Offline-Betrieb und Home-Bildschirm-App.
- `b33/`: alte Vergleichsseite aus Acid (Build 33). Unverändert übernommen, lädt Butterchurn noch selbst aus dem Internet und gehört nicht zum Programm.
- `test/`: Prüfungen (siehe unten).
- `ANWEISUNG-NAECHSTER-CHAT.md`: vollständige Anweisung für den nächsten Chat (Grundregel, Stand mit Datei-, Funktions- und Variablennamen, Plan der Schaltzentrale, Tests).
- `pruefdaten/`: echte Messwerte von zwei Tracks (Klangmesser, Takt für Takt), Maßstab für den Aufbau-Detektor (siehe `pruefdaten/LIESMICH.md`).

## Partitur: Tracks werden vorher ganz analysiert (ab Build 102)

- Ein geladener Track spielt **erst, wenn seine Analyse fertig ist** (Scan + Partitur). Bis dahin ist Play gesperrt („Analyse …“),
  die Leiste zeigt „Analyse xx %“, das Bild läuft ohne Musik weiter. Danach startet er wie bisher von selbst (iPhone: falls der
  Browser das nicht erlaubt, steht „Analyse fertig. Tippe auf Play.“ da).
- Alle Tracks der Liste werden direkt nacheinander analysiert: der laufende, dann der nächste, dann der Rest. Springt man auf einen
  noch nicht fertigen Track, unterbricht die laufende Analyse eines anderen Tracks und kommt später neu dran. Der dekodierte Ton wird
  nach der Analyse sofort freigegeben, übrig bleibt nur die kleine Partitur.
- **Partitur** = bisheriger Scan (Tempo, Raster, Abschnitte, Drops, Klangbild, Klangmesser) + Klangrollen pro Takt: die Analyse aus
  `js/08b-klangrollen.js` läuft einmal offline über den ganzen Track (gleiches Spektrum wie live, 60 Bilder/s); pro Takt bleiben die
  mittleren Werte von Kick, Acid, Hats, Pads, Filteröffnung, Filtertempo, Neuheit und welche Rolle NEU einsetzt (`curAnalysis.rollen`,
  Lesen mit `ptRolle(A, takt, 'kick')`).
- Gespeichert in IndexedDB `nmd-partitur` (Schlüssel: Dateiname, Größe, Änderungsdatum, Analyse-Version `PARTITUR_V`). Dieselbe Datei
  später wieder geladen: „Partitur aus Speicher“, Start ohne Wartezeit. Aufräumen: höchstens 200 Tracks bzw. 50 MB, die am längsten
  unbenutzten zuerst; Einträge alter Analyse-Versionen sofort.
- **Aufbau-Detektor** (ab Build 103, `aufbauDetektor` in `js/analyse.js`, Ergebnis `curAnalysis.aufbau`): findet in den Klangmesser-Werten
  pro Takt die Drops, den Aufbau davor und die Drop-Stärke (`drop_strength` 0–1). Keine festen Längen: Pausen von 2 bis beliebig vielen Takten,
  Aufbau auch über durchlaufendem Kick (als Anstieg von Hektik, Schärfe oder beidem). Maßstab sind die echten Tracks in `pruefdaten/`
  (`node test/aufbau.test.js`). Im Protokoll steht pro Track „Aufbau-Detektor: Drop Takt … Pause … Aufbau … Stärke …“.
  Ab Build 114 fließen seine Drops in die Abschnitte ein (`abschnitteMitDetektor`): Ein Drop, den der Scan nicht kennt, wird im Intro ab Stärke 0,5
  zum Drop (das Intro endet dort), im Groove nur, wenn er klar ist (Stärke ab 0,7 und mindestens 4 Takte Pause). Ein Drop dauert jetzt 8 Takte (vorher 4).
  Im Protokoll: „Scan: … Drops (davon n vom Aufbau-Detektor)“.
- Notfall: scheitert die Analyse (Datei nicht lesbar, über 15 Minuten, zu wenig Speicher), kommt eine Meldung und Play heißt
  „Ohne Analyse spielen“: ein Tipp spielt den Track, das Bild reagiert dann nur live.

## Schaltzentrale (ab Build 106, vollständig ab Build 112)

Jede Klangrolle bekommt genau EINE Bildebene, wie Kanäle am Mischpult. Läuft über den Schalter „Mischpult“ (aus = alte Effekte). In der Werkstatt
gibt es die Gruppe „Schaltzentrale“ mit sieben Reglern Kick, Acid, Raum, Pads, Hats, Dirigent, Bit-Salat (0 = aus, 100 % normal, bis 150 %; gespeichert unter `nmd:sz-gain`).
„Bewegung reduzieren“ des Geräts schaltet die Schaltzentrale ab.
- **Kick (Rhythmus, ab Build 109):** Zoom-Puls und Drehen im Takt (Richtung wechselt je Takt-Eins), Kick-Schläge aus dem Scan-Raster. Im Break fährt die Ebene auf 25 % herunter,
  das Bild atmet dann nur mit den Pads. Die 303-Filterfahrt dreht nur noch 30 %.
- **Acid (Verzerrung, ab Build 110):** `acid_env` × `acid_cutoff` = Stärke, `acid_squelch` = Tempo der Welle, `acid_reso` = Kantenkontrast. Sitzt in der Butterchurn-Kopie (`AK-PATCH 10`).
- **Raum (Stereo):** aktiv nur bei echter Wanderung (größter Ausschlag von `ak_pan` über 0,2, voll ab 0,5); Breite allein genügt nicht. `ak_pan` schiebt das Bild bis 1,3 % nach links/rechts und verzieht es bis 1° (`skewX`), `ak_pan_speed` und `ak_width` bestimmen, wie stark. Die Position wird auf ihr
  gleitendes Maximum bezogen (live erreicht sie nur ca. ±0,5) und hart in der Änderungsgeschwindigkeit begrenzt (`SZCFG.panSlew`): sehr schnelles Ping-Pong wird zum sanften Schimmern,
  nichts flackert. Ohne Stereo-Bewegung bleibt das alte Schwanken im Takt.
- **Pads (Farbe):** Farbton gleitet (Tempo = `pads_env`), `pads_pitch` steuert Helligkeit und Sättigung (tief = düster und satt, hoch = hell und leuchtend), `pads_entry` = weicher Farbwechsel.
  Der Takt-Farbschritt wird mit Pads halb so groß, ohne Pads größer (Obergrenze 40°).
- **Hats (Details):** `hats_density` skaliert die Menge der Funken (50–150 %); Körnung und Glitzern im Bild (ab Build 110), Funken auf der Seite, auf der der Hats-Treffer klingt (ab Build 108).
  Mitten (Claps, 303-Noten) lösen keine Funken aus (Claps machen Ringe).
- **Bit-Salat (Glitch, ab Build 112, `AK-PATCH 11`):** Blockversatz in Streifen (häufiger auf der Seite des letzten Hats-Treffers, Richtung zu dieser Seite), leichter RGB-Versatz und Farbstufen.
  Im Groove zuckt er mit jedem Hats-Treffer und folgt der Acid-Resonanz (ab Build 113 deutlich sichtbar: bei Stärke 0,3 ändern sich ca. 19 % der Bildpunkte), im Break nur 35 %, stark im Aufbau (`ak_build_strength`², ohne Scan nicht), am Drop ein Stoß (`ak_drop_strength`), der über ca. 4 s abklingt.
  Sicher fürs Live-Spielen: neue Muster und neue Stärke höchstens 3 pro Sekunde (die Stärke geht nur zusammen mit einem neuen Muster an den Shader), kein Blitzen (Farbstufen gerundet, mittlere Helligkeit bleibt), weich ein- und ausgeblendet, Stärke höchstens 85 %.
  Sitzt im selben Ausgabe-Durchgang wie die Acid-Verzerrung (kostet keinen weiteren Durchgang; der Durchgang läuft nur, solange einer der beiden sichtbar ist).
- **Akzente (ab Build 112):** Einsatz einer Rolle nach mindestens einem Takt Pause (`R_entry`): Kick = Zoom-Stoß (nicht im Drop, der hat seinen eigenen), Acid = Verzerrungs-Ruck,
  Hats = Funkenregen, Pads = weicher Farbwechsel. Hats klingen aus (`hats_release`) = weniger neue Funken und Körnung. Im Protokoll: „Einsätze Kick/Acid/Hats“.
- **Dirigent:** vor dem Drop gilt `ak_build_strength` (gemessener Aufbau) statt der festen 8 Takte (`PRE_BARS`), im Drop skaliert `ak_drop_strength` Blitz, Funken und Zoom-Stoß (50–140 %).
  Regler „Dirigent“ auf 0 = alte feste Regel.
Protokoll-Minutenzeile „Schaltzentrale“: Raum, Pads-Helligkeit, Acid-Verzerrung, Hats-Körnung, Bit-Salat, Einsätze, Seiten-Funken, Drops, alle Regler.
Nicht am Handy geprüft: wie die Ebenen auf dem iPhone aussehen und was der Ausgabe-Durchgang dort kostet. Siehe `ANWEISUNG-NAECHSTER-CHAT.md`.

## Build 131: Sterne gehen nicht mehr verloren (Reparaturen)

Emmo: „prüf mal ob alles aktuell ist oder musst du was nachbessern“. Bei der Durchsicht gefunden und am Stand von Build 129 (online) und 130 nachgestellt:
- **Mix mit Stern war nach dem Neustart weg.** Läuft gerade ein Auto-Mix und man drückt „Mix“ (Formen dazu) und gibt dem Ergebnis einen Stern, stand im Rezept nur der Name der Grundlage. Der Auto-Mix selbst hat aber meist keinen Stern und war nach dem Neustart nicht mehr da: der Mix ließ sich nicht bauen, der Stern wurde entfernt (Protokoll „ohne Eltern (entfernt)“). Jetzt steht das Rezept der Grundlage mit drin (`basis: { a, b, f }` in `nmd:mixe`, `mixKeep`, `mixFromRecipe`).
  **Rettung:** Liegt ein solches altes Rezept noch im Speicher, werden die Eltern der Grundlage aus dem Namen gesucht (Kurznamen, 311 von 367 sind eindeutig), der Mix neu gebaut und der Stern zurückgegeben. Die Formen der Grundlage können dabei abweichen, das steht nirgends. Protokoll: „Verlorene Mixe mit Stern (Build 129/130): n gerettet“.
- **„Nie wieder zeigen“ galt nicht bei Stern.** Bei Mixen, Linsen-Varianten und Baukasten-Visuals kam die Meldung „kommt nicht wieder“, mit Stern kamen sie aber über den Favoriten-Topf zurück. Jetzt gehen sie wie jedes andere Visual auf die Liste „Ausgeblendet“ (gespeichert, „Rückgängig“, zurückholen unter „Mehr“). Ohne Stern bleibt es wie bisher (nur für die Sitzung).
- **Sichern/Laden nahm sie nicht mit.** In der Sicherung standen nur die Namen, auf dem anderen Gerät (oder im Icon statt Safari) gab es die Mixe nicht, ihre Sterne fielen still weg. Jetzt wandern die Rezepte mit (`rezepte: { mixe, linsen, baukasten }`, `rezeptPack`/`rezeptMerge` in `js/10b`). Gleicher Name mit anderem Rezept bekommt einen eigenen Namen, vorhandene Sterne bleiben. Kann etwas nicht mit (z. B. Mix aus einer älteren Sicherung), sagt die Vorschau es: „Ein Stern geht nicht mit …“. Das Dateiformat bleibt gleich, Acid überliest den neuen Teil.
- **GitHub-Prüfung:** `actions/checkout` und `actions/setup-node` von v4 auf v7 (v4 läuft auf Node 20, das GitHub abgeschafft hat; es gab nur eine Warnung).
- Tests: neues Szenario `rezepte` (Neustart, Rettung, nie wieder, Sicherung auf leerem Gerät, beschädigte Rezepte); am alten Stand fällt es durch. Nicht geprüft: echtes iPhone, und ob bei Emmo noch etwas zu retten ist.

## Build 130: Baukasten, Teil 1 (Geschwister)

Emmo: „die Bausteine klingen mega, da würde ich die meiste Arbeit reinstecken, dass da richtig was geht“.
- Neue Datei **`baukasten.js`** (vor `eigene-visuals.js` geladen, `window.BK`): eigene Visuals bestehen aus vier Bausteinen, die alle zueinander passen. **Form** (was gezeichnet wird: Strahlen, Tunnel, Nebel, Welle, Muster), **Farbe** (Pastell, Tiefe, Dunst, Säure, Prisma), **Raum** (normal oder eine der 8 Linsen aus Build 129) und **Licht** (Funkeln, Aufbau, Vignette, Puls, Puls sanft). Die Schnittstelle: `bkForm(p0, sh, out I1, out I2, out H, out X)` (Hauptlicht, Akzent, Farbton, Maske), `bkFarbe(p0, I1, I2, H, X)` (Prisma ruft die Form zweimal versetzt auf), `bkLicht(c, p0, X)`. Rezept `{ form, farbe, raum, licht, seed }`, `BK.visual(rezept)` baut das Preset (`p.bk`). Der gemeinsame Kopf (HEAD) und die Linsen stehen jetzt nur noch hier.
- **Strahlen, Sog-Tunnel, Rumble-Nebel, 303-Welle und Säure-Kaleidoskop** entstehen aus Rezepten. Der Code jedes Bausteins ist aus dem Original übernommen. Gemessen (echte Butterchurn-Kopie, zwei Visualizer nebeneinander, gleiche Variante, 30 Bilder): **an keinem Punkt ein Unterschied** zu den alten Shadern (`test/eigene-alt.json`). Sterne und Namen bleiben.
- **Mix auf einem Baukasten-Visual = Geschwister**: 1 oder 2 Bausteine werden getauscht (Farbe 35 %, Raum 30 %, Licht 20 %, Form 15 %), dazu eine neue Variante. Geprüft gegen das laufende Visual (nicht dunkler 50 %, nicht toter, sichtbar anders), bis 6 Versuche, sonst nur neue Variante. Name „Bau · Form · Farbe · Raum · Licht“, Stern = Rezept (`nmd:baukasten`). Die anderen acht eigenen Visuals bekommen beim Mix weiter Variante + Linse.
- Möglich sind jetzt 5 × 5 × 9 × 5 = 1125 Kombinationen. Geprüft: jede Form mit jeder Farbe, jeder Raum, jedes Licht (37 Rezepte) übersetzt und verlinkt. Nicht geprüft: wie die Kombinationen auf dem iPhone aussehen und wirken.
- Nächste Schritte: die acht übrigen Visuals (mit Spur im Warp und q-Werten) zerlegen (Build 132), danach der Generator (ganz neue Visuals aus Zufallsrezepten, Build 133).

## Build 129: Mix-Knopf bringt Formen dazu, tote Mixe fallen durch, eigene Visuals bekommen Variante + Linse

Emmo nach Build 128: „ab und zu sind die Kombinationen der Visuals einfach tot, es überlagert sich schlecht … anders als ich erwartet hatte“ → Punkte 1 und 2:
- **Mix-Knopf = Formen dazu** (`plusBuild`, `plusFind` in `js/10b-mix.js`): das laufende Visual bleibt **komplett** (Bewegung, Formeln, Warp, Comp, Grundwerte, eigene Formen). Ein anderes Preset bringt nur seine Formen mit (Shapes, Waves), und nur solche ohne q-Werte (die laufen für sich; gezählt: 144 von 367 Presets haben welche), in freie Plätze. Sie werden wie eigene Formen gezeichnet, also mit Spur und Look des Visuals. Name „Mix · A + B“, Rezept `{ a, b, f: 'plus' }` (Stern = behalten). Nochmal drücken = andere Formen auf dem Visual. Prüfung gegen das Visual ohne Formen: nicht dunkler (60 %), sichtbar anders (Änderung ab 2), nicht toter (Lebendigkeit). Partner zu 60 % ein Favorit. Die Kreuzung mit Anker aus Build 128 (Hälfte getauscht) ist weg.
- **Lebendigkeit für alle Mixe** (`mixMove`, `LIVE`): ein Mix muss sich mindestens halb so viel bewegen wie seine Eltern im Durchschnitt (Bewegung = mittlere Änderung zwischen Prüfbild 20 und 40, Eltern-Werte 2 Minuten gemerkt), sonst „tot“ und verworfen. Gilt für den Auto-Mix (Kreuzungen, weiter ca. 35 % der automatischen Wechsel) und für „Formen dazu“. Vorher galt nur die feste Grenze 5.
- Geprüft (Sandbox): drei Knopfdrücke auf einem Milkdrop-Preset mit der echten Kopie, jedes Mal Visual unverändert plus Formen (einmal fiel ein Kandidat als „tot“ durch); ausgedachte Presets (eigene Form bleibt, nur q-freie kommen dazu, volle Plätze = kein Mix); Lebendigkeit mit nachgestellten Messwerten (6 bei Eltern 20 = tot, 14 = gut). Nicht geprüft: ob es Emmo gefällt und wie es auf dem iPhone wirkt; ob 50 % die richtige Grenze ist, zeigen erst Emmos Protokolle („verworfen (tot, Bewegung … statt Ø …)“).

### Mix bei eigenen Visuals = neue Variante mit Linse

Emmo fragte, warum sich die eigenen Visuals nicht kreuzen lassen (sie malen alles im Comp-Shader, der Warp ist schwarz: als Bewegung gäbe es einen schwarzen Schirm, als Look sähe man fast nur das eigene Visual), wollte kein „Überlagern“ und wählte aus vier Vorschlägen **A + B**:
- **A Variante:** die Zufallswerte des Visuals (`rand_preset`, im Shader `u_v`, `u_w`, `u_hue`) werden neu gewürfelt und als feste Zahl eingesetzt: andere Farben, Anordnung, Muster-Tempo. Gemessen (Prüf-Visualizer 128×72, zwei Würfe, mittlere Änderung 0–255): stark bei 303-Welle (116) und Säure-Kaleidoskop (139), mittel bei Strahlen, Lichtwand, Sog-Tunnel, Schockwelle, Rumble-Nebel (12–39), schwach bei Echo-Ring, Säureschlange, Pad-Nebel, Mandala, Sternenfeld (5–10); beim Klangkörper war das Prüfbild noch fast schwarz (nicht aussagekräftig).
- **B Linse:** jeder Bildpunkt (`gl_FragCoord.xy` → `nmdFC()`, damit auch `eiUvc()`) und `uv` (Spur aus dem Warp, Blur-Bilder) laufen durch eine zufällige Linse: Kaleidoskop 6, Kaleidoskop 8, Spiegel, Kacheln, Fischauge, Wirbel (stärker mit dem Kick), Pixel (Blöcke wachsen auf dem Kick), Drehung. Nur im Comp, der Warp bleibt. Kostet ein paar Rechenschritte pro Punkt.
- Ablauf (`js/10b-mix.js`: `LENS`, `lensBuild`, `lensCheck`, `lensFind`, `lensShow`): Mix-Knopf oder Zwei-Finger-Tipp auf einem eigenen Visual (oder einer seiner Varianten) → neue Variante + Linse, nie dieselbe Linse zweimal hintereinander. Jede Linse wird vorher im Prüf-Visualizer gegen dieselbe Variante ohne Linse geprüft: mindestens halb so hell und sichtbar anders (mittlere Änderung ab 2, wenn das Bild Inhalt hat). Bis zu 4 Linsen, passt keine, kommt nur die neue Variante. Name „<Visual> + <Linse>“; Stern = Rezept (`nmd:linsen`: Visual, Linse, vier Zufallswerte), nach dem Neustart gleich. „Eigene“ markiert das zugehörige Visual, „nie wieder“ auf einer Variante blendet nur die Variante aus. Varianten werden nie Mix-Eltern (`isOwn`).
- Geprüft (Sandbox, echte Butterchurn-Kopie, Software-Grafik): alle 13 Visuals × 8 Linsen bauen, übersetzen und verlinken; keine macht das Bild deutlich dunkler. Gefunden und behoben: die **Lichtwand** rechnet direkt mit `gl_FragCoord` statt `eiUvc()`, die Linse kam dort zuerst nicht an. Das **Phrasen-Mandala** ist am Phrasenanfang rund: Drehen, Spiegeln, Kaleidoskop ändern dort nichts, die Prüfung beim Drücken nimmt dann eine andere Linse. Nicht geprüft: echtes iPhone (Wartezeit nach dem Drücken, gemessen werden kann sie erst dort).

## Build 128: Glas-Dock, neue Gesten, Mix erweitert das laufende Visual

Emmo: „Bin mit dem Menü nicht mehr zufrieden, finde das total altbacken“ → Entwurf **A (Glas-Dock)**, Gesten **1–4** und: „wenn der Mix-Knopf das aktuelle Visual mit einem zufälligen kombiniert, so dass das aktuelle nicht komplett verloren geht, sondern quasi erweitert wird“.
- **Glas-Dock** (`index.html`, `style.css` ab „Build 128“): oben links der runde Notaus, der Name, rechts eine Pille mit Tempo, Takt-Punkten und Abschnitt. Unten schwebt eine Leiste aus Milchglas: ＋ (Tracks), Track mit ⏭, Visual (Stern davor, wenn Favorit), Fortschritt (gespielter Teil grün, kommende Abschnitte in ihren Farben), ◀ großer Play/Pause-Knopf ▶, Stern, Eigene, Mix, Mikro, Mehr. Im Hochformat zwei Zeilen. „Mehr“ und „Eigene“ öffnen als Fenster über der Leiste (nie beide zugleich), „Eigene“ als Raster. Die Symbole sind CSS-Masken (`--i-…`), der Text in den Knöpfen bleibt (Bildschirmleser, Protokoll „Tipp: …“, Tests). Ausgeblendet ist das Menü ganz weg (`visibility`), damit das Milchglas dann keine Grafikleistung kostet.
- **Gesten** (`js/13-effekte-gesten.js`): nach oben wischen = Stern an/aus (großer Stern in der Mitte, Meldung oben); nach unten = **„Will ich nicht mehr sehen“**; zwei Finger links/rechts wischen = nächster/voriger Track; zwei Finger tippen = Mix. Wie bisher: links/rechts = Visual, tippen = Menü, Doppeltipp = Schnitt, halten = Freeze, drei Finger = Notaus. Senkrecht vom oberen/unteren Rand (28 px) zählt nicht, das gehört dem iPhone.
- **Nie wieder zeigen**: Liste `WEG` (`js/05`, gespeichert unter `nmd:weg`), `usable()` lässt diese Visuals weg (Auswahl, Favoriten-Topf, Mix-Partner). 5 Sekunden lang „Rückgängig“, später unter „Mehr“ → „Ausgeblendet“ antippen. Gezielt aus „Eigene“ geht es weiter (dort blass). Sichern/Laden nimmt die Liste mit (Laden fügt nur hinzu). Ein Mix wird nur für die Sitzung gesperrt (hat keinen festen Namen). Mitschrift: Anlass `v` (ausgeblendet), `r` (Rückgängig).
- **Mix erweitert** (`js/10b-mix.js`, `mixAnchor`, `mixExtendFind`): Knopf und Zwei-Finger-Tipp behalten das laufende Visual als Anker samt Formen. Normales Preset: per Zufall bleibt seine Bewegung (neuer Look vom Partner) oder sein Look (neue Bewegung). Läuft schon ein Mix, bleibt die Hälfte mit den Formen in ihrer Rolle, die andere wird ersetzt: mehrmals drücken = das Bild entwickelt sich weiter. Partner zu 60 % ein Favorit, sonst irgendein brauchbares Preset. Eigene Visuals zeichnen alles im Comp-Shader und lassen sich nicht mischen: dann nur ein Hinweis, das Bild bleibt. Der Auto-Mix für automatische Wechsel bleibt wie bisher (zwei zufällige Eltern).
- Geprüft in der Sandbox (Chromium, Attrappe bzw. echte Butterchurn-Kopie, Software-Grafik, keine echten Handys): Lage aller Knöpfe hoch (390×844) und quer (852×393) ohne Überlappung und im Schirm; Gesten mit nachgespielten Zeiger-Ereignissen; jeder Mix behält den Anker. Nicht geprüft: echtes iPhone (Milchglas-Leistung, Systemgesten am Rand, Mehrfinger-Erkennung in Safari).

## Build 127: Fünf neue eigene Presets, die die Klangrollen einzeln hören

Emmo: „Wie wäre es mit dem Erstellen von Shadern und Presets?“ → „Alle, leg los.“ Neu in `eigene-visuals.js` (Topf „Eigene Visuals“, Lastbremse, Sterne):
- **Acid · Säureschlange:** leuchtende Linie, wird mit dem 303-Filter (`acid_cutoff`) wilder, bei Resonanz (`acid_reso`) zackig und glühend, Filterfahrten (`acid_squelch`) treiben sie an. Spur im Warp, Leuchten aus den Blur-Bildern.
- **Peak · Kick-Schockwelle:** jeder Kick (`kick_hit`) schickt eine Welle durch ein Gitter, die Spur bleibt kurz stehen; im Drop stärker je nach gemessener Drop-Stärke (`ak_drop_strength`).
- **Peak · Hats-Sternenfeld:** Sterne blitzen auf Hi-Hat-Treffern (`hats_hit`), mehr bei dichten Hats (`hats_density`), auf der Seite, wo die Hats im Stereo klingen (`ak_pan`), und fliegen nach außen. Ohne Hats ein dunkler Nebel.
- **Driving · Pad-Nebel:** Farbflächen, die mit den Pads (`pads_env`) und im Break aufblühen; tiefe Pads dunkel und satt, hohe hell (`pads_pitch`).
- **Driving · Phrasen-Mandala:** macht die 16-Takt-Phrase sichtbar: mit jedem Takt wächst ein Ring aus Blütenblättern dazu (`ak_phrase`), die Ringe drehen abwechselnd gegeneinander, am Phrasenende leuchtet es auf und beginnt neu; im Drop steht es voll da und pulsiert mit dem Kick. (Erst als „Phrasen-Tunnel“ gebaut; Emmo: „den haben wir schon“ – zu nah am Sog-Tunnel.)
- **Peak · Klangkörper** (Emmo: „eins, das alle übertrifft in Bezug auf die Reaktion“): jede Klangrolle und jede Stelle im Track hat eine eigene Ebene. Kick = pumpendes Herz und Ringe, Wiedereinsatz (`kick_entry`) = großer heller Ring; 303 = Faden um den Kern (Filter = Ausschlag, Resonanz = Zacken, Filterfahrt = Tempo, Einsatz = Farbsprung); Hats = Funken auf ihrer Stereo-Seite, Dichte = Menge, Ausklingen = längere Spur; Pads = Polarlicht-Vorhänge (Tonhöhe = Farbe, Einsatz = Aufblühen); Break = Raum atmet, Aufbau = Wirbel und Farbe raus nach `ak_build_strength`, Drop = Sog nach `ak_drop_strength`; Phrase = Fortschrittsring am Rand; Klangwechsel (`ak_novelty`) = kurzer Glitch. Das schwerste Preset (Software-Grafik 53 ms pro Bild bei 960×443).
- **Knopf „Eigene“** (Emmos Wunsch: „gezielt die anschauen, die ich will“): neben ◀ ▶ ☆, klappt die Liste der selbstgebauten Visuals auf (12 eigene, 5 Acid-Presets, Stern = Favorit). Antippen lädt eins und hält es fest: keine automatischen Wechsel, auch nicht im Drop (der Bild-Wächter pausiert mit), bis „Weiter automatisch“; Wischen geht von Hand weiter. Code: Ende von `js/10-bedienung.js` (`ownBuild`, `ownShow`).
- Musikabhängige Tempi werden in den Frame-Gleichungen aufsummiert (q-Werte). `time × Tempo` sprang bei jeder Tempo-Änderung, weil `time` seit dem Start der App läuft: das betraf auch zwei Muster der **Lichtwand** (flackerten nach langer Laufzeit), dort jetzt ebenso behoben.
- Geprüft in der Sandbox (Software-Grafik, 960×443, nachgebaute Musik Groove → Break → Aufbau → Drop): alle übersetzen und verlinken ohne Fehler; Bild-Wächter (32×15) in je mehreren Zufallsvarianten nie „leer“ oder „flach“ (dafür Grundlicht in Schockwelle und Pad-Nebel, besserer Zufall im Sternenfeld: der alte lieferte bei großen Zahlen oft genau 0, dann blitzten Sterne ohne Hats). Zeit pro Bild in Software-Grafik 15–48 ms (Pad-Nebel am schwersten). Nicht am iPhone geprüft.

## Build 126: Aufgeräumt – keine Werkstatt mehr, eigene Visuals sind Butterchurn-Presets

Emmo: „Ich möchte die nicht an- oder ausklicken können. Die sollen einfach in die Preset-Liste mit eingebaut werden … ich habe das Gefühl, dass wir uns im Kreis drehen.“

- **Keine Werkstatt, keine Schalter, keine Regler** (außer dem Bluetooth-Versatz unter „Mehr“). Was bleibt, läuft fest so, wie es gedacht ist: passende Presets nach Klang
  und Stimmung, Wechsel im Takt (Phrasen-Sync), harter Schnitt im Drop, Spiegeln, Mix und Auto-Mix (fest 35 %), Sterne, Analyse, Auto-Pegel, Instrumente hören,
  Reaktions-Angleich, Name oben rechts, Protokoll und Bildbogen, Notaus. Gespeicherte Werkstatt-Werte (`nmd:am-toggles`, `nmd:am-gain2`, `nmd:sz-gain`,
  `nmd:mix-anteil`) bleiben im Speicher liegen und wandern in Sicherungen mit, werden aber nicht mehr gelesen.
- **Emmos 7 eigene Visuals sind echte Butterchurn-Presets** (`eigene-visuals.js`, gleiche Namen „Eigen · …“, Sterne bleiben): in der Liste, wischen, Stern, Lastbremse,
  Bild-Wächter. Bildformeln 1:1 übernommen; die Musik kommt über die Klangrollen (Kick → `kick_env`, 303 → `acid_env`, Hats → `hats_env`, Kick-Schlag → `kick_hit`,
  Takt-Eins aus `ak_bar`, Aufbau → `ak_build_strength`, Variante je Einblenden aus `rand_preset`). Echo-Ring: Spur im Warp-Durchgang (Rückkopplung wie Milkdrop),
  Leuchten aus den Blur-Bildern. Sie laufen jetzt in voller Auflösung (1920×886 am iPhone statt 960×443); zu schwer → Lastbremse (50 % = die alte Größe).
  Auswahl: eigener Topf mit ca. 15 % der automatischen Wechsel (wie vorher die eigenen Shader); als Mix-Partner nicht genutzt (sie zeichnen ihr Bild ganz im Comp).
  Gemessen in der Sandbox (Software-Grafik, 960×443): alle 7 übersetzen ohne Fehler und zeigen ein Bild; der Bild-Wächter (32×15) sieht bei allen Kontrast über 14,
  auch bei leiser Musik. Ob sie am iPhone in voller Größe flüssig laufen: NICHT geprüft.
- **Raus:** Werkstatt, zweite Bildfläche der eigenen Shader (`acid-shader.js`, `js/03`, `shader-test.html`), Schaltzentrale (`js/13b`: Raum, Pads-Farbe,
  Seiten-Funken, Hats-Körnung, Acid-Verzerrung, Bit-Salat, Dirigent-Regler), Funken und Ringe, Übergangs-Verformung, Drehen und Schwanken, Acid- und Takt-Farbe,
  Mitschreiben (nimmt nichts mehr auf; die alte Mitschrift bleibt gespeichert), Testtöne, Regler „Reaktion“ und „Mix-Anteil“, Knopf „Klangrollen-Anzeige“ (nur noch `?debug`).
- **Bleibt fest:** Kick-Puls (Zoom-Feder auf dem Kick, `js/12b` ohne Drehen/Schwanken), Aufbau (Zoom, Vignette, Farbe raus; die Spannung folgt dem gemessenen Aufbau
  `ak_build_strength`, ohne Messung die alte 8-Takte-Regel), Drop (Blitz 70 % und Zoom-Stoß).
- **Mitschnitt nur zum Testen** über die Adresse `…/new-milkdrop-/?mitschnitt` (in Safari öffnen). Ohne diesen Zusatz nimmt die App nie auf.
- **Fehler behoben: Bild in Streifen nach dem Hintergrund.** iOS meldete nach Rückkehr und Drehen eine sichtbare Höhe von 0 oder −59 px (Protokoll: „sichtbar 852×0“,
  danach „Auflösung: 1920×2“). Die App rechnete das Bild dann mit 2 Pixeln Höhe und zog es über den Schirm. Unsinnige Werte zählen jetzt nicht (`viewSize`, `js/04`).
- **Tests:** Werkstatt-, Schaltzentrale- und Shader-Flächen-Tests entfernt, neu: `bedienung` (keine Schalter, feste Werte, gespeicherte Werte unangetastet),
  `eigene` (7 Visuals in der Liste, Sterne bleiben), `puls` (Kick-Puls, Aufbau, Drop; kein Drehen/Schieben/Farbe), eigene Visuals in der echten Kopie (Shader verlinkt,
  Bild nicht schwarz), Bildgröße bei Höhe 0. Regression: weicht ein Preset ab, zeichnet der Test jetzt auch die Kopie ein zweites Mal (GitHub hatte nach dem Merge
  von Build 125 ein Preset einmal anders gezeichnet, in der Sandbox jedes Mal gleich); eine echte Abweichung der Kopie fällt weiter durch (nachgestellt).
- Geprüft in der Sandbox (Software-Grafik): Schnelltests grün, Browser-Test 109 von 109, Regression mit Teilmenge und nachgestellten Abweichungen; `vendor/` unverändert. Nicht am iPhone.
- Die Abschnitte „Schaltzentrale“, „Abwechslung“ (eigene Shader) und die Werkstatt-Hinweise weiter unten sind Geschichte (Stand bis Build 125).

## Build 125: Reparaturen nach der Durchsicht

- **Start ohne Google-Schriften:** Das Schriften-Stylesheet im Kopf blockierte alle Skripte, bis Google antwortete (bei schlechtem Empfang startete die App nicht). Es lädt jetzt nebenher; ohne Antwort gelten die Ersatzschriften. Der Offline-Speicher wird spätestens nach 6 s angemeldet.
- **Bildrate nach dem Hintergrund:** Auf dem iPhone kommt das erste Bild nach der Rückkehr vor dem Ereignis „wieder sichtbar“; die Messung über die versteckte Zeit ergab „tiefster Wert 2 fps“. Sie wird jetzt verworfen.
- **Hats-Glitzern** steigt auf einen Treffer mit 120 ms (vorher durch einen falschen Vergleich mit 500 ms).
- **Bild-Wächter bei langsamer App:** Ein Prüffenster gilt als voll, wenn seine Proben genug Zeit abdecken (bei normaler Geschwindigkeit wie vorher), nicht erst ab einer festen Probenzahl. Vorher urteilte der Wächter bei unter etwa 2 Bildern pro Sekunde nie (nachgestellt).
- **Stereo-Messung bei langsamen Bildern:** Liegen zwei Bilder weiter auseinander als das Stereo-Fenster (46 ms, also unter ca. 22 Bildern pro Sekunde), rutschten kurze Hi-Hats dazwischen durch und das Wechsel-Tempo (`ak_pan_speed`) fiel auf fast 0 (GitHub-Rechner 0,03 statt 0,2). Jetzt liest die App bis zu vier Fenster seit dem letzten Bild und nimmt das lauteste. Bei 22 Bildern pro Sekunde und mehr misst sie genau wie vorher (Sandbox: 0,20 / 0,28 vorher und nachher; bei 4 fps vorher 0,02, jetzt 0,19).
- **Messungen im Protokoll:** „Bild laden hielt … ms an“ (einzeln ab 120 ms) und alle 5 Minuten in „Leistung nach …“: Bild laden (Anzahl, Schnitt, längstes) und was der Bild-Wächter für das Auslesen braucht; in „Mix (letzte Minute)“, wie lange die Mix-Prüfung die Seite anhält.

## Mitschnitt: Video mit Ton (ab Build 122)

**Ab Build 125 ist der Mitschnitt ein Test-Schalter und in der Voreinstellung aus** (er kostet Leistung: in Build 123 gemessen 35 statt 56 fps). Einschalten: Werkstatt → Anzeige → „Mitschnitt“. Ein schon gespeicherter Schalterstand bleibt, wie er ist. Ohne Mitschnitt teilt der Knopf im Protokoll den Bildbogen.

Emmos Idee: statt Bildbogen ein Bildschirm-Mitschnitt, der nur auf Knopfdruck geteilt wird. Solange Musik läuft und der Schalter „Mitschnitt“ (Werkstatt,
Anzeige) an ist, nimmt die App ein kleines Video auf (640 px lange Seite, 30 Bilder/s, MP4 auf dem iPhone): was auf dem Schirm ist (wie der Bildbogen:
Milkdrop gespiegelt und mit Farbfilter, eigener Shader, Funken, Blitz; ab Build 123 auch Kick-Zoom, Drehen und Schwanken des Mischpults, gelesen aus dem
CSS-Transform, `bbXf`) und den Ton der Quelle (Datei, Sicherheits-Modus
oder Mikro). Ohne Musik pausiert die Aufnahme. Nichts wird gespeichert: die Teile liegen im Speicher, bis die App zu ist, behalten werden die letzten 140 MB
(ab Build 123 mit 0,7 Mbit/s Video ca. 30 Minuten). Jeder Teil ist eine eigene Videodatei unter 27 MB (Claude nimmt höchstens 30 MB pro Datei) bzw. höchstens 5 Minuten; beim Drehen des
Bildschirms beginnt ebenfalls ein neuer Teil. **Mehr → Protokoll → „Mitschnitt“** teilt die Videos, das ganze Protokoll und die Partitur-Blätter.
Kann der Browser nicht aufnehmen, heißt der Knopf weiter „Bildbogen“ und teilt den Bildbogen. Farbe: mit `ctx.filter` direkt (`bbScreen`), sonst
(Safari) über eine kleine WebGL-Fläche mit der Farbmatrix (`bbMatrix`). Test: Szenario `mitschnitt` (Sandbox-Videos mit ffmpeg geprüft: Bild und Ton da).

**Leer-Wächter (ab Build 123):** Der erste iPhone-Mitschnitt (4 Videos, 9 Minuten, mit ffmpeg vermessen) zeigte 4–8 % wirklich leere Bilder
(Helligkeit unter 8 von 255 und kaum Kontrast) in Strecken von 2 bis 6,4 s bei laufender Musik. Jetzt misst die App alle 0,25 s eine 32×15-Kopie des
Schirms; ist das Bild bei Musik (Klangrollen zusammen über 0,15) länger als 2,5 s leer, wird gewechselt, und das Bild kommt in dieser Sitzung nicht wieder
(`LEER`). Dunkle Bilder mit hellen Punkten zählen nicht (Kontrast). Nur mit echter Grafik und Auto-Wechsel. Protokoll: „Leer-Wächter: … s leer …“.
Jede Minute steht im Protokoll „Mitschnitt (letzte Minute): … Bilder/s ins Video, Zeichnen Ø … ms · App Ø … fps“ (im ersten Mitschnitt kamen nur 15–21 Bilder/s an).

**Bild-Wächter (ab Build 124):** Der Test ohne Eingreifen (Build 123) zeigte zwei Drop-Mixe, die in der Prüfung (erste 1,3 s) gut aussahen und danach
kippten: einer fiel alle ~5 s für 1,5–2,5 s auf Schwarz (35 % leer, Helligkeit Ø 9), einer wurde fast eine Minute Pastellfläche (Kontrast-Median 10).
Zusätzlich zur 2,5-s-Regel gilt jetzt: in 8 s mindestens 30 % leer und im Schnitt dunkel → „blinkt schwarz“; in 10 s mindestens 60 % mit Kontrast unter 14
(bei Helligkeit ab 40) → „flach“. Beides wechselt und merkt das Bild für die Sitzung (bei Mixen auch das Paar). Dunkle Bilder mit Inhalt bleiben.
**Mitschnitt schont das iPhone (ab Build 124):** 15 statt 30 Bilder/s (im Test: 23 ms pro Videobild, App fiel von 56 auf 35 fps, im Video kamen nur 17 Bilder/s an);
läuft die App unter 45 fps, nur 8 Bilder/s. Die Lastbremse fängt frisch an (`am-brake-v3`), weil sie während des teuren Mitschnitts Favoriten falsch heruntergestuft hat.

## Bildbogen: sehen, was auf dem Schirm war (ab Build 117)

Das Protokoll sagt, welches Bild lief, der Bildbogen zeigt, wie es aussah. Während Musik läuft, entsteht alle 5 s ein Vorschaubild (192 px breit, im Hochformat 112),
dazu bei jedem Bildwechsel eins kurz davor (rot beschriftet) und 3,2 s danach (blau). Gezeichnet wird, was auf dem Schirm ist: Milkdrop mit Farbfilter
(wenn der Browser `ctx.filter` kann, sonst steht „ohne Farbfilter“ im Kopf) und Spiegelung, eigener Shader, Funken und Ringe, Blitz. Nicht dabei: Zoom/Drehen des
Mischpults. Safari (iPhone) kann `ctx.filter` nicht: dort wird der Farbfilter ab Build 119 als Farbmatrix nachgerechnet (Kopf: „Farbe nachgerechnet“,
Abweichung zum echten Filter im Test 0–3 von 255). Die Bilder liegen nur im Speicher (JPEG, höchstens 360, ca. 25 Minuten), beim Neuladen sind sie weg.
**Mehr → Protokoll → „Bildbogen“** setzt sie zu Blättern zusammen (6 Spalten, 120 Bilder pro Blatt; unter jedem Bild Zeit wie im Protokoll, Track-Position,
Anlass oder Abschnitt, Preset-Name) und öffnet das Teilen-Menü (iPhone) bzw. lädt sie herunter. Ein Blatt hat typisch wenige hundert KB.
Gelesen wird die WebGL-Fläche direkt nach dem Zeichnen im selben Bild (`bbFrame` am Ende der Schleife in `js/09`). Test: Szenario `bildbogen`.

**Ab Build 121 mit Musik und Protokoll:** Jedes Vorschaubild hat unten links vier kleine Balken: Kick (rot), Acid (grün), Hats (blau), Pads (lila) im Moment
der Aufnahme (Klangrollen). Pro Track kommt ein **Partitur-Blatt** dazu: Abschnitte (Intro, Groove, Break, Aufbau, Drop, Outro), Kick/Acid/Hats/Pads Takt
für Takt aus der Partitur, Drops des Aufbau-Detektors (▲) und darunter jedes Vorschaubild als Strich (rot vor, blau nach einem Wechsel, mit Zeit wie im
Protokoll). „Bildbogen“ teilt alles zusammen: Bildbogen-Blätter, Partitur-Blätter und das **ganze Protokoll als Textdatei** (`LOG_ALL`, bis 20000 Zeilen;
das sichtbare Protokoll bleibt bei 400 Zeilen mit „ausgelassen“). Die Zeiten passen überall zusammen (Uhr seit Seitenstart, `stamp()`).
Musik selbst wird nicht geteilt: Claude kann sie nicht hören, die Partitur zeigt, was die App gehört hat.

## Abwechslung: Varianten und Spiegeln (ab Build 116)

Emmo: „es wiederholt sich oft, das Bild sieht jedes Mal gleich aus“.
- **Eigene Shader** (`acid-shader.js`) bekommen bei jedem Einblenden eine Variante: 8 Zufallszahlen (`u_v`, `u_w`, in `js/03` `shVar`). Jeder der 7 Shader nutzt sie
  (Zahl der Strahlen/Segmente/Wellen, Verdrehung, Größe, Drehrichtung, zweite Farbe). Die **Lichtwand** ändert Säulenzahl (12–31), Segmente (14–47), Aufbau
  (von unten / von der Mitte / Bass in der Mitte), Farbspanne, Lücken, Bogen, und in jedem Kästchen läuft ein Muster mit der Musik: Plasma (Mitten),
  Streifen im Tempo (Höhen), Ring (Kick), Funkeln (Hi-Hats, höchstens 3 Wechsel pro Sekunde), Wasser (Bass). Protokoll: „Eigener Shader · Variante: …“.
- **Milkdrop-Presets** werden beim Einblenden zufällig gespiegelt (30 % links/rechts, 12 % oben/unten, 8 % beides; CSS, kostet nichts). Schalter „Spiegeln“ in der Werkstatt.

## Mix: neue Bilder aus zwei Favoriten (ab Build 115)

Der Knopf **Mix** (neben dem Stern) kreuzt zwei Favoriten zu einem Bild, das es so noch nicht gab, wie die „mash“-Presets der Milkdrop-Szene:
- **Bewegung** von Elternteil A: Grundwerte (Zoom, Drehen, Verschiebung, Wellen …), Formeln und Warp-Shader.
- **Look** von Elternteil B: Comp-Shader (wie das Bild angemalt wird) und Look-Grundwerte (Gamma, Echo, Unschärfe, Invertieren …).
- **Formen** (Shapes, Waves) von A oder B.
Braucht B's Look q-Werte aus B's Formeln, laufen B's Formeln mit, und die q-Werte werden nach A's Formeln zurückgeschrieben. Lesen A und B dasselbe q, wird das Paar nicht gebaut.
Jeder Mix wird vorher unsichtbar geprüft (zweiter, kleiner Visualizer 128×72, 40 Bilder): nicht schwarz/trüb, nicht weiß, bewegt sich, keine Fehler. Sonst nächstes Paar (höchstens 8).
**Stern auf einem Mix = behalten:** gespeichert wird nur das Rezept (`nmd:mixe`: Namen der Eltern, Formen-Seite), beim Start wird der Mix neu gebaut und läuft dann wie jeder Favorit
in der automatischen Auswahl mit. Ohne Stern ist er nach dem Neuladen weg. Weniger als 2 Favoriten: Eltern zufällig. Mixe mit Stern gehen ab Build 131 in „Sichern/Laden“ mit.
Protokoll: „Mix: … Bewegung „A“, Look „B“ … geprüft (Helligkeit, Bewegung)“ bzw. „Mix verworfen (Grund)“. Test: Szenario `mix`.

**Auto-Mix (ab Build 118):** Ein geprüfter Mix liegt immer schon bereit: 3,5 s nach jedem Bildwechsel (Überblenden ist dann durch) wird im Hintergrund
der nächste gesucht und geprüft. Bei einem automatischen Wechsel (Abschnitt, Phrase, Zeit; nicht beim Wischen) wird er mit dem Anteil aus der Werkstatt
(Gruppe „Mix“, Regler „Auto-Mix“, Voreinstellung 35 %, 0 = nie, gespeichert unter `nmd:mix-anteil`) gezeigt, also auch genau auf dem Drop. Der Knopf nimmt
den bereitliegenden Mix sofort. Prüfgrenzen ab Build 119 nach Emmos Sternen: Helligkeit 16–220, Bewegung ab 5 (vorher 0,4: fast stehende Mixe kamen durch). Ab Build 120 nach seinem zweiten
Bildbogen auch Kontrast und Farbe: „blass“ (Helligkeit ab 185 und Kontrast unter 35) und „grau“ (Kontrast unter 15 und Farbe unter 12) fallen durch (`mixJudge`).
Bis zu 12 Versuche pro Suche, durchgefallene Paare werden bis zum Neuladen nicht noch einmal probiert. Protokoll: „Auto-Mix · drop: …“ und jede Minute „Mix (letzte Minute): …“.

## Klangrollen: die neuen Variablen

In Preset-Gleichungen heißen sie `a.<name>` (z. B. `a.kick_entry`), in Warp- und Comp-Shadern einfach `<name>` (z. B. `kick_entry`).
Die Namen legt **eine** Stelle fest: `AK_VAR_NAMES` in `vendor/butterchurn/butterchurn.js`. Die Werte rechnet `rollenFrame(t)` in
`js/08b-klangrollen.js` jedes Bild aus (Ergebnis im Objekt `AKV`), die Schleife gibt sie mit `viz.setExtraVars(AKV)` an Butterchurn.
Bisher läuft das an Butterchurn vorbei: `bass`, `mid`, `treb` und „Instrumente hören“ aus Acid bleiben genau wie vorher.

Rollen und Frequenzbereiche: **kick** 40–120 Hz · **acid** 300–3000 Hz (nur, wo sich der Klang bewegt, wie bei einer 303) ·
**hats** 6–16 kHz · **pads** 150–1500 Hz (je Frequenz nur, was mindestens 0,5 s durchgehend klingt, also gehaltene Akkorde und Flächen, nicht die 303; über etwa 1 s geglättet, Kick-Schläge ausgeblendet).
Der Kick zählt nur bei echten Schlägen (steiler Anstieg), nicht bei tiefem Bass im selben Band. Ab Build 104 zählt er mit Scan außerdem nur
auf den Schlägen des Rasters (rollende Basslines zwischen den Kicks zählten vorher mit). Ab Build 107 zählt das Pads-Band erst ab 300 Hz (gehaltene Basstöne und ihre Obertöne zählten vorher mit, iPhone-Protokoll: Pads fast immer 50–90 %) und ein Ton muss 0,75 s stehen bleiben.
Ab Build 105 wird auch Stereo gemessen (`akStereoStats`: Links und Rechts getrennt, ab 500 Hz; Mono-Quellen und das Mikrofon geben Position 0).
Pads zählen ab Build 104 nur, soweit der Klang im
Pads-Bereich wirklich gehalten ist („Gehaltenheit“, `AKCFG.padHeld`); vorher ergab jeder gleichmäßige Klangteppich etwa 0,8.

| Variable (R = kick, acid, hats, pads) | Bedeutung | Bereich |
|---|---|---|
| `R_env` | Lautstärke-Hüllkurve der Rolle, im Verhältnis zum Maximum der letzten 30 s (Gesamtlautstärke egal) | 0–1 |
| `R_hit` | einzelner Anschlag: springt auf seine Stärke und fällt schnell ab | 0–1 |
| `R_entry` | Impuls, wenn die Rolle **neu** dazukommt, nachdem sie mindestens 1 Takt gefehlt hat (nicht bei jedem Schlag) | 0–1 |
| `R_age` | wie frisch der letzte Einsatz ist: 1 = gerade neu, fällt in 8 Takten auf 0 | 0–1 |
| `R_build` | die Rolle wird über die letzten 2 Takte lauter (Aufbau) | 0–1 |
| `R_release` | die Rolle wird leiser oder verschwindet (Ausklingen), fällt über etwa 1 Takt | 0–1 |
| `acid_cutoff` | wie offen der 303-Filter ist (auf den eigenen Bereich der letzten 30 s bezogen) | 0–1 |
| `acid_squelch` | wie schnell sich der Filter gerade bewegt | 0–1 |
| `ak_bpm` | Tempo (gesucht nur zwischen 125 und 160) | BPM |
| `ak_beatphase` | Position im Schlag | 0–1 |
| `ak_bar` | Position im Takt (4/4) | 0–1 |
| `ak_barno` | laufende Taktnummer | 0, 1, 2 … |
| `ak_phrase` | Position in der 16-Takt-Phrase, gezählt ab Abschnittsbeginn | 0–1 |
| `ak_novelty` | wie stark sich der Klang gegenüber den letzten Sekunden ändert | 0–1 |
| `ak_section` | 0 = Groove, 1 = Break, 2 = Build-up, 3 = Drop | 0–3 |
| `acid_reso` | wie scharf die 303-Resonanz ist (Spitze im Acid-Band; ohne Acid 0) | 0–1 |
| `hats_density` | wie dicht die Hats kommen: nur Offbeats ca. 0,33, jede Sechzehntel ca. 0,8–1 | 0–1 |
| `pads_pitch` | Tonhöhe der gehaltenen Töne: 0 = tief/düster (150 Hz), 1 = hoch/hell (1500 Hz); ohne Pads bleibt der letzte Wert und gleitet langsam zu 0,5 | 0–1 |
| `ak_pan` | Stereo-Position der Mitten und Höhen (ab 500 Hz): −1 links … 0 Mitte … +1 rechts. Folgt Ping-Pong-Effekten (Hats, Synth-Töne, die von links nach rechts wandern) | −1…+1 |
| `ak_pan_speed` | wie schnell die Position die Seite wechselt: 0 = steht, 0,25 = ein Wechsel pro Schlag, 0,5 = zwei, 1 = jede Sechzehntel | 0–1 |
| `ak_width` | Breite des Stereobilds in den Mitten und Höhen: 0 = Mono, 1 = sehr breit | 0–1 |
| `ak_build_strength` | gemessener Aufbau vor dem nächsten Drop (Aufbau-Detektor, nur mit Scan) | 0–1 |
| `ak_drop_strength` | Stärke des nächsten Drops ab Beginn seiner Pause (lange Pause und großer Aufbau = stark), nach dem Drop bleibt sie bis zur nächsten Pause stehen; nur mit Scan | 0–1 |

Abschnitte: **Break**, wenn der Kick mindestens 1 Takt fehlt. **Build-up**, wenn danach (frühestens 2 Takte im Break) Hi-Hats oder Acid
anwachsen oder sich der Klang stark ändert und der Kick weiter fehlt. **Drop**, wenn der Kick nach mindestens 4 Takten Break zurückkommt
(bei kürzerer Lücke: Groove). Der Drop hält 8 Takte, dann Groove. Liegt ein Scan des Tracks vor, kommen Tempo, Schlag, Takt, Phrase
**und der Abschnitt** aus dem Scan (der kennt den ganzen Track und war auf dem iPhone zuverlässiger). Die Regeln oben gelten dann fürs Mikrofon
und bis der Scan fertig ist. Jede Minute mit Musik steht eine Zeile „Klangrollen-Messung“ im Protokoll (Mittel und Maximum je Rolle, Einsätze, Abschnitte). Alle Zahlen (Bänder, Schwellen, Takte, Rauschboden, Tempo-Bereich …) stehen mit Erklärung im Objekt **`AKCFG`** oben in
`js/08b-klangrollen.js`.

**Zum Prüfen:** In „Mehr“ → „Werkstatt“ → „Anzeige“ gibt es den Knopf **„Klangrollen-Anzeige“** (oder `?debug` an die Adresse hängen).
Unten links erscheinen Balken für Kick, Acid, Hats und Pads, „ACID NEU“ usw. beim Einsatz, Tempo, Abschnitt und Rechenzeit.
Ist die Anzeige aus, kostet sie nichts. Alle 5 Minuten steht die Rechenzeit der Analyse im Protokoll.

Wichtig für die Lautstärke: Die Werte beziehen sich auf das Maximum der letzten 30 Sekunden. Wird es mitten im Track plötzlich viel leiser,
sind die Werte darum etwa 30 Sekunden lang kleiner, danach wieder normal.

## Prüfen

Läuft bei jedem Push als GitHub-Aktion (`.github/workflows/pruefen.yml`). Von Hand:

- Schnell (nur Node): `node test/files.test.js`, `node test/analyse.test.js`, `node test/aufbau.test.js` (Prüfdaten), `node test/klangrollen-namen.test.js`
  (die 41 Namen kommen in keinem der 367 Standard-Presets vor).
- Im Browser (Chromium über Playwright, ohne Internet):
  `PLAYWRIGHT_MODULE=… CHROMIUM_PATH=… node test/browser.js [Szenario,...]`: alle Acid-Prüfungen (Start, Bedienung, Shader, Scan, Offline,
  Notaus, Hänger-Wächter, Lastbremse …) und neu `klangrollen` (künstliche Tracks aus `test/gen-track.js`: Kick durchgehend, Kick-Lücke,
  neue 303, voll gegen halb laut), `klangrollenLive`, `echtbutterchurn` (mit der echten Kopie statt Attrappe) und ab Build 102
  `startsperre`, `speicher`, `notfall` (Partitur: erst analysieren, dann spielen; Speicher und Aufräumen; Analyse scheitert), `stereoLive`, ab Build 131 `rezepte` (Mixe und Varianten mit Stern: Neustart, ausblenden, Sichern/Laden).
- `node test/butterchurn-regression.js`: alle 367 Presets mit dem Original und mit der Kopie zeichnen und die Pixel vergleichen (dauert etwa 8 Minuten).

Geprüft wird in einer Sandbox mit Software-Grafik. Ob es auf dem Handy flüssig läuft (60 fps auf dem iPhone 15 Pro), zeigt nur ein echter Lauf:
Protokoll → „Letzter Lauf“ bzw. „Kopieren“ nach etwa 10 Minuten.

## Lizenzen

- Butterchurn 2.6.7 und butterchurn-presets 2.4.7: © Jordan Berg, MIT-Lizenz (`vendor/butterchurn/LICENSE`, `vendor/butterchurn-presets/LICENSE`).
  Die Butterchurn-Kopie ist verändert, siehe `vendor/butterchurn/NOTICE.md`.
- Die Milkdrop-Presets in den Paketen stammen von vielen Autorinnen und Autoren der Milkdrop-Szene (Namen stehen im Preset-Namen).
- Alles andere: aus Acid Milkdrop übernommen bzw. für new-milkdrop- geschrieben.
