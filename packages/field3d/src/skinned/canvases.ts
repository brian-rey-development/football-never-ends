import { get2d } from "../core/canvas.ts";
import { drawDecals } from "../teams/badge.ts";
import { FONT } from "../teams/font.ts";
import type { Look } from "../teams/look.ts";
import type { JerseyInfo } from "../types.ts";

const SHOULDERS = [24, 232];

function sheet(
	width: number,
	height: number,
	color: string,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const x = get2d(canvas);
	x.fillStyle = color;
	x.fillRect(0, 0, width, height);
	x.textAlign = "center";
	x.textBaseline = "middle";
	x.lineJoin = "round";
	return [canvas, x];
}

function outlined(
	x: CanvasRenderingContext2D,
	look: Look,
	text: string,
	cx: number,
	cy: number,
	size: number,
): void {
	x.font = "700 " + size + "px " + FONT;
	x.strokeStyle = look.numOut ?? look.trim;
	x.lineWidth = size * 0.09;
	x.strokeText(text, cx, cy);
	x.fillStyle = look.num ?? "#ffffff";
	x.fillText(text, cx, cy);
}

/** The knit of a modern game jersey, with raglan and side-panel seams on both halves. */
function fabric(x: CanvasRenderingContext2D): void {
	x.fillStyle = "rgba(0,0,0,0.07)";
	for (let row = 0; row < 256; row += 6) {
		for (let col = ((row / 6) % 2) * 3; col < 512; col += 6) {
			x.fillRect(col, row, 2, 2);
		}
	}
	x.strokeStyle = "rgba(0,0,0,0.22)";
	x.lineWidth = 2;
	for (const half of [0, 256]) {
		for (const side of [-1, 1]) {
			const mid = half + 128;
			x.beginPath();
			x.moveTo(mid + side * 26, 0);
			x.quadraticCurveTo(mid + side * 66, 30, mid + side * 92, 80);
			x.stroke();
			x.beginPath();
			x.moveTo(mid + side * 92, 80);
			x.quadraticCurveTo(mid + side * 66, 160, mid + side * 76, 256);
			x.stroke();
		}
	}
}

function vee(
	x: CanvasRenderingContext2D,
	color: string,
	width: number,
	depth: number,
): void {
	x.strokeStyle = color;
	x.lineWidth = width;
	x.beginPath();
	x.moveTo(94, -2);
	x.lineTo(128, depth);
	x.lineTo(162, -2);
	x.stroke();
}

function collar(x: CanvasRenderingContext2D, look: Look): void {
	vee(x, look.trim, 12, 30);
	vee(x, look.num ?? "#ffffff", 2, 30);
	x.fillStyle = look.num ?? "#ffffff";
	x.fillRect(124, 30, 8, 8);
}

function lettering(
	x: CanvasRenderingContext2D,
	look: Look,
	info: JerseyInfo,
): void {
	const name = info.last.toUpperCase();
	x.fillStyle = look.num ?? "#ffffff";
	x.font = "700 18px " + FONT;
	x.fillText((look.team?.name ?? "").toUpperCase(), 128, 52);
	x.font = "700 " + (name.length > 9 ? 23 : 29) + "px " + FONT;
	x.fillText(name, 384, 46);
}

/** Front on the left half, back on the right, the two shoulder numbers in the bottom corners. */
export function jerseyCanvas(look: Look, info: JerseyInfo): HTMLCanvasElement {
	const [canvas, x] = sheet(512, 256, look.jersey);
	if (look.yoke && look.yoke !== look.jersey) {
		x.fillStyle = look.yoke;
		x.fillRect(0, 0, 512, 30);
	}
	fabric(x);
	collar(x, look);
	lettering(x, look, info);
	const num = String(info.num);
	outlined(x, look, num, 128, 122, 116);
	outlined(x, look, num, 384, 130, 140);
	for (const cx of SHOULDERS) {
		outlined(x, look, num, cx, 226, 34);
	}
	return canvas;
}

/** A side of the shell on each flank, with the two stripe colours in the middle column. */
export function helmetCanvas(look: Look): HTMLCanvasElement {
	const shell = look.helmet ?? look.jersey;
	const [canvas, x] = sheet(256, 128, shell);
	x.fillStyle = look.hs ?? "#ffffff";
	x.fillRect(104, 0, 48, 64);
	x.fillStyle =
		look.he ?? (look.mask === shell ? (look.hs ?? "#ffffff") : look.mask);
	x.fillRect(104, 64, 48, 64);
	if (look.team) {
		drawDecals(x, look.team, 52, 204, 62, 27);
	}
	return canvas;
}
