import type { FwdLat, PlayArt, RouteKey, XZ } from "../../types.ts";
import { HW } from "../../core/constants.ts";
import { clamp, hyp } from "../../core/math.ts";
import { routeRel } from "../../data/playbook.ts";
import type { Scrim } from "./lineup.ts";

export function drawOffenseArt(scrim: Scrim): void {
	const { pl, p, F, O, d, bz, maxF, mir, wx } = scrim;
	const isRun = pl.kind === "run";
	p.art = [];
	{
		const W2 = (q: FwdLat): XZ => [
			wx(clamp(q[0], -9, Math.min(maxF, 27))),
			clamp(bz + q[1] * d, -HW + 1.6, HW - 1.6),
		];
		if (!isRun) {
			const keys: Record<number, RouteKey> = {
				2: "X",
				3: "Z",
				4: F.fb ? "F" : "S",
				5: "Y",
				1: "H",
			};
			for (const i of [2, 3, 4, 5, 1]) {
				const sp = pl.routes[keys[i]!]!;
				if (!sp) {
					continue;
				}
				const r = routeRel(
						sp[0],
						O[i]!.rel!.f,
						O[i]!.rel!.l,
						sp[2]! !== undefined ? sp[2] * mir : undefined,
						sp[1] || 0,
					),
					pts = ([[O[i]!.rel!.f, O[i]!.rel!.l]] as FwdLat[]).concat(r.pts);
				if (r.cont) {
					const a = pts.at(-2)!,
						b = pts.at(-1)!,
						dx = b[0] - a[0],
						dy = b[1] - a[1],
						l = hyp(dx, dy) || 1;
					pts.push([b[0] + (dx / l) * 5, b[1] + (dy / l) * 5]);
				}
				p.art.push({
					k: i === 1 ? "rb" : "route",
					slot: i,
					pts: pts.map(W2),
				} as PlayArt);
			}
		} else {
			const rs = pl.run,
				s = rs.s * mir,
				hl =
					(rs.k === "inside"
						? 1.0
						: rs.k === "tackle"
							? 4.6
							: rs.k === "sneak"
								? 0.4
								: 9.5) * s;
			const st = (rs.k === "sneak" ? O[0]!.rel : O[1]!.rel)!,
				pts: FwdLat[] = [[st.f, st.l]];
			if (rs.k !== "sneak") {
				pts.push(
					F.gun
						? [-4.4, mir * 0.4]
						: rs.toss
							? [-5.2, hl * 0.55]
							: [-3, s * 0.9],
				);
			}
			pts.push([0.6, hl], [8, hl * 1.1]);
			p.art.push({
				k: "run",
				slot: rs.k === "sneak" ? 0 : 1,
				pts: pts.map(W2),
			});
		}
	}
}
