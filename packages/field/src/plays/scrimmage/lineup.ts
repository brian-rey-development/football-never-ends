import type {
	Anim,
	DCall,
	Formation,
	Entity,
	GameState,
	PlaybookEntry,
	RouteName,
	ScrimPlay,
	XZ,
} from "../../types.ts";
import { HL, HW } from "../../core/constants.ts";
import { clamp } from "../../core/math.ts";
import { FORMS, FNAME, routeRel } from "../../data/playbook.ts";
import { offUnit, defUnit } from "../../data/roster.ts";
import { setUnit, side } from "../../core/units.ts";
import { sitText } from "../../core/text.ts";

export type Scrim = ReturnType<typeof lineUp>;

/** Puts both units on their spots and builds the empty play. The names are the ones every later phase reads. */
export function lineUp(
	g: GameState,
	pl: PlaybookEntry,
	dc: DCall,
	mir?: number,
) {
	const R = g.rng,
		off = g.poss,
		def = 1 - off,
		d = g.dir[off]!,
		los = g.spot,
		bz = g.ballZ;
	const isRun = pl.kind === "run",
		F: Formation = FORMS[pl.form];
	mir = mir || 1;
	const ch1 = setUnit(g, off, offUnit(g.teams[off]!, F.fb)),
		ch2 = setUnit(g, def, defUnit(g.teams[def]!, !F.fb));
	const O = side(g, off),
		D = side(g, def);
	const wx = (f: number): number => clamp(los + f * d, -HL - 8.6, HL + 8.6),
		wz = (l: number): number => clamp(bz + l * d, -HW + 1.8, HW - 1.8);
	const fo = d > 0 ? 0 : Math.PI,
		fd = d > 0 ? Math.PI : 0;
	const toGo = (g.ltg - los) * d,
		toGoal = HL - los * d;
	const stO: Anim[] = [
		F.gun ? "stanceGun" : "stanceQB",
		"stance2",
		"stance2",
		"stance2",
		"stance2",
		F.split ? "stance2" : "stance3",
		"stance3",
		"stance3",
		"stance3",
		"stance3",
		"stance3",
	];
	for (let i = 0; i < 11; i++) {
		const f = F.p[i]![0],
			l = F.p[i]![1] * mir;
		O[i]!.rel = { f, l };
		O[i]!.pre = { x: wx(f), z: wz(l), face: fo, stance: stO[i]! };
	}
	const dp = (i: number, f: number, l: number, st: Anim): void => {
		D[i]!.rel = { f, l };
		D[i]!.pre = { x: wx(f), z: wz(l), face: fd, stance: st };
	};
	const S = O[4]!.rel!,
		TE = O[5]!.rel!,
		tes = TE.l >= 0 ? 1 : -1,
		ss = S.l >= 0 ? 1 : -1;
	const blitz = new Set<number>(dc.blitz || []),
		cap = (f: number): number => Math.min(f, toGoal + 6);
	dp(0, 1, -4.5 + tes * 0.4, "stance3");
	dp(1, 1, -1.4 + tes * 0.5, "stance3");
	dp(2, 1, 1.4 + tes * 0.5, "stance3");
	dp(3, 1, 4.5 + tes * 0.4, "stance3");
	dp(4, blitz.has(4) ? 2.2 : 4.5, -tes * (blitz.has(4) ? 2.5 : 4.6), "ready");
	dp(5, blitz.has(5) ? 2.8 : 4.7, tes * 0.8, "ready");
	if (F.fb) {
		dp(6, 4.3, tes * 5.8, "ready");
	} else {
		dp(6, cap(dc.cover === "c4" ? 7 : 4.8), S.l - ss * 0.8, "ready");
	}
	const wide = [O[2]!, O[3]!].sort((a, b) => a.rel!.l - b.rel!.l);
	const press = dc.press || (dc.cover === "man" && R.chance(0.3));
	const cush = Math.min(
		dc.cover === "c2"
			? 5
			: dc.cover === "c4"
				? 8.5
				: press
					? 1.7
					: R.range(5.5, 7.5),
		Math.max(1.6, toGoal + 4),
	);
	dp(7, cush, wide[0]!.rel!.l + 0.7, "ready");
	dp(8, cush, wide[1]!.rel!.l - 0.7, "ready");
	if (dc.shell === 2) {
		dp(9, cap(13), -9, "ready");
		dp(10, cap(13), 9, "ready");
	} else if (dc.shell === 0) {
		dp(9, cap(8), -tes * 4, "ready");
		dp(10, cap(6.5), tes * 6.5, "ready");
	} else {
		dp(9, cap(14.5), R.range(-2, 2), "ready");
		dp(10, cap(7.5), tes * 7, "ready");
	}

	const p = {
		kind: isRun ? "run" : "pass",
		off,
		def,
		d,
		los,
		bz,
		t: 0,
		over: false,
		clockOn: true,
		unitsChanged: ch1 || ch2,
		ballPos: { x: los, z: bz },
		recv: [] as Entity[],
		qb: O[0]!,
		sit: sitText(g),
		down: g.down,
		toGo,
		callName: pl.name,
		form: FNAME[pl.form],
		dname: dc.name,
		playId: pl.id,
		dcId: dc.id,
		dcBlitz: (dc.blitz || []).length,
		dcMan: dc.cover === "man" || dc.cover === "man0",
		shell: dc.shell,
		press: !!press,
	} as ScrimPlay;
	const qb = O[0]!,
		rb = O[1]!;
	const maxF = toGoal + 8.5;
	const mkRoute = (
		e: Entity,
		name: RouteName,
		side?: number,
		dd?: number,
	): void => {
		const r = routeRel(name, e.rel!.f, e.rel!.l, side, dd);
		const W = r.pts.map((q): XZ => [
			wx(clamp(q[0], -9, maxF)),
			clamp(bz + q[1] * d, -HW + 1.6, HW - 1.6),
		]);
		e.ai = {
			type: "route",
			pts: W,
			idx: 0,
			cont: r.cont,
			brk: r.brk,
			sx: e.pre!.x,
			sz: e.pre!.z,
			name,
			hx: d,
			hz: 0,
			cover: null,
		};
		p.recv.push(e);
	};
	return {
		g,
		pl,
		dc,
		p,
		R,
		F,
		O,
		D,
		qb,
		rb,
		off,
		def,
		d,
		los,
		bz,
		toGo,
		toGoal,
		maxF,
		fo,
		mir,
		wx,
		wz,
		tes,
		ss,
		blitz,
		wide,
		press,
		mkRoute,
	};
}
