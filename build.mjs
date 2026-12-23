#!/usr/bin/env node
/*
 * Assembles the installer page into a static folder (for GitHub Pages).
 *
 *   node build.mjs --firmware wordclock-esp8266.bin --version 5.0.0 [--out _site]
 *                  [--test-firmware pre.bin --test-version v5.0.0-wc6-test1]
 *
 * Needs `npm ci` first (esptool-js and qrcode-generator come from node_modules).
 */

import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const root = here;
const src = join(here, "site");

const { values: args } = parseArgs({
	options: {
		firmware: { type: "string" },
		version: { type: "string", default: "dev" },
		"test-firmware": { type: "string" },
		"test-version": { type: "string" },
		out: { type: "string", default: join(root, "_site") }
	}
});

if (!args.firmware) {
	console.error("usage: node build.mjs --firmware <firmware.bin> [--version <x.y.z>] [--out <dir>]");
	process.exit(1);
}

const version = args.version;
const firmware = readFileSync(args.firmware);
if (firmware[0] !== 0xE9) {
	console.error(`${args.firmware} is not an ESP8266 application image (magic 0x${firmware[0].toString(16)})`);
	process.exit(1);
}

let test = null;
if (args["test-firmware"]) {
	const data = readFileSync(args["test-firmware"]);
	if (data[0] !== 0xE9) {
		console.error(`${args["test-firmware"]} is not an ESP8266 application image`);
		process.exit(1);
	}
	test = { version: args["test-version"] || "test", data };
}

const out = args.out;
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "vendor"), { recursive: true });
mkdirSync(join(out, "firmware"), { recursive: true });

for (const file of ["index.html", "style.css", "app.js", "front.js"]) {
	copyFileSync(join(src, file), join(out, file));
}
cpSync(join(src, "img"), join(out, "img"), { recursive: true });

const modules = join(root, "node_modules");
const vendor = {
	"esptool.js": "esptool-js/bundle.js",
	"esptool-js.LICENSE": "esptool-js/LICENSE",
	"qrcode.mjs": "qrcode-generator/dist/qrcode.mjs"
};
for (const [target, source] of Object.entries(vendor)) {
	copyFileSync(join(modules, source), join(out, "vendor", target));
}

const binName = "wordclock-esp8266.bin";
writeFileSync(join(out, "firmware", binName), firmware);

// Same format as ESP Web Tools, so the files also work with its install button.
const manifest = {
	name: "WordClock",
	version,
	new_install_prompt_erase: true,
	builds: [
		{
			chipFamily: "ESP8266",
			parts: [{ path: `firmware/${binName}`, offset: 0 }]
		}
	],
	sha256: createHash("sha256").update(firmware).digest("hex")
};
if (test) {
	writeFileSync(join(out, "firmware", "wordclock-esp8266-test.bin"), test.data);
	// Extra key, ignored by ESP Web Tools; the page offers it as "Testversion".
	manifest.test = {
		version: test.version,
		path: "firmware/wordclock-esp8266-test.bin",
		sha256: createHash("sha256").update(test.data).digest("hex")
	};
}
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, "\t") + "\n");
writeFileSync(join(out, ".nojekyll"), "");

console.log(`Installer for WordClock ${version} (${firmware.length} bytes${test ? `, test ${test.version}` : ""}) written to ${out}`);
