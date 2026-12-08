import type { RouteKey, PassPlayDef } from "../../types.ts";
import { HW } from "../../core/constants.ts";
import { clamp, hyp, lerp } from "../../core/math.ts";
import { seek, halt, dist2 } from "../../movement/steer.ts";
import { xfer } from "../../movement/ball.ts";
import type { Scrim } from "./lineup.ts";
import { assignCoverage } from "./coverage.ts";
import { assignProt } from "./protection.ts";
import { passing } from "./throw.ts";

export function setupPass(scrim: Scrim, pl: PassPlayDef): void {
	const {
		g,
		dc,
		p,
		R,
		F,
		O,
		D,
		qb,
		rb,
		d,
		fo,
		mir,
		wx,
		wz,
		tes,
		blitz,
		mkRoute,
	} = scrim;
	/* ---- pass ---- */
	const depth = pl.depth,
		quick = depth === "quick",
		pa = !!pl.pa;
	const dropF = F.gun ? (quick ? -5.6 : -7.2) : quick ? -4.6 : -7.4;
	p.rushBase = pa ? 0.045 : 0.12;
	p.rushRamp = pa ? 0.2 : 0.3;
	p.blitzK = 3;
	p.hotP = 0.95;
	p.engF = 0.2;
	p.shedBase = 0.5;
	p.zone = dc.cover !== "man" && dc.cover !== "man0";
	p.pa = pa;
	p.tklMod =
		(dc.cover === "man0" ? -0.14 : blitz.size ? -0.05 : 0) + (pl.tk || 0);
	p.snap = function (): void {
		xfer(g, qb, F.gun ? 0.3 : 0.1, null, F.gun ? 0.5 : 0.1);
		for (const e of O) {
			e.anim = "auto";
		}
		const rt = pl.routes,
			keys: Record<number, RouteKey> = {
				2: "X",
				3: "Z",
				4: F.fb ? "F" : "S",
				5: "Y",
				1: "H",
			},
			routed: Record<number, number> = {};
		for (const i of [2, 3, 4, 5, 1]) {
			const sp = rt[keys[i]!]!;
			if (!sp) {
				continue;
			}
			if (i === 1 && !F.empty && blitz.size > 1 && !pa && R.chance(0.7)) {
				continue;
			}
			mkRoute(
				O[i]!,
				sp[0],
				sp[2]! !== undefined ? sp[2] * mir : undefined,
				sp[1] || 0,
			);
			routed[i] = 1;
		}
		const rushers = [D[0]!, D[1]!, D[2]!, D[3]!];
		for (const i of blitz) {
			rushers.push(D[i]!);
		}
		for (const r of rushers) {
			r.ai = { type: "rush", target: qb };
		}
		const bl = [O[6]!, O[7]!, O[8]!, O[9]!, O[10]!];
		for (const i of [5, 4]) {
			if (!routed[i]) {
				bl.push(O[i]!);
			}
		}
		if (!routed[1] && !pa) {
			bl.push(rb);
		}
		assignProt(bl, rushers, qb, d);
		if (pa) {
			rb.ai = {
				type: "goto",
				x: wx(-3.0),
				z: wz(tes * 0.9),
				frac: 0.9,
				then: {
					type: "goto",
					x: wx(-0.8),
					z: wz(tes * 2.2),
					frac: 0.8,
					then: { type: "passblock", target: null, protect: qb },
				},
			};
		}
		assignCoverage(scrim, pa);
		qb.custom = true;
		p.setT =
			Math.abs(dropF - qb.rel!.f) / 5.2 +
			(F.gun ? 0.35 : 0.2) +
			(pa ? 0.75 : 0);
		p.readT =
			(quick
				? Math.max(1.15, p.setT - 0.1)
				: Math.max(p.setT + 0.3, depth === "deep" ? 2.1 : 1.75)) -
			(blitz.size > 1 ? 0.3 : 0);
		p.nextRead = 0;
	};
	const { evaluate, throwTo, release, resolve } = passing(scrim, pl);
	p.update = function (dt: number): void {
		const b = g.ball;
		if (p.dead !== undefined) {
			p.dead -= dt;
			if (p.dead <= 0) {
				p.finish({ end: "inc" });
			}
			return;
		}
		if (!p.thrown && !p.scramble) {
			const has = b.state === "held" && b.carrier === qb;
			if (p.pending) {
				halt(qb);
				if (p.t >= p.pending.at && has) {
					release();
				}
			} else {
				const dx = wx(dropF),
					dz = wz(0);
				if (pa && p.t < 0.72) {
					seek(qb, wx(-2.5), wz(tes * 0.5), 0.6, 1);
					qb.faceAng = undefined;
					qb.faceTo = rb;
				} else if (p.t < p.setT!) {
					seek(qb, dx, dz, 0.68, 0.8);
					qb.faceTo = null;
					qb.faceAng = fo;
				} else {
					halt(qb);
					qb.faceAng = fo;
				}
				let pres = 99;
				for (const o of D) {
					if (o.down || o.engagedBy || o.stun > 0) {
						continue;
					}
					if (o.ai && o.ai.type === "rush") {
						pres = Math.min(pres, dist2(o, qb));
					}
				}
				if (pres < 5 && p.t >= p.setT!) {
					let ax = 0,
						az = 0;
					for (const o of D) {
						if (
							!o.engagedBy &&
							o.ai &&
							o.ai.type === "rush" &&
							dist2(o, qb) < 5
						) {
							ax += qb.x - o.x;
							az += qb.z - o.z;
						}
					}
					const al = hyp(ax, az) || 1;
					qb.dvx = (ax / al) * 2.2;
					qb.dvz = (az / al) * 2.2;
				}
				if (has && !p.hot && p.t > 0.6 && p.t < p.readT!) {
					for (const o of D) {
						if (o.ai && o.ai.free && !o.down && dist2(o, qb) < 6) {
							p.hot = true;
							if (R.chance(p.hotP!)) {
								p.readT = p.t + 0.06;
							}
							break;
						}
					}
				}
				if (has && p.t >= p.readT! && p.t >= p.nextRead!) {
					p.nextRead = p.t + 0.13;
					const pressured = pres < 2.5;
					let u0 = 1;
					if (pressured && !p.presSeen) {
						p.presSeen = true;
						u0 = R.f();
					}
					const c = u0 < 0.3 ? null : evaluate();
					const thr =
						lerp(4.3, 2.2, clamp((p.t - p.readT!) / 2.0, 0, 1)) -
						(pressured ? 0.7 : 0) -
						(p.hot ? 0.9 : 0);
					if (c && c.s >= thr) {
						throwTo(c, pressured);
					} else if (
						u0 < 0.3 ||
						(pressured && p.t > 1.3 && R.chance(0.3)) ||
						p.t > 3.9
					) {
						const u = u0 < 0.3 ? u0 * 2 : R.f();
						if (u < 0.34) {
							p.scramble = true;
							p.scrambleAt = p.t;
							qb.custom = false;
							qb.faceAng = undefined;
							qb.ai = { type: "carrier" };
							p.shedBase = 0.9;
							for (const o of D) {
								if (!o.ai || o.ai.type !== "rush") {
									o.ai = { type: "pursue", delay: R.range(0.2, 0.6) };
								}
							}
							for (const r of p.recv) {
								r.ai = { type: "runblock", target: null, dyn: true };
							}
						} else if (u < 0.62 && p.t > (p.hot ? 1.1 : 1.6)) {
							const sz = (qb.z > 0 ? 1 : -1) * (HW + 3);
							throwTo(
								{ r: null, T: 1.0, tp: { x: qb.x + d * 9, z: sz } },
								true,
							);
						} else if (c && (pres < 2.3 || p.t > 5.2)) {
							throwTo(c, true);
						}
					}
				}
			}
		} else if (p.thrown) {
			halt(qb);
			qb.faceAng = undefined;
			if (!p.resolved && p.t >= p.arrive!) {
				resolve();
			}
		}
		if (p.t > 12 && !p.over) {
			p.finish({
				end: "tackle",
				x: (g.ball.carrier || qb).x,
				z: (g.ball.carrier || qb).z,
				carrier: g.ball.carrier || qb,
			});
		}
	};
}
