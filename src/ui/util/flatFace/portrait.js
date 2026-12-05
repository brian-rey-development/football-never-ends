import { drawCap, drawGlasses, drawHeadband } from "./accessories.js";
import { drawBeard } from "./beard.js";
import { drawJersey, drawNeck, neckPath } from "./body.js";
import { CX, INK_W, ellipse, fill, line, mirror, spline } from "./canvas.js";
import { coachColors } from "./coachMarks.js";
import { drawCoachWear, drawHoodBack } from "./coachWear.js";
import { mul, rgba } from "./color.js";
import { drawEar, drawNose } from "./ears.js";
import { drawBrow, drawEye } from "./eyes.js";
import { drawBackHair, drawHair } from "./hairDraw.js";
import { headHalf } from "./headShape.js";
import { KIT, drawKit, kitNeckPath } from "./kit.js";
import { drawMouth } from "./mouth.js";
import { palette } from "./palette.js";
import { OFFICE_ROLES } from "./population.js";
import { drawCheeks, drawLight } from "./skinLight.js";
import { drawAgeLines, drawMarks } from "./skinMarks.js";
import { drawSuit } from "./suit.js";

export const drawPortrait = (canvas, p, kit, logo) => {
	const ctx = canvas.getContext("2d");
	ctx.setTransform(canvas.width / 400, 0, 0, canvas.width / 400, 0, 0);
	ctx.clearRect(0, 0, 400, 600);

	const gm = OFFICE_ROLES.includes(p.role);
	const k = gm ? 1.1 : 0.97;
	const topY = gm ? 88 : 64;
	const map = (y) => topY + (y - 118) * k;
	const frame = {
		y: map,
		neck: Math.min(p.neckW, p.jaw * 0.95) * k,
		chin: map(p.yC),
		collar: map(p.yC) + (gm ? 26 : 32),
	};
	const c = palette(p);
	const half = headHalf(p);
	const head = spline(mirror(half));
	const inHead = (draw) => {
		ctx.save();
		ctx.translate(CX, topY);
		ctx.scale(k, k);
		ctx.translate(-CX, -118);
		ctx.translate(CX, 330);
		ctx.rotate(p.tiltHead);
		ctx.translate(-CX, -330);
		draw();
		ctx.restore();
	};

	const kitted = !gm && kit !== undefined;
	if (kitted) {
		ctx.translate(CX, 0);
		ctx.scale(KIT.zoom, KIT.zoom);
		ctx.translate(-CX, -KIT.rise);
	}
	inHead(() => drawBackHair(ctx, p, c));
	if (p.role === "coach" && p.apparel.kind === "hoodie") {
		drawHoodBack(ctx, p, coachColors(p), frame);
	}
	if (!gm && !kitted) {
		fill(
			ctx,
			ellipse(CX, frame.collar + 2, frame.neck + 8, 13),
			rgba(mul(p.team[0], 0.45)),
		);
	}
	drawNeck(
		ctx,
		p,
		c,
		frame,
		head,
		inHead,
		kitted ? kitNeckPath(kit.geometry) : neckPath,
	);
	if (p.role === "coach") {
		drawCoachWear(ctx, logo ? { ...p, logo } : p, frame);
	} else if (gm) {
		drawSuit(ctx, p, frame);
	} else if (kitted) {
		drawKit(ctx, p, c, frame, kit);
	} else {
		drawJersey(ctx, p, frame);
	}
	inHead(() => {
		drawEar(ctx, p, c, -1);
		drawEar(ctx, p, c, 1);
		fill(ctx, head, rgba(c.base));
		ctx.save();
		ctx.clip(head);
		drawLight(ctx, p, c, head);
		drawCheeks(ctx, p, c);
		drawNose(ctx, p, c);
		drawAgeLines(ctx, p, c);
		ctx.restore();
		if (p.ink) {
			line(ctx, head, rgba(c.line), INK_W);
		}
		drawBeard(ctx, p, c, half, head);
		ctx.save();
		ctx.clip(head);
		drawMouth(ctx, p, c);
		for (const s of [-1, 1]) {
			drawEye(ctx, p, c, s);
			drawBrow(ctx, p, s);
		}
		drawMarks(ctx, p, c);
		drawGlasses(ctx, p);
		ctx.restore();
		drawHair(ctx, p, c, half, head);
		drawHeadband(ctx, p, head);
		drawCap(ctx, p, head);
	});
};
