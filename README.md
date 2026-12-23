<p align="right">
	<a href="https://wiki.noahprojects.de">
		<picture>
			<source media="(prefers-color-scheme: dark)" srcset="docs/noahprojects-dark.png">
			<img src="docs/noahprojects-light.png" alt="noahprojects" height="22">
		</picture>
	</a>
</p>

# WordClock Installer

Firmware für die WordClock direkt im Browser auf den Wemos D1 mini spielen – ohne Arduino IDE, ohne PlatformIO, ohne Kommandozeile. Uhr per USB anstecken, Knopf drücken, fertig.

**→ [noahprojectsde.github.io/wordclock-flasher](https://noahprojectsde.github.io/wordclock-flasher/)**

<picture>
	<source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
	<img src="docs/screenshot-light.png" alt="Installationsseite: links die Front der Uhr mit Live-Zeit, rechts die Schritte Anschließen, Installieren, WLAN" width="100%">
</picture>

## Was die Seite kann

| | |
|---|---|
| **Live-Front** | Links läuft die 11 × 11-Front mit der aktuellen Uhrzeit. Beim Flashen füllt sie sich Buchstabe für Buchstabe als Fortschrittsanzeige. |
| **Neu oder Update** | *Neu* löscht vorher den kompletten Speicher (erste Installation, Umstieg von anderer Firmware). *Update* schreibt nur die Firmware, WLAN und Einstellungen bleiben. |
| **Testversion** | Gibt es ein Pre-Release, das neuer ist als das letzte normale Release, erscheint die Auswahl *Version: Aktuell / Testversion*. Standard bleibt das letzte normale Release; ohne Pre-Release fehlt die Auswahl. |
| **Eigene Datei** | Optional eine beliebige ESP8266-`.bin` flashen, z. B. einen Testbuild. |
| **Hilfe eingebaut** | Treiber-Links für CH340 und CP2102, Fehlermeldungen in Klartext statt Stacktrace. |
| **WLAN per QR-Code** | Nach dem Flashen den Code scannen und das Handy ist im Einrichtungs-WLAN der Uhr. |
| **Hell / Dunkel** | Folgt dem System, umschaltbar per Sonne/Mond – im gleichen Look wie die Weboberfläche der Uhr. |
| **Android** | Chrome mit USB-OTG-Adapter (WebUSB, CH340). |

## Installation in vier Schritten

1. **Anschließen** – USB-*Daten*kabel in den Micro-USB-Anschluss des D1 mini und in den Computer.
2. **Installieren** – Seite in **Chrome** oder **Edge** öffnen, *Verbinden & installieren*, Gerät in der Liste wählen. Dauert etwa eine Minute.
3. **WLAN einrichten** – mit dem WLAN **WordClock-Setup** verbinden (ohne Passwort). Die Einrichtungsseite öffnet sich, dort das Heimnetz eintragen.
4. **Fertig** – die Uhr ist unter [wordclock.local](http://wordclock.local) erreichbar. Zusätzlich hat sie immer ihr eigenes WLAN **Wordclock** (Passwort `word1234clock!`, Adresse `http://4.3.2.1`).

Firefox und Safari können nicht auf USB zugreifen.

## Wie es funktioniert

```
Release im Firmware-Repo ──► release.yml baut wordclock-esp8266.bin ──► Asset am Release
                                                                            │
wordclock-flasher ◄── deploy.yml holt das neueste Asset, baut die Seite ◄───┘
        │
        └──► GitHub Pages
```

- `site/` – die Seite: HTML, CSS und zwei ES-Module, kein Framework. Das Flashen übernimmt [esptool-js](https://github.com/espressif/esptool-js).
- `build.mjs` – setzt Seite, Bibliotheken, Firmware und `manifest.json` zu einem statischen Ordner zusammen.
- `.github/workflows/deploy.yml` – veröffentlicht per GitHub Pages:
  - bei jedem Push auf `main`,
  - sofort nach einem Firmware-Release (`repository_dispatch`, wenn im Firmware-Repo das Secret `INSTALLER_DISPATCH_TOKEN` gesetzt ist),
  - per Hand unter *Actions → Deploy installer* (optional mit Release-Tag),
  - stündlich als Rückfall, aber nur wenn ein neueres Release oder Pre-Release da ist.

Die Firmware kommt aus [noahprojectsde/Multilayout-ESP-Wordclock](https://github.com/noahprojectsde/Multilayout-ESP-Wordclock/releases); eine andere Quelle lässt sich über die Repository-Variable `FIRMWARE_REPO` setzen. `manifest.json` hat das Format von ESP Web Tools, die erzeugten Dateien funktionieren also auch mit deren Install-Button.

## Lokal testen

```sh
npm ci
node build.mjs --firmware pfad/zur/firmware.bin --version test
npm run serve   # http://localhost:8000
```

Web Serial funktioniert auf `localhost` auch ohne HTTPS.

## Neue Version veröffentlichen

Im Firmware-Repo einen Release anlegen. Der Rest läuft automatisch.

Ein Pre-Release (Haken *Pre-release*) wird nur als *Testversion* angeboten; `/releases/latest`, also der Standard der Seite und die Fernwartung, ignoriert es. Ohne `INSTALLER_DISPATCH_TOKEN` im Firmware-Repo erscheint es spätestens nach der nächsten stündlichen Prüfung (`:17`) oder sofort per *Actions → Deploy installer → Run workflow*.

---

<sub>
WordClock by <a href="https://wiki.noahprojects.de">noahprojects</a> ·
Firmware basiert auf <a href="https://github.com/ESPWortuhr/Multilayout-ESP-Wordclock">ESPWortuhr/Multilayout-ESP-Wordclock</a> ·
Flashen mit <a href="https://github.com/espressif/esptool-js">esptool-js</a> (Apache-2.0) ·
QR-Codes mit <a href="https://github.com/kazuhikoarase/qrcode-generator">qrcode-generator</a> (MIT)
</sub>
