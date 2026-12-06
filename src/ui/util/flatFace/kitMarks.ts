import { drawLogo, drawOutfitter } from "./coachMarks.ts";
import { KIT, kitPoint } from "./kitGeometry.ts";
import type { Ctx, Frame, KitGeometry, KitMarks } from "./types.ts";

// Around a logo, in the print color, so a logo keeps its edge on cloth of its own color
const LOGO_HALO = 1.2;

const HALO_STEPS = 16;

const silhouettes = new WeakMap<
	HTMLImageElement,
	Map<string, HTMLCanvasElement>
>();

const tinted = (image: HTMLImageElement, color: string) => {
	const canvas = document.createElement("canvas");
	canvas.width = image.naturalWidth || 1;
	canvas.height = image.naturalHeight || 1;
	const tint = canvas.getContext("2d");
	if (!tint) {
		throw new Error("A 2d canvas context is not available");
	}
	tint.drawImage(image, 0, 0);
	tint.globalCompositeOperation = "source-in";
	tint.fillStyle = color;
	tint.fillRect(0, 0, canvas.width, canvas.height);
	return canvas;
};

const silhouette = (image: HTMLImageElement, color: string) => {
	const byColor =
		silhouettes.get(image) ?? new Map<string, HTMLCanvasElement>();
	silhouettes.set(image, byColor);
	const cached = byColor.get(color);
	if (cached) {
		return cached;
	}
	const canvas = tinted(image, color);
	byColor.set(color, canvas);
	return canvas;
};

const drawHaloedLogo = (
	ctx: Ctx,
	image: HTMLImageElement,
	x: number,
	y: number,
	box: number,
	radius: number,
	color: string,
) => {
	const halo = silhouette(image, color);
	for (let i = 0; i < HALO_STEPS; i++) {
		const angle = (i / HALO_STEPS) * Math.PI * 2;
		drawLogo(
			ctx,
			halo,
			x + Math.cos(angle) * radius,
			y + Math.sin(angle) * radius,
			box,
		);
	}
	drawLogo(ctx, image, x, y, box);
};

const drawConference = (
	ctx: Ctx,
	frame: Frame,
	g: KitGeometry,
	conference: HTMLImageElement,
	conferenceAt: KitMarks["conferenceAt"],
	color: string,
) => {
	const [x, y] = kitPoint(frame, g, 1, conferenceAt.x, conferenceAt.y);
	const scale =
		Math.min(
			conferenceAt.width / conference.naturalWidth,
			conferenceAt.height / conference.naturalHeight,
		) * KIT.scale;
	const w = conference.naturalWidth * scale;
	const h = conference.naturalHeight * scale;
	ctx.drawImage(silhouette(conference, color), x - w / 2, y - h / 2, w, h);
};

export const drawChestMarks = (
	ctx: Ctx,
	frame: Frame,
	g: KitGeometry,
	marks: KitMarks,
	color: string,
) => {
	const { brandAt, logoAt, outfitter } = marks;
	const [bx, by] = kitPoint(frame, g, 1, brandAt.x, brandAt.y);
	const size = brandAt.scale * KIT.scale;
	const { width, height } = outfitter.fit;
	drawOutfitter(ctx, outfitter, bx, by, width * size, height * size, color);
	if (marks.conference) {
		drawConference(ctx, frame, g, marks.conference, marks.conferenceAt, color);
	}
	if (marks.logo) {
		const [lx, ly] = kitPoint(frame, g, 1, logoAt.x, logoAt.y);
		drawHaloedLogo(
			ctx,
			marks.logo,
			lx,
			ly,
			logoAt.size * KIT.scale,
			LOGO_HALO * KIT.scale,
			color,
		);
	}
};
