import { get2d } from "../core/canvas.ts";
import { FONT } from "./font.ts";
import type { TeamIdentity } from "./teams.ts";

const SUPPLIED_SIZE = 2.3;
const supplied = new Map<string, HTMLImageElement>();
const logoCache: Record<string, string> = {};

/** Artwork the app found on disk. It replaces the drawn mark everywhere that team's mark appears. */
export function registerLogo(id: string, image: HTMLImageElement): void {
	supplied.set(id, image);
	delete logoCache[id];
}

function drawImageMark(
	x: CanvasRenderingContext2D,
	image: HTMLImageElement | HTMLCanvasElement,
	cx: number,
	cy: number,
	r: number,
): void {
	const k = (SUPPLIED_SIZE * r) / Math.max(image.width, image.height);
	x.drawImage(
		image,
		cx - (image.width * k) / 2,
		cy - (image.height * k) / 2,
		image.width * k,
		image.height * k,
	);
}

function drawLetterMark(
	x: CanvasRenderingContext2D,
	text: string,
	cx: number,
	cy: number,
	r: number,
	c1: string,
	c2: string,
): void {
	x.save();
	x.font = "700 " + r * (text.length > 2 ? 1.15 : 1.55) + "px " + FONT;
	x.textAlign = "center";
	x.textBaseline = "middle";
	x.lineJoin = "round";
	x.strokeStyle = c2;
	x.lineWidth = r * 0.2;
	x.strokeText(text, cx, cy);
	x.fillStyle = c1;
	x.fillText(text, cx, cy);
	x.restore();
}

export function drawMark(
	x: CanvasRenderingContext2D,
	team: TeamIdentity,
	cx: number,
	cy: number,
	r: number,
): void {
	const image = supplied.get(team.id);
	if (image) drawImageMark(x, image, cx, cy, r);
	else drawLetterMark(x, team.abbr, cx, cy, r, team.dc[0], team.dc[1]);
}

/** Supplied artwork is made for light grounds, so it sits on a white disc ringed in the team colour. */
export function drawBadge(
	x: CanvasRenderingContext2D,
	t: TeamIdentity,
	cx: number,
	cy: number,
	r: number,
	ring: boolean,
): void {
	const image = supplied.get(t.id);
	if (ring) {
		x.fillStyle = "#ffffff";
		x.beginPath();
		x.arc(cx, cy, r * 1.1, 0, 7);
		x.fill();
	}
	x.fillStyle = t.p;
	x.beginPath();
	x.arc(cx, cy, r, 0, 7);
	x.fill();
	if (!image) {
		drawLetterMark(x, t.abbr, cx, cy, r * 0.66, "#ffffff", t.s);
		return;
	}
	x.fillStyle = "#ffffff";
	x.beginPath();
	x.arc(cx, cy, r * 0.9, 0, 7);
	x.fill();
	drawImageMark(x, image, cx, cy, r * 0.68);
}

const tinted = new Map<string, HTMLCanvasElement>();

/** A one-colour copy, for the helmets whose decal is not the colour of the team's primary logo. */
function inColour(
	image: HTMLImageElement,
	id: string,
	color: string,
): HTMLCanvasElement {
	const hit = tinted.get(id);
	if (hit) return hit;
	const canvas = document.createElement("canvas");
	canvas.width = image.width;
	canvas.height = image.height;
	const x = get2d(canvas);
	x.drawImage(image, 0, 0);
	x.globalCompositeOperation = "source-in";
	x.fillStyle = color;
	x.fillRect(0, 0, canvas.width, canvas.height);
	tinted.set(id, canvas);
	return canvas;
}

function drawDecal(
	x: CanvasRenderingContext2D,
	team: TeamIdentity,
	cx: number,
	cy: number,
	r: number,
	flip: boolean,
): void {
	const image = supplied.get(team.id);
	x.save();
	x.translate(cx, cy);
	if (flip && image) x.scale(-1, 1);
	if (image && team.tint)
		drawImageMark(x, inColour(image, team.id, team.tint), 0, 0, r);
	else drawMark(x, team, 0, 0, r);
	x.restore();
}

/** Paints both sides of a helmet so that a logo with a direction faces the facemask on each. */
export function drawDecals(
	x: CanvasRenderingContext2D,
	team: TeamIdentity,
	right: number,
	left: number,
	y: number,
	r: number,
): void {
	if (team.decal === "none") return;
	drawDecal(x, team, right, y, r, !!team.facesLeft);
	if (team.decal !== "right")
		drawDecal(x, team, left, y, r, !!team.mirror && !team.facesLeft);
}

const LOGO_SIZE = 288;
const LOGO_OUTLINE = 6;
const OUTLINE_STEPS = 12;
const LETTERS_RADIUS = 125;

function drawOutlined(
	x: CanvasRenderingContext2D,
	image: HTMLImageElement,
	id: string,
): void {
	const halo = inColour(image, id + ":outline", "#ffffff");
	const mid = LOGO_SIZE / 2,
		r = (LOGO_SIZE - 2 * LOGO_OUTLINE) / SUPPLIED_SIZE;
	for (let i = 0; i < OUTLINE_STEPS; i++) {
		const a = (i / OUTLINE_STEPS) * Math.PI * 2;
		drawImageMark(
			x,
			halo,
			mid + Math.cos(a) * LOGO_OUTLINE,
			mid + Math.sin(a) * LOGO_OUTLINE,
			r,
		);
	}
	drawImageMark(x, image, mid, mid, r);
}

/** The bare mark on a transparent ground, outlined in white so dark artwork survives on its own team colour. */
export function logoURL(t: TeamIdentity): string {
	if (logoCache[t.id]) return logoCache[t.id]!;
	const c = document.createElement("canvas");
	c.width = c.height = LOGO_SIZE;
	const x = get2d(c),
		image = supplied.get(t.id),
		mid = LOGO_SIZE / 2;
	if (image) drawOutlined(x, image, t.id);
	else drawLetterMark(x, t.abbr, mid, mid, LETTERS_RADIUS, "#ffffff", t.s);
	return (logoCache[t.id] = c.toDataURL());
}
