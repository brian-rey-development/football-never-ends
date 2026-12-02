import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import {
	CANVAS_HEIGHT,
	MARK,
	WORDMARK,
	type BrandShape,
	type BrandTone,
} from "../../src/ui/components/brandShapes.ts";
import { COVER_LINE } from "./coverLine.ts";

const OUT_DIR = path.resolve("docs/brand");
const NAME = "Football Never Ends";
const TONES: Record<BrandTone, string> = { ink: "#16284a", lace: "#c8262b" };
const INTRINSIC_SCALE = 0.25;
const LAYER_TRANSFORM = `translate(0 ${CANVAS_HEIGHT}) scale(0.1 -0.1)`;

const COVER = { width: 1280, height: 420, ground: "#f6f5f1" };
// Twice the cover size keeps the PNG sharp on high density screens
const PNG_SCALE = 2;
const HERO = { top: 46, height: 236 };
const LINE = { baseline: 344, size: 24, color: "#4a5566" };
const FIELD = {
	yard: 16,
	yardsPerLine: 5,
	color: TONES.ink,
	lineOpacity: 0.06,
	tickOpacity: 0.16,
	tick: 14,
};

const viewBoxSize = (shape: BrandShape) => {
	const [, , width, height] = shape.viewBox.split(" ").map(Number);
	return { width: width!, height: height! };
};

const layers = (shape: BrandShape) =>
	[
		`<g transform="${LAYER_TRANSFORM}">`,
		...shape.layers.map(
			(layer) => `<path fill="${TONES[layer.tone]}" d="${layer.d}"/>`,
		),
		"</g>",
	].join("\n");

const standalone = (shape: BrandShape) => {
	const { width, height } = viewBoxSize(shape);
	const size = `width="${Math.round(width * INTRINSIC_SCALE)}" height="${Math.round(height * INTRINSIC_SCALE)}"`;
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${shape.viewBox}" ${size} role="img" aria-label="${NAME}">`,
		`<title>${NAME}</title>`,
		layers(shape),
		"</svg>",
		"",
	].join("\n");
};

const yardLines = () => {
	const step = FIELD.yard * FIELD.yardsPerLine;
	const xs = Array.from(
		{ length: Math.floor(COVER.width / step) },
		(_, i) => step / 2 + i * step,
	);
	return xs
		.map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="${COVER.height}"/>`)
		.join("");
};

const hashTicks = () => {
	const xs = Array.from(
		{ length: Math.floor(COVER.width / FIELD.yard) },
		(_, i) => FIELD.yard / 2 + i * FIELD.yard,
	).filter((x) => (x - FIELD.yard / 2) % (FIELD.yard * FIELD.yardsPerLine));
	const bottom = COVER.height - FIELD.tick;
	return xs
		.map(
			(x) =>
				`<line x1="${x}" y1="0" x2="${x}" y2="${FIELD.tick}"/><line x1="${x}" y1="${bottom}" x2="${x}" y2="${COVER.height}"/>`,
		)
		.join("");
};

const field = () =>
	[
		`<g stroke="${FIELD.color}" stroke-width="2">`,
		`<g stroke-opacity="${FIELD.lineOpacity}">${yardLines()}</g>`,
		`<g stroke-opacity="${FIELD.tickOpacity}">${hashTicks()}</g>`,
		"</g>",
	].join("\n");

const hero = () => {
	const { width, height } = viewBoxSize(WORDMARK);
	const heroWidth = (HERO.height * width) / height;
	const x = (COVER.width - heroWidth) / 2;
	return [
		`<svg x="${x}" y="${HERO.top}" width="${heroWidth}" height="${HERO.height}" viewBox="${WORDMARK.viewBox}">`,
		layers(WORDMARK),
		"</svg>",
	].join("\n");
};

const line = () => {
	const scale = LINE.size / 1000;
	const x = (COVER.width - COVER_LINE.width * scale) / 2;
	return `<path fill="${LINE.color}" transform="translate(${x} ${LINE.baseline}) scale(${scale})" d="${COVER_LINE.d}"/>`;
};

const cover = () =>
	[
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${COVER.width} ${COVER.height}" width="${COVER.width}" height="${COVER.height}" role="img" aria-label="${NAME}. ${COVER_LINE.text}">`,
		`<title>${NAME}</title>`,
		`<rect width="${COVER.width}" height="${COVER.height}" fill="${COVER.ground}"/>`,
		field(),
		hero(),
		line(),
		"</svg>",
		"",
	].join("\n");

const renderPng = async (svg: string, file: string) => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({
			viewport: { width: COVER.width, height: COVER.height },
			deviceScaleFactor: PNG_SCALE,
		});
		await page.setContent(`<body style="margin:0">${svg}</body>`);
		await page.screenshot({ path: file });
	} finally {
		await browser.close();
	}
};

const FILES: Record<string, string> = {
	"fne-mark.svg": standalone(MARK),
	"fne-wordmark.svg": standalone(WORDMARK),
	"cover.svg": cover(),
};

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [name, svg] of Object.entries(FILES)) {
	fs.writeFileSync(path.join(OUT_DIR, name), svg);
	console.log(`wrote docs/brand/${name}`);
}
await renderPng(FILES["cover.svg"]!, path.join(OUT_DIR, "cover.png"));
console.log("wrote docs/brand/cover.png");
