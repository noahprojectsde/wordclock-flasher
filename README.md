# WordClock Installer

Webseite, mit der sich die WordClock-Firmware ohne Programmierumgebung direkt im Browser auf den Wemos D1 mini (ESP8266) spielen lässt.

**→ https://noahprojectsde.github.io/wordclock-flasher/**

Benötigt Chrome oder Edge am Computer (Web Serial). Unter Android klappt es mit Chrome und USB-OTG-Adapter (WebUSB, CH340).

## So funktioniert es

- `site/` ist die Seite: eigene Oberfläche auf Basis von [esptool-js](https://github.com/espressif/esptool-js), ohne Framework.
- Die Firmware kommt aus dem neuesten Release von [noahprojectsde/Multilayout-ESP-Wordclock](https://github.com/noahprojectsde/Multilayout-ESP-Wordclock) (Asset `wordclock-esp8266.bin`).
- `.github/workflows/deploy.yml` baut die Seite mit dieser Firmware und veröffentlicht sie per GitHub Pages:
  - bei jedem Push auf `main`,
  - sofort nach einem Firmware-Release (`repository_dispatch` vom Firmware-Repo),
  - per Hand (optional mit Release-Tag),
  - alle sechs Stunden als Rückfall, nur wenn ein neueres Release da ist.
- Die Quelle lässt sich über die Repository-Variable `FIRMWARE_REPO` ändern.

`manifest.json` hat das Format von ESP Web Tools, die erzeugten Dateien funktionieren also auch mit deren Install-Button.

## Lokal testen

```sh
npm ci
node build.mjs --firmware pfad/zur/firmware.bin --version test
npm run serve   # http://localhost:8000
```

Web Serial funktioniert auf `localhost` auch ohne HTTPS.

## Installationsarten

- **Neu**: löscht den kompletten Flash (auch WLAN-Daten), dann Firmware. Für die erste Installation oder den Umstieg von anderer Firmware.
- **Update**: schreibt nur die Firmware, WLAN und Einstellungen bleiben.
- **Eigene Datei**: beliebige `.bin` für den ESP8266, z. B. ein Testbuild.
