import type {
	AiMan,
	DefArt,
	Entity,
	ManArt,
	RushArt,
	ZoneArt,
} from "../../types.ts";
import { HW } from "../../core/constants.ts";
import { clamp } from "../../core/math.ts";
import type { Scrim } from "./lineup.ts";

/* Defender slots: 0 to 3 linemen, 4 and 5 linebackers, 6 nickel, 7 and 8 corners, 9 and 10 safeties.
   A coverage is drawn before the snap and assigned at the snap, so a new one needs a branch in both. */

type DefArtBody =
	| Omit<ZoneArt, "slot" | "from">
	| Omit<ManArt, "slot" | "from">
	| Omit<RushArt, "slot" | "from">;

export function drawDefenseArt(scrim: Scrim): void {
	const { dc, p, F, O, D, d, bz, toGoal, wx, tes, ss, blitz, wide } = scrim;
	p.dart = [];
	{
		const zx = (f: number): number => wx(Math.min(f, toGoal + 7)),
			zz = (l: number): number => clamp(bz + l * d, -HW + 3, HW - 3),
			used: Record<number, number> = {},
			cv = dc.cover,
			s6 = F.fb ? tes : ss;
		const A = (i: number, o: DefArtBody): void => {
			if (used[i]) {
				return;
			}
			used[i] = 1;
			p.dart!.push(
				Object.assign(
					{ slot: i, from: [D[i]!.pre!.x, D[i]!.pre!.z] },
					o,
				) as DefArt,
			);
		};
		const dw = cv === "c2" ? 11.5 : cv === "c4" ? 6.3 : 8.6;
		const zone = (i: number, f: number, l: number, deep?: boolean): void =>
			A(i, {
				k: "zone",
				x: zx(f),
				z: zz(l),
				deep: !!deep,
				rx: deep ? 5.2 : 3.1,
				rz: deep ? dw : 4.6,
			});
		const man = (i: number, t: number): void => A(i, { k: "man", tgt: t });
		const rush = (i: number, b?: boolean): void =>
			A(i, {
				k: "rush",
				blitz: !!b,
				to: [
					O[0]!.pre!.x + (D[i]!.pre!.x - O[0]!.pre!.x) * 0.22,
					O[0]!.pre!.z + (D[i]!.pre!.z - O[0]!.pre!.z) * 0.3,
				],
			});
		for (let i = 0; i < 4; i++) {
			rush(i);
		}
		for (const i of blitz) {
			rush(i, true);
		}
		if (cv === "man" || cv === "man0") {
			man(7, wide[0]!.slot);
			man(8, wide[1]!.slot);
			man(6, 4);
			man(10, 5);
			if (cv === "man0") {
				man(9, 1);
			} else {
				zone(9, 17, 0, true);
			}
			if (blitz.has(5)) {
				man(4, 1);
			} else {
				man(5, 1);
			}
			zone(4, 6.5, -3 * tes);
			zone(5, 6.5, 2 * tes);
		} else if (cv === "c3") {
			zone(7, 14.5, -17.5, true);
			zone(8, 14.5, 17.5, true);
			zone(9, 17, 0, true);
			zone(10, 6, tes * 12.5);
			zone(6, 6, F.fb ? tes * 5 : ss === tes ? ss * 7.5 : ss * 12.5);
			zone(5, 7, 0.5);
			zone(4, 6.5, -tes * (ss === tes || F.fb ? 9 : 4.5));
		} else if (cv === "c2") {
			zone(9, 16.5, -13.5, true);
			zone(10, 16.5, 13.5, true);
			zone(7, 5, wide[0]!.rel!.l + 1);
			zone(8, 5, wide[1]!.rel!.l - 1);
			zone(5, 9, 0);
			zone(6, 7, s6 * 7.5);
			zone(4, 7, -s6 * 7.5);
		} else {
			zone(7, 18, -18, true);
			zone(8, 18, 18, true);
			zone(9, 20, -6, true);
			zone(10, 20, 6, true);
			zone(4, 9, -10);
			zone(5, 9, 0);
			zone(6, 9, 10);
		}
	}
}

export function assignCoverage(scrim: Scrim, pa: boolean): void {
	const { dc, R, F, O, D, rb, d, bz, toGoal, wx, tes, ss, blitz, press } =
		scrim;
	const zx = (f: number): number => wx(Math.min(f, toGoal + 7)),
		zz = (l: number): number => clamp(bz + l * d, -HW + 3, HW - 3);
	const zone = (i: number, f: number, l: number, deep?: boolean): void => {
		if (D[i]!.ai) {
			return;
		}
		D[i]!.ai = { type: "zone", x: zx(f), z: zz(l), deep: !!deep };
	};
	const man = (i: number, r?: Entity, sh?: number): void => {
		if (D[i]!.ai) {
			return;
		}
		if (r && r.ai && r.ai.type === "route") {
			D[i]!.ai = { type: "man", target: r, shade: sh || 0 };
			r.ai.cover = D[i]!;
			if (
				press &&
				(i === 7 || i === 8 || cv === "man0") &&
				R.chance(cv === "man0" ? 0.3 : 0.2)
			) {
				(D[i]!.ai as AiMan).lag = R.range(0.35, 0.65);
			}
		} else {
			zone(i, 6, D[i]!.rel!.l * 0.7);
		}
	};
	const w = [O[2]!, O[3]!].sort((a, b) => a.rel!.l - b.rel!.l),
		cv = dc.cover,
		s6 = F.fb ? tes : ss;
	if (cv === "man" || cv === "man0") {
		man(7, w[0]!);
		man(8, w[1]!);
		man(6, O[4]!);
		man(10, O[5]!);
		if (cv === "man0") {
			man(9, rb);
		} else {
			zone(9, 17, 0, true);
		}
		if (blitz.has(5)) {
			man(4, rb);
		} else {
			man(5, rb);
		}
		zone(4, 6.5, -3 * tes);
		zone(5, 6.5, 2 * tes);
	} else if (cv === "c3") {
		zone(7, 14.5, -17.5, true);
		zone(8, 14.5, 17.5, true);
		zone(9, 17, 0, true);
		zone(10, 6, tes * 12.5);
		zone(6, 6, F.fb ? tes * 5 : ss === tes ? ss * 7.5 : ss * 12.5);
		zone(5, 7, 0.5);
		zone(4, 6.5, -tes * (ss === tes || F.fb ? 9 : 4.5));
	} else if (cv === "c2") {
		zone(9, 16.5, -13.5, true);
		zone(10, 16.5, 13.5, true);
		zone(7, 5, w[0]!.rel!.l + 1);
		zone(8, 5, w[1]!.rel!.l - 1);
		zone(5, 9, 0);
		zone(6, 7, s6 * 7.5);
		zone(4, 7, -s6 * 7.5);
	} else {
		zone(7, 18, -18, true);
		zone(8, 18, 18, true);
		zone(9, 20, -6, true);
		zone(10, 20, 6, true);
		zone(4, 9, -10);
		zone(5, 9, 0);
		zone(6, 9, 10);
	}
	for (const e of D) {
		if (!e.ai) {
			e.ai = { type: "zone", x: zx(6), z: zz(e.rel!.l * 0.7), deep: false };
		}
	}
	if (pa) {
		for (const i of [4, 5, 6, 10]) {
			if (D[i]!.ai!.type !== "rush") {
				D[i]!.ai!.delay = R.range(0.45, 0.85);
			}
		}
	}
}
