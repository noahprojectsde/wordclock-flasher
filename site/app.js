/*
 * WordClock installer: flashes the firmware from manifest.json onto an
 * ESP8266 via Web Serial (Chrome/Edge desktop) or WebUSB (Chrome on Android,
 * CH340 only). Uses esptool-js; the call sequence follows ESP Web Tools.
 */

import { ESPLoader, Transport, WebUSBSerialPort } from "./vendor/esptool.js";
import qrcode from "./vendor/qrcode.mjs";
import { Front } from "./front.js";

const SETUP_SSID = "WordClock-Setup";
const CHIP = "ESP8266";
const BAUDRATE = 115200;

const $ = id => document.getElementById(id);
const front = new Front($("grid"), $("cap"));
const ui = {
	install: $("install"),
	status: $("status"),
	bar: $("bar"),
	log: $("log"),
	logWrap: $("log-wrap"),
	meta: $("fw-meta"),
	modeHint: $("mode-hint"),
	file: $("file"),
	fileName: $("file-name")
};

const MODE_HINTS = {
	fresh: "Löscht den kompletten Speicher, auch gespeicherte WLAN-Daten. Richtig für die erste Installation " +
		"oder wenn vorher eine andere Firmware auf der Uhr war.",
	update: "Spielt nur die neue Firmware auf. WLAN und Einstellungen bleiben erhalten."
};

let mode = "fresh";
let busy = false;
let manifest = null;
let channel = "stable";
let firmwarePromise = null;
const firmwares = {};
let customFirmware = null;

/* ---------- Theme ---------- */

$("theme").addEventListener("click", () => {
	const root = document.documentElement;
	const dark = root.dataset.theme
		? root.dataset.theme === "dark"
		: matchMedia("(prefers-color-scheme: dark)").matches;
	root.dataset.theme = dark ? "light" : "dark";
	try { localStorage.setItem("theme", root.dataset.theme); } catch (e) { /* storage blocked */ }
});

/* ---------- Mode ---------- */

const modeButtons = document.querySelectorAll(".opts [data-mode]");
function setMode(next) {
	mode = next;
	modeButtons.forEach(button => {
		const on = button.dataset.mode === next;
		button.classList.toggle("on", on);
		button.setAttribute("aria-checked", String(on));
	});
	ui.modeHint.textContent = MODE_HINTS[next];
}
modeButtons.forEach(button => button.addEventListener("click", () => !busy && setMode(button.dataset.mode)));
setMode("fresh");

const channelButtons = document.querySelectorAll("[data-channel]");
channelButtons.forEach(button => button.addEventListener("click", () => {
	if (!busy && firmwares[button.dataset.channel]) selectChannel(button.dataset.channel);
}));

/* ---------- QR code for the setup WiFi ---------- */

function renderQr() {
	const qr = qrcode(0, "M");
	qr.addData(`WIFI:T:nopass;S:${SETUP_SSID};;`);
	qr.make();
	$("qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

/* ---------- Status and log ---------- */

function status(text, kind = "") {
	ui.status.textContent = text;
	ui.status.className = "status " + kind;
}

function log(line) {
	ui.logWrap.hidden = false;
	ui.log.textContent += line + "\n";
	ui.log.scrollTop = ui.log.scrollHeight;
}

const terminal = {
	clean() { /* keep the whole log */ },
	writeLine(data) { log(data); },
	write(data) { ui.log.textContent += data; }
};

function progress(percent) {
	ui.bar.hidden = false;
	ui.bar.classList.toggle("busy", percent === null);
	ui.bar.firstElementChild.style.width = percent === null ? "" : percent + "%";
}

/* ---------- Firmware ---------- */

// "stable" is the latest release; "test" the newest pre-release, if the page has one.
function selectChannel(next) {
	channel = next;
	const { version, promise } = firmwares[next];
	firmwarePromise = promise;
	const label = next === "test" ? "Testversion" : "Firmware";
	ui.meta.textContent = `${label} ${version}`;
	promise.then(data => {
		if (channel === next) ui.meta.textContent = `${label} ${version} · ${Math.round(data.length / 1024)} KB`;
	}).catch(() => { /* reported on install */ });
	channelButtons.forEach(button => {
		const on = button.dataset.channel === next;
		button.classList.toggle("on", on);
		button.setAttribute("aria-checked", String(on));
	});
	$("channel-hint").hidden = next !== "test";
}

async function loadManifest() {
	try {
		const response = await fetch("manifest.json", { cache: "no-cache" });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		manifest = await response.json();
		const build = manifest.builds.find(b => b.chipFamily === CHIP);
		if (!build) throw new Error("Kein ESP8266-Build im Manifest");
		firmwares.stable = {
			version: manifest.version,
			promise: fetchFirmware(new URL(build.parts[0].path, response.url))
		};
		if (manifest.test) {
			// Fetched only when chosen, so the normal page load stays as it was.
			let promise = null;
			firmwares.test = {
				version: manifest.test.version,
				get promise() { return promise ||= fetchFirmware(new URL(manifest.test.path, response.url)); }
			};
			$("channel-row").hidden = false;
		}
		selectChannel("stable");
	} catch (err) {
		ui.meta.textContent = "Firmware nicht gefunden";
		status("Die Firmware konnte nicht geladen werden. Bitte die Seite neu laden. (" + err.message + ")", "err");
	}
}

async function fetchFirmware(url) {
	const response = await fetch(url, { cache: "no-cache" });
	if (!response.ok) throw new Error(`Download der Firmware fehlgeschlagen (HTTP ${response.status})`);
	return checkImage(new Uint8Array(await response.arrayBuffer()));
}

function checkImage(data) {
	// ESP8266 application images start with the magic byte 0xE9.
	if (data.length < 4096 || data[0] !== 0xE9) {
		throw new Error("Das ist keine gültige ESP8266-Firmware (.bin).");
	}
	return data;
}

ui.file.addEventListener("change", async () => {
	const file = ui.file.files[0];
	customFirmware = null;
	if (!file) {
		ui.fileName.textContent = "auswählen";
		return;
	}
	try {
		customFirmware = checkImage(new Uint8Array(await file.arrayBuffer()));
		ui.fileName.textContent = file.name;
		status(`Eigene Datei wird installiert: ${file.name} (${Math.round(file.size / 1024)} KB)`);
	} catch (err) {
		ui.file.value = "";
		ui.fileName.textContent = "auswählen";
		status(err.message, "err");
	}
});

/* ---------- Port ---------- */

const hasSerial = "serial" in navigator;
const hasUsb = "usb" in navigator;

function requestPort() {
	// Must be the first await of the click handler (user activation).
	if (hasSerial) return navigator.serial.requestPort();
	return WebUSBSerialPort.requestPort();
}

function explain(err, stage) {
	const message = String(err && err.message || err);
	const name = err && err.name;
	if (name === "NotFoundError" || /No port selected|No device selected/i.test(message)) {
		return "Kein Gerät ausgewählt. Taucht die Uhr nicht in der Liste auf, unter Schritt 1 den Treiber-Hinweis lesen.";
	}
	if (stage === "open" || /Failed to open|already open|NetworkError|InvalidStateError/i.test(message)) {
		return "Der Anschluss ist belegt. Andere Programme schließen, die auf die Uhr zugreifen " +
			"(Arduino IDE, serieller Monitor, ein zweiter Tab), dann die Uhr ab- und wieder anstecken.";
	}
	if (stage === "connect") {
		return "Keine Antwort von der Uhr. Das USB-Kabel ab- und wieder anstecken und es erneut versuchen. " +
			"Hilft das nicht, ein anderes Kabel oder einen anderen USB-Anschluss probieren.";
	}
	if (stage === "write") {
		return "Die Übertragung ist abgebrochen. Uhr nicht abziehen, Kabel prüfen und noch einmal installieren. " +
			"Die Uhr nimmt dabei keinen Schaden.";
	}
	return message;
}

/* ---------- Install ---------- */

async function hardReset(transport, loader) {
	try {
		await transport.setRTS(true);
		await new Promise(resolve => setTimeout(resolve, 100));
		await loader.after();
	} catch (e) { /* the port may already be gone */ }
}

function setBusy(on) {
	busy = on;
	ui.install.disabled = on;
	modeButtons.forEach(button => { button.disabled = on; });
	channelButtons.forEach(button => { button.disabled = on; });
	ui.file.disabled = on;
}

function warnOnLeave(event) {
	event.preventDefault();
	event.returnValue = "";
}

async function install() {
	if (busy) return;

	let port;
	try {
		port = await requestPort();
	} catch (err) {
		status(explain(err, "select"), "err");
		return;
	}

	setBusy(true);
	ui.log.textContent = "";
	addEventListener("beforeunload", warnOnLeave);
	let wakeLock = null;
	try { wakeLock = await navigator.wakeLock?.request("screen"); } catch (e) { /* optional */ }

	let transport = null;
	let loader = null;
	let stage = "load";
	try {
		const firmware = customFirmware || await firmwarePromise;
		if (!firmware) throw new Error("Die Firmware ist nicht geladen. Bitte die Seite neu laden.");

		stage = "connect";
		status("Verbinde mit der Uhr …");
		front.showWaiting("Verbinde …");
		progress(null);
		transport = new Transport(port, false);
		loader = new ESPLoader({ transport, baudrate: BAUDRATE, terminal, enableTracing: false });
		try {
			await loader.main();
			await loader.flashId();
		} catch (err) {
			// Opening the port is part of main(); tell the two cases apart.
			if (/open/i.test(String(err && err.message))) stage = "open";
			throw err;
		}

		const chip = loader.chip.CHIP_NAME;
		if (chip !== CHIP) {
			throw new Error(`Gefunden wurde ein ${chip}. Diese Firmware ist für den ESP8266 (Wemos D1 mini).`);
		}
		log(`Chip: ${chip}`);

		if (mode === "fresh") {
			stage = "erase";
			status("Speicher wird gelöscht, das dauert bis zu 30 Sekunden …");
			front.showWaiting("Speicher wird gelöscht …");
			await loader.eraseFlash();
		}

		stage = "write";
		status("Firmware wird übertragen. Die Uhr bitte nicht abziehen.");
		front.showProgress(0, "Installation · 0 %");
		progress(0);
		await loader.writeFlash({
			fileArray: [{ data: firmware, address: 0 }],
			flashSize: "keep",
			flashMode: "keep",
			flashFreq: "keep",
			eraseAll: false,
			compress: true,
			reportProgress: (index, written, total) => {
				const percent = Math.floor(written / total * 100);
				front.showProgress(percent, `Installation · ${percent} %`);
				progress(percent);
			}
		});

		stage = "reset";
		front.showProgress(100, "Installation · 100 %");
		progress(100);
		await hardReset(transport, loader);
		await transport.disconnect();
		transport = null;

		status(mode === "fresh"
			? "Fertig. Die Uhr startet neu und öffnet gleich das WLAN „WordClock-Setup“. Weiter mit Schritt 3."
			: "Fertig. Die Uhr startet neu und verbindet sich wieder mit dem WLAN.", "ok");
		setTimeout(() => front.showTime(), 2500);
		if (mode === "fresh") {
			const next = $("qr");
			next.scrollIntoView({ behavior: "smooth", block: "center" });
			next.classList.add("done-step");
			setTimeout(() => next.classList.remove("done-step"), 3000);
		}
	} catch (err) {
		console.error(err);
		log(String(err && err.stack || err));
		status(explain(err, stage), "err");
		front.showTime();
		ui.bar.hidden = true;
		if (transport) {
			if (loader) await hardReset(transport, loader);
			try { await transport.disconnect(); } catch (e) { /* already closed */ }
		}
	} finally {
		removeEventListener("beforeunload", warnOnLeave);
		try { await wakeLock?.release(); } catch (e) { /* ignore */ }
		setBusy(false);
	}
}

ui.install.addEventListener("click", install);

/* ---------- Start ---------- */

if (!hasSerial && !hasUsb) {
	$("unsupported").hidden = false;
	ui.install.disabled = true;
} else if (!hasSerial) {
	$("android").hidden = false;
}

front.showTime();
renderQr();
loadManifest();
