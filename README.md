# Athletik – Sprungplan

Offline-Web-App (PWA) für den persönlichen Athletikplan im Ultimate Frisbee: höher springen, Luftkämpfe gewinnen.
Läuft komplett auf dem iPhone, ohne Server, ohne Login. Alle Daten bleiben auf dem Gerät.

**Funktionen**

- **Heute:** Phase, „Woche X von Y“, Deload-Hinweis, Testtag-Banner und die Einheit des Tages.
- **Sätze protokollieren:** Wiederholungen bzw. Sekunden, Gewicht und Haken. Alles wird sofort gespeichert. Das Gewicht wird mit dem zuletzt eingetragenen Wert vorausgefüllt.
- **Übung zeigen:** Unter jeder Übung im Tagesplan zeigt eine kurze Animation mit Strichfigur (Seitenansicht), wie die Übung geht, mit passender Beschriftung zur jeweiligen Phase (z. B. „Hüfte nach hinten und unten“). Mit **Pause**/**Abspielen** und **Zeitlupe**. Läuft nur, solange sie sichtbar ist, funktioniert offline und im Dark Mode. Ist „Bewegung reduzieren“ eingeschaltet, startet sie angehalten.
- **Pausentimer:** startet nach jedem abgehakten Satz und läuft auch korrekt weiter, wenn die App im Hintergrund war. Der Bildschirm bleibt während der Pause an.
- **Plan:** Phasen → Wochen → Tage. Vergangene Tage lassen sich nachtragen.
- **Tests:** CMJ, Anlauf-Reichhöhe und Standweitsprung (bester von 3 Versuchen), mit Verlaufsdiagramm und 75-cm-Ziellinie.
- **Messen (Testversion):** prüft, mit welcher Bildrate die App deine Zeitlupen-Videos bekommt – Vorbereitung für die Sprunghöhenmessung per Video.
- **Verlauf:** bester Satz pro Einheit für jede Übung.
- **Mehr:** Sicherung exportieren und importieren, neuen Trainingsplan importieren.

---

## 1. Lokal testen (Mac)

```bash
cd ~/Desktop/fitness_app
python3 -m http.server 8000
```

Dann im Browser <http://localhost:8000> öffnen.
In Safari zeigt **Entwickler → Responsive Design-Modus** die iPhone-Ansicht. (Das Menü „Entwickler“ ggf. unter Safari → Einstellungen → Erweitert einschalten.)

> **Achtung, Offline-Cache:** Der Service Worker liefert die App aus seinem Cache.
> Nach Änderungen an den Dateien siehst du deshalb weiter die alte Version, bis du eines davon machst:
>
> - In `sw.js` die `VERSION` erhöhen und die Seite neu laden. Dann erscheint das Banner „Update verfügbar – neu laden“.
> - In Chrome: Entwicklertools → Application → Service Workers → „Update on reload“ anhaken.
> - In Safari: Entwickler → Cache-Speicher leeren und Website-Daten löschen.

**Unit-Tests** (Planlogik, Validierung, Timer, Diagramme, Animationen). Einmalig Node.js installieren, dann die Tests starten:

```bash
brew install node
node --test
```

Node wird nur für die Tests gebraucht, nicht für die App selbst.

---

## 2. Veröffentlichen mit GitHub Pages (kostenlos)

1. Auf <https://github.com/new> ein neues Repository anlegen, z. B. `athletik`.
   Für kostenloses GitHub Pages muss es **öffentlich** sein. Der Code ist dann sichtbar, deine Trainingsdaten aber nicht, denn die liegen nur auf dem iPhone.
2. Den Projektordner hochladen (im Terminal):

   ```bash
   cd ~/Desktop/fitness_app
   git init
   git add .
   git commit -m "Initial version of the training PWA"
   git branch -M main
   git remote add origin https://github.com/<DEIN-NAME>/athletik.git
   git push -u origin main
   ```

3. Im Repository auf GitHub: **Settings → Pages**.
   - *Source:* **Deploy from a branch**
   - *Branch:* **main**, Ordner **/ (root)** → **Save**
4. Nach 1–2 Minuten ist die App erreichbar unter
   `https://<DEIN-NAME>.github.io/athletik/`
   (der Fortschritt ist unter dem Reiter **Actions** zu sehen).

Alle Pfade in der App sind relativ, deshalb funktioniert sie im Unterordner `/athletik/` ohne Anpassung.
Die leere Datei `.nojekyll` sorgt dafür, dass GitHub die Dateien unverändert ausliefert.

---

## 3. Auf dem iPhone installieren

1. Die Adresse `https://<DEIN-NAME>.github.io/athletik/` in **Safari** öffnen.
2. Unten auf **Teilen** (Quadrat mit Pfeil) tippen → **Zum Home-Bildschirm** → **Hinzufügen**.
   (Steht es nicht direkt im Menü: im Teilen-Menü nach unten scrollen bzw. „Aktionen bearbeiten“.)
3. Die App **einmal vom Home-Bildschirm aus öffnen, solange du Internet hast**. Dabei werden alle Dateien für den Offline-Betrieb gespeichert.
   Danach funktioniert die App auch im Flugmodus.

**Wichtig zu den Daten:**

- **Nur in der installierten App protokollieren.** Die App auf dem Home-Bildschirm hat einen *eigenen* Speicher, getrennt von Safari. Was du in einem Safari-Tab einträgst, siehst du in der installierten App nicht.
- **Wer das Icon vom Home-Bildschirm löscht, löscht auch alle Einträge.** Vorher eine Sicherung exportieren.
- iOS kann Daten von Web-Apps löschen, die sehr lange nicht benutzt wurden. Deshalb regelmäßig sichern (siehe unten). Unter **Mehr** steht, ob iOS den Speicher als „dauerhaft“ bestätigt hat. Ab 14 Tagen ohne Sicherung erinnert die App daran.

### Pausentimer auf dem iPhone

- Während einer Pause bleibt der Bildschirm an (Screen Wake Lock). Falls das bei deiner iOS-Version nicht klappt, unter *Einstellungen → Anzeige & Helligkeit → Automatische Sperre* einen längeren Wert wählen.
- Der Piepton kommt nur, wenn die App im Vordergrund ist und der Stummschalter aus ist. Web-Apps dürfen im Hintergrund keinen Ton abspielen, und das iPhone vibriert bei Web-Apps nicht.
- Die Restzeit wird aus Zeitstempeln berechnet. Wechselst du kurz in eine andere App, stimmt der Countdown beim Zurückkommen trotzdem.
- Timer-Bedienung: **Minimieren** oder Tippen neben das Fenster macht ihn zu einer kleinen Blase, damit du den nächsten Satz eintragen kannst.

---

## 4. Datensicherung

**Exportieren:** *Mehr → Sicherung exportieren.* Auf dem iPhone öffnet sich das Teilen-Menü.
Dort **„In Dateien sichern“** wählen (z. B. iCloud Drive) oder die Datei per AirDrop/Mail verschicken.
Am Mac wird die Datei stattdessen heruntergeladen. Die Sicherung enthält alle Sätze und Testergebnisse als JSON.

**Importieren:** *Mehr → Sicherung importieren* → Datei in der Dateien-App auswählen.
Die Datei wird zuerst geprüft. Danach wählst du:

- **Zusammenführen:** Vorhandene Einträge bleiben. Gibt es denselben Eintrag (gleiches Datum, gleiche Übung, gleicher Satz) doppelt, gewinnt der neuere.
- **Ersetzen:** Alles Vorhandene wird gelöscht und durch die Sicherung ersetzt (mit Rückfrage).

---

## 5. Trainingsplan ändern

### a) Ohne neue Veröffentlichung (direkt auf dem iPhone)

1. `TrainingPlan.json` bearbeiten (am Mac) und z. B. in iCloud Drive speichern.
2. In der App: *Mehr → Neuen Plan importieren* → Datei auswählen.
3. Die App prüft den Plan. Bei Fehlern zeigt sie, was nicht stimmt, z. B. „startDate … ist kein Montag“ oder „sessionId … gibt es in dieser Phase nicht“.
4. **Plan übernehmen.** Alle bisherigen Einträge bleiben erhalten, denn sie hängen an Übungs-ID und Datum, nicht an der Position im Plan.
   Behalte deshalb die `id` einer Übung bei (z. B. `back-squat`), damit der Verlauf weiterläuft.

Der importierte Plan bleibt aktiv, bis du *Mehr → Mitgelieferten Plan verwenden* tippst, auch nach App-Updates.
Kommt mit einem Update ein geänderter mitgelieferter Plan, zeigt *Mehr* einen Hinweis.

### b) Mit neuer Veröffentlichung

`TrainingPlan.json` im Projekt ändern und wie unter „Update veröffentlichen“ ausrollen.

---

## 6. Update veröffentlichen

1. Dateien ändern.
2. **In `sw.js` die `VERSION` erhöhen**, z. B. von `'2026-11-24.1'` auf `'2026-12-01.1'`.
   Ohne diesen Schritt behalten die iPhones die alte Version im Cache.
3. Neue Dateien (z. B. eine neue `js/views/…`-Datei) zusätzlich in die Liste `ASSETS` in `sw.js` eintragen, sonst fehlen sie offline.
4. Hochladen:

   ```bash
   git add .
   git commit -m "Describe the change"
   git push
   ```

5. Nach 1–2 Minuten die App auf dem iPhone öffnen (mit Internet). Oben erscheint **„Update verfügbar – neu laden“**. Tippen, fertig.
   Kommt das Banner nicht: App ganz schließen (vom App-Umschalter wegwischen) und neu öffnen. iOS sucht beim Öffnen nach Updates.

Deine Einträge bleiben bei Updates erhalten.

---

## Projektstruktur

```
index.html              App-Gerüst, Tab-Leiste, Apple-Meta-Tags
styles.css              Layout (mobil zuerst, Dark Mode, Safe Areas)
manifest.webmanifest    PWA-Manifest
sw.js                   Service Worker (VERSION + ASSETS-Liste)
TrainingPlan.json       Der Trainingsplan (einzige Quelle)
icons/                  App-Icon (SVG + PNG 192/512, apple-touch-icon 180)
js/plan.js              Reine Planlogik: Datum, Phase, Woche, Deload, Vorgaben
js/validate.js          Prüfung von Plan und Sicherung, Zusammenführen
js/stats.js             Auswertungen (bester Satz, Testreihen)
js/svgchart.js          Selbst gezeichnete SVG-Diagramme
js/timerstate.js        Reine Timer-Berechnung (Zeitstempel)
js/timer.js             Timer-Oberfläche, Wake Lock, Ton
js/jump.js              Reine Sprung-Mathematik: Flugzeit → Höhe, Bildrate, Bildschritte
js/anim.js              Reine Animations-Engine: Skelett, IK, Keyframes → SVG-Formen pro Bild
js/exercise-anims.js    Animationen aller Übungen (Schlüssel = Übungs-ID im Plan)
js/animview.js          Animation im DOM: SVG aufbauen, abspielen, Pause, Zeitlupe
js/db.js, js/logs.js    IndexedDB-Speicher
js/views/…              Bildschirme (Heute/Tag, Plan, Tests, Messen, Verlauf, Mehr)
tests/                  Unit-Tests für node --test
dev/anim-preview.html   Entwicklerseite: alle Animationen untereinander (nicht in der App verlinkt)
package.json            Nur für node --test (keine Abhängigkeiten)
```

## Übungs-Animationen

Die Animationen sind kein GIF und kein Video, sondern werden aus wenigen Keyframes pro Übung in SVG berechnet
(ein paar KB, offline verfügbar, scharf in jeder Größe, Farben folgen dem Dark Mode).

- **Neue Übung im Plan:** Hat eine Übungs-ID keine Animation, erscheint der Knopf „Übung zeigen“ einfach nicht.
- **Animation ändern oder ergänzen:** in `js/exercise-anims.js`. Das Format steht oben in `js/anim.js`.
- **Ansehen:** lokal den Server starten (siehe oben) und `http://localhost:8000/dev/anim-preview.html` öffnen.
  Der Regler unter jeder Animation springt zu einem Zeitpunkt, um einzelne Bilder zu prüfen.
- `node --test` prüft u. a., dass jede Übung im Plan eine Animation hat, die Gliedmaßen ihre Länge behalten,
  Knie und Ellbogen nicht falsch herum knicken, nichts im Boden versinkt und fixierte Füße nicht rutschen.

## Messen: Sprunghöhe per Video

**Flugzeit-Methode:** Sprung in Zeitlupe filmen, Absprung und Landung markieren, die App rechnet
**h = g · t² / 8** (z. B. 0,75 s Flugzeit → 69 cm). Mit 240 fps liegt die Genauigkeit bei etwa **± 1 cm**.

**Filmen**

1. Einmalig *Einstellungen → Kamera → Slo-Mo aufnehmen* auf **240 fps** stellen.
2. Handy auf den Boden, ca. 2 m entfernt, Füße gut sichtbar. Kamera-App → **Zeitlupe** → Aufnahme starten,
   springen, stoppen. Den Sprung **ungefähr in der Mitte** der Aufnahme machen.
3. Landen wie beim Absprung: Beine gestreckt, auf den Zehen (gebeugte Knie bei der Landung verlängern die Flugzeit).

**Video wählen – zwei Wege**

- **Einfach – Mediathek:** *Messen → Video auswählen* → Video aus der Mediathek.
  iOS liefert dann ein 30-fps-Video, in dem die Zeitlupe 8× verlangsamt ist (7 s Aufnahme → ca. 40 s Video).
  Die App fragt nach dem Faktor; **„Zeitlupe 8×“** lassen (bei 120-fps-Zeitlupe „4×“).
  Wichtig: Der Sprung muss im verlangsamten Teil liegen – Anfang und Ende des Videos laufen normal schnell.
- **Original – Dateien:** in *Fotos* teilen → **Optionen → Alle Fotodaten** → **In Dateien sichern**,
  dann *Messen → Video auswählen → Durchsuchen*. Die App liest 240 fps direkt aus der Datei, keine Umrechnung.

**Messen**

1. Mit dem Schieberegler grob zum Sprung, dann mit **◀ 1 / 1 ▶** Bild für Bild.
2. **Absprung** tippen beim **ersten Bild, in dem beide Füße in der Luft sind**.
3. **Landung** tippen beim **ersten Bild mit Bodenkontakt**.
4. Höhe ablesen. Unplausible Flugzeiten (unter 0,2 s oder über 0,9 s) werden markiert.
5. **„Als … -Versuch speichern (heute)“** legt das Ergebnis als CMJ-Versuch unter *Tests* ab
   (freier Versuch; sind alle 3 belegt, wird der schwächste ersetzt, falls der neue besser ist).

**Kontrolle der Umrechnung (optional):** Einen Ball aus genau **1 m** Höhe fallen lassen und in Zeitlupe filmen.
Absprung = erstes Bild nach dem Loslassen, Landung = erstes Bild am Boden: die Zeit sollte **ca. 0,45 s** sein.

Die Bildrate und die genauen Zeiten jedes Bildes liest `js/mp4.js` direkt aus der MOV/MP4-Datei.
