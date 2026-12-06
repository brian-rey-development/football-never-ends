import { drawCap, drawGlasses, drawHeadband } from "./accessories.ts";
import { drawBeard } from "./beard.ts";
import { drawJersey, drawNeck, neckPath } from "./body.ts";
import { CX, SIDES, ellipse, fill, mirror, spline } from "./canvas.ts";
import { coachColors } from "./coachMarks.ts";
import { drawCoachWear, drawHoodBack } from "./coachWear.ts";
import { mul, rgba } from "./color.ts";
import { drawEar, drawNose } from "./ears.ts";
import { drawBrow, drawEye } from "./eyes.ts";
import { drawBackHair, drawHair } from "./hairDraw.ts";
import { headHalf } from "./headShape.ts";
import { drawKit, kitNeckPath } from "./kit.ts";
import { KIT } from "./kitGeometry.ts";
import { drawMouth } from "./mouth.ts";
import { palette } from "./palette.ts";
import { OFFICE_ROLES } from "./population.ts";
import { drawCheeks, drawLight } from "./skinLight.ts";
import { drawAgeLines, drawMarks } from "./skinMarks.ts";
import { isCoach } from "./staff.ts";
import { drawSuit } from "./suit.ts";
import type { Ctx, Frame, Kit, Palette, Person, Poly } from "./types.ts";

const OFFICE_SCALE = 1.1;
const SCALE = 0.97;

type Scene = {
	ctx: Ctx;
	p: Person;
	c: Palette;
	frame: Frame;
	half: Poly;
	head: Path2D;
	office: boolean;
	inHead: (draw: () => void) => void;
};

const frameOf = (p: Person, map: (y: number) => number, office: boolean) => ({
	y: map,
	neck: Math.min(p.neckW, p.jaw * 0.95) * (office ? OFFICE_SCALE : SCALE),
	chin: map(p.yC),
	collar: map(p.yC) + (office ? 26 : 32),
});

const headTransform = (ctx: Ctx, p: Person, topY: number, k: number) => {
	ctx.translate(CX, topY);
	ctx.scale(k, k);
	ctx.translate(-CX, -118);
	ctx.translate(CX, 330);
	ctx.rotate(p.tiltHead);
	ctx.translate(-CX, -330);
};

const sceneOf = (ctx: Ctx, p: Person): Scene => {
	const office = OFFICE_ROLES.includes(p.role);
	const k = office ? OFFICE_SCALE : SCALE;
	const topY = office ? 88 : 64;
	const map = (y: number) => topY + (y - 118) * k;
	const half = headHalf(p);
	const inHead = (draw: () => void) => {
		ctx.save();
		headTransform(ctx, p, topY, k);
		draw();
		ctx.restore();
	};
	const frame = frameOf(p, map, office);
	const head = spline(mirror(half));
	return { ctx, p, c: palette(p), frame, half, head, office, inHead };
};

const drawGarment = (
	{ ctx, p, c, frame, office }: Scene,
	kit: Kit | undefined,
	logo: HTMLImageElement | undefined,
) => {
	if (isCoach(p)) {
		drawCoachWear(ctx, logo ? { ...p, logo } : p, frame);
	} else if (office) {
		drawSuit(ctx, p, frame);
	} else if (kit) {
		drawKit(ctx, p, c, frame, kit);
	} else {
		drawJersey(ctx, p, frame);
	}
};

const drawCollarShadow = (ctx: Ctx, p: Person, frame: Frame) =>
	fill(
		ctx,
		ellipse(CX, frame.collar + 2, frame.neck + 8, 13),
		rgba(mul(p.team[0], 0.45)),
	);

const drawBody = (
	scene: Scene,
	kit: Kit | undefined,
	logo: HTMLImageElement | undefined,
) => {
	const { ctx, p, c, frame, head, inHead, office } = scene;
	inHead(() => drawBackHair(ctx, p, c));
	if (isCoach(p) && p.apparel.kind === "hoodie") {
		drawHoodBack(ctx, coachColors(p), frame);
	}
	if (!office && !kit) {
		drawCollarShadow(ctx, p, frame);
	}
	const neck = kit ? kitNeckPath(kit.geometry) : neckPath;
	drawNeck(ctx, p, c, frame, head, inHead, neck);
	drawGarment(scene, kit, logo);
};

const drawSkin = ({ ctx, p, c, head }: Scene) => {
	fill(ctx, head, rgba(c.base));
	ctx.save();
	ctx.clip(head);
	drawLight(ctx, p, c, head);
	drawCheeks(ctx, p, c);
	drawNose(ctx, p, c);
	drawAgeLines(ctx, p, c);
	ctx.restore();
};

const drawFeatures = ({ ctx, p, c, head }: Scene) => {
	ctx.save();
	ctx.clip(head);
	drawMouth(ctx, p, c);
	for (const s of SIDES) {
		drawEye(ctx, p, c, s);
		drawBrow(ctx, p, s);
	}
	drawMarks(ctx, p, c);
	drawGlasses(ctx, p);
	ctx.restore();
};

const drawHead = (scene: Scene) => {
	const { ctx, p, c, half, head } = scene;
	drawEar(ctx, p, c, -1);
	drawEar(ctx, p, c, 1);
	drawSkin(scene);
	drawBeard(ctx, p, c, half, head);
	drawFeatures(scene);
	drawHair(ctx, p, c, half, head);
	drawHeadband(ctx, p, head);
	drawCap(ctx, p, head);
};

const zoomToKit = (ctx: Ctx) => {
	ctx.translate(CX, 0);
	ctx.scale(KIT.zoom, KIT.zoom);
	ctx.translate(-CX, -KIT.rise);
};

export const drawPortrait = (
	canvas: HTMLCanvasElement,
	p: Person,
	kit?: Kit,
	logo?: HTMLImageElement,
) => {
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return;
	}
	ctx.setTransform(canvas.width / 400, 0, 0, canvas.width / 400, 0, 0);
	ctx.clearRect(0, 0, 400, 600);
	const scene = sceneOf(ctx, p);
	const worn = scene.office ? undefined : kit;
	if (worn) {
		zoomToKit(ctx);
	}
	drawBody(scene, worn, logo);
	scene.inHead(() => drawHead(scene));
};
