import { HL, HW } from "../core/constants.ts";
import { clamp, hyp, lerp } from "../core/math.ts";
import { dist2, halt, seek } from "../movement/steer.ts";
import type {
	AiCarrier,
	AiMan,
	Ball,
	Entity,
	GameState,
	Play,
	XZ,
} from "../types.ts";

function nearestOpp(
	g: GameState,
	e: Entity,
	maxD?: number,
	pred?: (o: Entity) => unknown,
): Entity | null {
	let best: Entity | null = null,
		bd: number = maxD || 1e9;
	for (const o of g.ents) {
		if (o.team === e.team || o.down) {
			continue;
		}
		if (pred && !pred(o)) {
			continue;
		}
		const d: number = dist2(e, o);
		if (d < bd) {
			bd = d;
			best = o;
		}
	}
	return best;
}

export function runAI(g: GameState, e: Entity, dt: number): void {
	const a = e.ai,
		p: Play = g.play,
		b: Ball = g.ball;
	e.backpedal = false;
	e.spdMul = 1;
	if (!a) {
		halt(e);
		return;
	}
	if (a.delay! > 0) {
		a.delay! -= dt;
		return;
	}
	switch (a.type) {
		case "hold":
			halt(e);
			break;
		case "goto": {
			const d: number = seek(e, a.x, a.z, a.frac || 1, 1.5);
			if (
				a.then &&
				(d < 0.5 || (a.blockNear && nearestOpp(g, e, a.blockNear)))
			) {
				e.ai = a.then;
			}
			break;
		}
		case "route": {
			const w: XZ = a.pts[a.idx]!;
			if (w) {
				const last: boolean = a.idx === a.pts.length - 1 && !a.cont;
				const d: number = seek(e, w[0], w[1], 0.97, last ? 3.4 : 0);
				if (d < 0.9) {
					const pv: XZ = a.idx > 0 ? a.pts[a.idx - 1]! : [a.sx, a.sz];
					a.hx = w[0] - pv[0];
					a.hz = w[1] - pv[1];
					const hl: number = hyp(a.hx, a.hz) || 1;
					a.hx /= hl;
					a.hz /= hl;
					a.idx++;
					if (a.idx === a.brk && a.cover) {
						(a.cover.ai as AiMan).lag =
							g.rng.range(0.08, 0.4) * (1.75 - a.cover.info!.cov);
					}
				}
			} else if (a.cont) {
				const tx: number = e.x + a.hx * 5,
					tz: number = e.z + a.hz * 5;
				if (Math.abs(tz) > HW - 2 || Math.abs(tx) > HL + 8.5) {
					halt(e);
					e.faceTo = b;
				} else {
					seek(e, tx, tz, 0.97);
				}
			} else {
				halt(e);
				e.faceTo = p.qb || b;
			}
			if (e.anim !== "auto") {
				e.anim = "auto";
			}
			break;
		}
		case "toBall": {
			if (a.at !== undefined) {
				const dd: number = hyp(a.x - e.x, a.z - e.z),
					tr: number = Math.max(a.at - p.t, 0.06);
				seek(e, a.x, a.z, clamp(dd / tr / e.maxSpd, 0.05, 1), 0);
			} else {
				seek(e, a.x, a.z, 1, 1.0);
			}
			e.faceTo = null;
			if (b.state === "air" && hyp(a.x - e.x, a.z - e.z) < 3) {
				e.faceTo = b;
				if (a.hands && e.anim !== "catch") {
					e.anim = "catch";
					e.animT = 0;
				}
			}
			break;
		}
		case "man": {
			const r: Entity = a.target,
				dO: number = -g.dir[e.team]!;
			if (a.lag! > 0) {
				a.lag! -= dt;
				break;
			}
			const ahead: number = (e.x - r.x) * dO;
			if (!a.closed && ahead > 3.2) {
				e.dvx = dO * e.maxSpd * 0.42;
				e.dvz = clamp((r.z - e.z) * 1.2, -3, 3);
				e.backpedal = true;
				e.faceTo = r;
			} else {
				a.closed = true;
				seek(
					e,
					r.x + r.vx * 0.32 + dO * 0.8,
					r.z + r.vz * 0.32 + (a.shade || 0),
					1,
					0.8,
				);
				e.faceTo = null;
			}
			break;
		}
		case "zone": {
			const dO: number = -g.dir[e.team]!;
			let tx: number = a.x,
				tz: number = a.z;
			if (a.deep) {
				let deepest: number = a.x * dO;
				for (const r of p.recv) {
					if (Math.abs(r.z - a.z) < 9.5 && r.x * dO > a.x * dO - 7) {
						deepest = Math.max(deepest, r.x * dO + 2.6);
						tz = lerp(a.z, r.z, 0.55);
					}
				}
				tx = dO * Math.min(deepest, HL + 8);
			} else {
				let best: Entity | null = null,
					bd: number = 10;
				for (const r of p.recv) {
					const d: number = hyp(r.x - a.x, r.z - a.z);
					if (d < bd) {
						bd = d;
						best = r;
					}
				}
				if (best) {
					tx = lerp(a.x, best.x + best.vx * 0.3 + dO * 1.2, 0.84);
					tz = lerp(a.z, best.z + best.vz * 0.3, 0.84);
				}
			}
			const d: number = seek(e, tx, tz, 0.97, 1.2);
			e.faceTo = p.qb || b;
			if (d > 1.5 && (tx - e.x) * dO > 0) {
				e.backpedal = true;
			}
			break;
		}
		case "read": {
			e.dvx = 0;
			e.dvz = clamp(b.z - e.z, -1, 1) * 2.5;
			e.faceTo = b;
			a.t -= dt;
			if (a.t <= 0) {
				e.ai = { type: "pursue" };
			}
			break;
		}
		case "rush": {
			const t: Entity = a.target;
			seek(e, t.x, t.z, 1);
			break;
		}
		case "pursue": {
			const c: Entity | null = b.carrier;
			if (c && c.team !== e.team) {
				if (!a.k) {
					a.k = g.rng.range(0.6, 1.0);
				}
				const d: number = dist2(e, c),
					tl: number = Math.min(d / e.maxSpd, 1.1) * a.k;
				let tx: number = c.x + c.vx * tl;
				const tz: number = c.z + c.vz * tl;
				if (a.contain) {
					const dO: number = -g.dir[e.team]!;
					const want: number = c.x * dO + clamp(d * 0.35, 0, 7);
					if (e.x * dO < want && d > 6) {
						tx = dO * want;
					}
				}
				seek(e, tx, tz, 1);
			} else if (p.land) {
				seek(e, p.land.x, p.land.z, 1, 1);
			} else {
				seek(e, b.x, b.z, 1, 1);
			}
			break;
		}
		case "cover": {
			const c: Entity | null = b.carrier;
			if (c && c.team !== e.team && b.state === "held") {
				e.ai = { type: "pursue" };
				break;
			}
			if (p.land) {
				const d: number = hyp(p.land.x - e.x, p.land.z - e.z);
				const k: number = clamp(1 - (d - 8) / 25, 0, 1);
				seek(e, p.land.x, lerp(a.lane, p.land.z, k), 0.98, 1.5);
			} else {
				halt(e);
			}
			break;
		}
		case "passblock": {
			const t: Entity | null = a.target,
				q: Entity = a.protect;
			if (!t || t.down) {
				const n: Entity | null = nearestOpp(
					g,
					e,
					9,
					(o: Entity) =>
						!o.engagedBy &&
						o.ai &&
						(o.ai.type === "rush" || o.ai.type === "pursue"),
				);
				if (n) {
					a.target = n;
				} else {
					halt(e);
					e.faceTo = b;
				}
				break;
			}
			const dx: number = q.x - t.x,
				dz: number = q.z - t.z,
				dl: number = hyp(dx, dz) || 1;
			seek(e, t.x + (dx / dl) * 0.95, t.z + (dz / dl) * 0.95, 1, 0.8);
			e.faceTo = t;
			e.anim = "block";
			break;
		}
		case "runblock": {
			let t: Entity | null = a.target;
			if (
				a.dyn &&
				(!t || t.down || dist2(e, t) > 14 || (t.engagedBy && t.engagedBy !== e))
			) {
				const c: Entity | null = b.carrier;
				t = a.target = nearestOpp(
					g,
					e,
					13,
					(o: Entity) => !o.engagedBy || o.engagedBy === e,
				);
				if (!t) {
					if (c && c !== e) {
						seek(e, c.x + g.dir[e.team]! * 4, c.z, 0.9, 2);
					} else {
						halt(e);
					}
					e.anim = "auto";
					break;
				}
			}
			if (!t || t.down) {
				halt(e);
				e.anim = "auto";
				break;
			}
			const c: { x: number; z: number } =
				b.carrier && b.carrier.team === e.team ? b.carrier : a.aim || b;
			const dx: number = c.x - t.x,
				dz: number = c.z - t.z,
				dl: number = hyp(dx, dz) || 1;
			const d: number = seek(
				e,
				t.x + (dx / dl) * 0.9,
				t.z + (dz / dl) * 0.9,
				1,
				0.6,
			);
			e.faceTo = t;
			e.anim = d < 2.5 ? "block" : "auto";
			break;
		}
		case "carrier":
			carrierSteer(g, e, a);
			break;
		case "drift": {
			seek(e, a.x, a.z, 0.5, 2);
			e.faceTo = b;
			break;
		}
	}
}

function carrierSteer(g: GameState, c: Entity, a: AiCarrier): void {
	const d: number = g.dir[c.team]!,
		sp: number = Math.max(4, hyp(c.vx, c.vz)),
		T: number = 0.42;
	const cur: number = Math.atan2(c.vz, c.vx * d + 1e-6);
	let best: number = -1e9,
		bh: number = 0;
	const hole = a.hole && (c.x - a.hole.x) * d < -0.4 ? a.hole : null;
	for (let ang = -80; ang <= 80; ang += 10) {
		const h: number = (ang * Math.PI) / 180,
			hx: number = Math.cos(h) * d,
			hz: number = Math.sin(h);
		const px: number = c.x + hx * sp * T,
			pz: number = c.z + hz * sp * T;
		let s: number = Math.cos(h) * 7.5;
		for (const o of g.ents) {
			if (o.team === c.team || o.down) {
				continue;
			}
			const ox: number = o.x + o.vx * T * 0.6,
				oz: number = o.z + o.vz * T * 0.6;
			const dd: number = hyp(ox - px, oz - pz);
			if (dd < 5) {
				const w: number = o.engagedBy || o.stun > 0 ? 0.15 : 1;
				s -= w * (5 - dd) * (5 - dd) * 0.22;
			}
		}
		const edge: number = Math.abs(pz) - (HW - 1.6);
		if (edge > 0) {
			s -= edge * 5;
		}
		s += 1.5 * Math.cos(h - cur);
		if (hole) {
			s -= hyp(px - hole.x, pz - hole.z) * 1.3;
		}
		if (s > best) {
			best = s;
			bh = h;
		}
	}
	c.dvx = Math.cos(bh) * d * c.maxSpd;
	c.dvz = Math.sin(bh) * c.maxSpd;
	c.faceTo = null;
}
