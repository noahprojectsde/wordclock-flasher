/*
 * Front of the clock (layout "11 × 11 Version 3").
 * Shows the current time like the clock does, and the install progress
 * by lighting the letters one after another.
 */

const ROWS = [
	"ESKISTLFÜNF",
	"ZEHNZWANZIG",
	"DREIVIERTEL",
	"TGNACHVORJM",
	"HALBXZWÖLFP",
	"ZWEINSIEBEN",
	"KDREIRHFÜNF",
	"ELFNEUNVIER",
	"WACHTZEHNRS",
	"BSECHSFMUHR",
	"EV*X*N*S*PI"
];

// [row, first column, last column]
const WORDS = {
	es: [0, 0, 1],
	ist: [0, 3, 5],
	fuenf: [0, 7, 10],
	zehn: [1, 0, 3],
	zwanzig: [1, 4, 10],
	dreiviertel: [2, 0, 10],
	viertel: [2, 4, 10],
	nach: [3, 2, 5],
	vor: [3, 6, 8],
	halb: [4, 0, 3],
	uhr: [9, 8, 10]
};

const HOURS = [
	[4, 5, 9], [5, 2, 5], [5, 0, 3], [6, 1, 4], [7, 7, 10], [6, 7, 10],
	[9, 1, 5], [5, 5, 10], [8, 1, 4], [7, 3, 6], [8, 5, 8], [7, 0, 2]
];

const HOUR_NAMES = ["ZWÖLF", "EINS", "ZWEI", "DREI", "VIER", "FÜNF", "SECHS", "SIEBEN", "ACHT", "NEUN", "ZEHN", "ELF"];

const CELLS = ROWS.length * 11;

// Defaults of the firmware: "viertel vor", "dreiviertel" off, "zwanzig" on.
function timeWords(hours, minutes) {
	const step = Math.floor(minutes / 5);
	let words;
	let offset = 1;

	switch (step) {
		case 0: words = ["uhr"]; offset = 0; break;
		case 1: words = ["fuenf", "nach"]; offset = 0; break;
		case 2: words = ["zehn", "nach"]; offset = 0; break;
		case 3: words = ["viertel", "nach"]; offset = 0; break;
		case 4: words = ["zwanzig", "nach"]; offset = 0; break;
		case 5: words = ["fuenf", "vor", "halb"]; break;
		case 6: words = ["halb"]; break;
		case 7: words = ["fuenf", "nach", "halb"]; break;
		case 8: words = ["zwanzig", "vor"]; break;
		case 9: words = ["viertel", "vor"]; break;
		case 10: words = ["zehn", "vor"]; break;
		default: words = ["fuenf", "vor"]; break;
	}
	words = ["es", "ist"].concat(words);

	const hour = (hours + offset) % 12;
	const einUhr = hour === 1 && step === 0;
	const cells = words.map(word => WORDS[word]);
	cells.push(einUhr ? [5, 2, 4] : HOURS[hour]);

	const text = words.filter(word => word !== "uhr")
		.map(word => word === "fuenf" ? "FÜNF" : word.toUpperCase())
		.concat([einUhr ? "EIN" : HOUR_NAMES[hour]], step === 0 ? ["UHR"] : [])
		.join(" ");
	return { cells, text };
}

export class Front {
	constructor(grid, caption) {
		this.grid = grid;
		this.caption = caption;
		this.mode = "time";
		this.timer = null;

		for (const row of ROWS) {
			for (const letter of row) {
				const cell = document.createElement("span");
				if (letter === "*") cell.className = "star";
				else cell.textContent = letter;
				grid.appendChild(cell);
			}
		}
		this.cells = Array.from(grid.children);
	}

	light(set) {
		this.cells.forEach((cell, i) => cell.classList.toggle("on", set.has(i)));
	}

	/** Show the current time, updated every few seconds. */
	showTime() {
		this.mode = "time";
		const tick = () => {
			if (this.mode !== "time") return;
			const now = new Date();
			const { cells, text } = timeWords(now.getHours() % 12, now.getMinutes());
			const lit = new Set();
			cells.forEach(([row, from, to]) => {
				for (let col = from; col <= to; col++) lit.add(row * 11 + col);
			});
			// Minutes 1-4 as dots in the last row.
			[2, 4, 6, 8].slice(0, now.getMinutes() % 5).forEach(col => lit.add(10 * 11 + col));
			this.light(lit);
			this.caption.textContent = "Live · " + text;
		};
		clearInterval(this.timer);
		tick();
		this.timer = setInterval(tick, 5000);
	}

	/** Light the letters in reading order, 0-100 %. */
	showProgress(percent, text) {
		this.mode = "progress";
		clearInterval(this.timer);
		const count = Math.round(CELLS * Math.min(100, Math.max(0, percent)) / 100);
		const lit = new Set();
		for (let i = 0; i < count; i++) lit.add(i);
		this.light(lit);
		this.caption.textContent = text;
	}

	/** Light a single running cell while waiting for something without progress. */
	showWaiting(text) {
		this.mode = "waiting";
		clearInterval(this.timer);
		let i = 0;
		const tick = () => {
			this.light(new Set([i % CELLS, (i + 1) % CELLS, (i + 2) % CELLS]));
			i++;
		};
		tick();
		this.timer = setInterval(tick, 90);
		this.caption.textContent = text;
	}
}
