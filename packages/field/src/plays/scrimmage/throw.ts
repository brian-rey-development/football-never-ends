import type {
	AiMan,
	Entity,
	Point,
	ScoredThrow,
	ThrowChoice,
	PassPlayDef,
} from "../../types.ts";
import { HL, HW } from "../../core/constants.ts";
import { clamp, hyp } from "../../core/math.ts";
import { halt } from "../../movement/steer.ts";
import { give, launch } from "../../movement/ball.ts";
import { side } from "../../core/units.ts";
import { banner } from "../../core/text.ts";
import type { Scrim } from "./lineup.ts";

/** Everything that happens to the ball once the quarterback decides to let go of it. */
export function passing(scrim: Scrim, pl: PassPlayDef) {
	const { g, p, R, D, qb, off, def, d, los, toGo } = scrim;
	function allPursue(team: number, delayMax?: number): void {
		for (const e of side(g, team)) {
			if (!e.down) {
				e.ai = {
					type: "pursue",
					delay: R.range(0.05, delayMax || 0.3),
					contain: e.slot >= 9,
				};
			}
		}
	}
	function allBlock(team: number, except: Entity): void {
		for (const e of side(g, team)) {
			if (e !== except && !e.down) {
				e.ai = { type: "runblock", target: null, dyn: true };
				if (e.anim !== "auto") {
					e.anim = "auto";
				}
			}
		}
	}
	const predict = (r: Entity, T: number): Point => {
		const a = r.ai!;
		let x = r.x,
			z = r.z;
		if (a.type !== "route") {
			return { x, z };
		}
		let rem = Math.max(hyp(r.vx, r.vz), r.maxSpd * 0.8) * T * 0.97,
			i = a.idx,
			hx = a.hx,
			hz = a.hz;
		while (rem > 0 && i < a.pts.length) {
			const w = a.pts[i]!,
				dl = hyp(w[0] - x, w[1] - z);
			if (dl > rem) {
				x += ((w[0] - x) / dl) * rem;
				z += ((w[1] - z) / dl) * rem;
				rem = 0;
			} else {
				if (dl > 0.01) {
					hx = (w[0] - x) / dl;
					hz = (w[1] - z) / dl;
				}
				x = w[0];
				z = w[1];
				rem -= dl;
				i++;
			}
		}
		if (rem > 0 && a.cont) {
			x += hx * rem;
			z += hz * rem;
		}
		return {
			x: clamp(x, -HL - 9.3, HL + 9.3),
			z: clamp(z, -HW + 0.8, HW - 0.8),
		};
	};
	const flightT = (dd: number): number => dd / (24.5 - 0.15 * Math.min(dd, 55));
	function evaluate(): ScoredThrow | null {
		let best: { r: Entity; T: number; tp: Point; sep: number } | null = null,
			bs = -1e9;
		for (const r of p.recv) {
			if (r.down) {
				continue;
			}
			const a = r.ai!;
			if (a.type !== "route") {
				continue;
			}
			const bw = a.pts[Math.min(a.brk, a.pts.length - 1)]!;
			const ready =
				a.idx >= a.brk || hyp(bw[0] - r.x, bw[1] - r.z) < 2.6 || p.t > 2.5;
			if (!ready) {
				continue;
			}
			let T = 0.6,
				tp: Point = { x: r.x, z: r.z };
			for (let k = 0; k < 3; k++) {
				tp = predict(r, T + 0.22);
				T = flightT(hyp(tp.x - qb.x, tp.z - qb.z));
			}
			let sep = 99;
			for (const o of D) {
				if (o.down) {
					continue;
				}
				const k = Math.min(T, 0.55);
				const dd = hyp(o.x + o.vx * k - tp.x, o.z + o.vz * k - tp.z);
				if (dd < sep) {
					sep = dd;
				}
			}
			const gain = (tp.x - los) * d;
			let s =
				Math.min(sep, 8) +
				clamp(gain, -3, 30) * 0.05 -
				Math.max(0, gain - Math.max(8, toGo + 2)) * 0.07 +
				(gain >= toGo ? 0.7 : 0) -
				Math.max(0, T - 1.1) * 2.2 +
				R.range(-0.5, 0.5);
			if (pl.id === "hailmary") {
				s = Math.min(sep, 8) + gain * 0.2;
			}
			if (gain < -1) {
				s -= 1;
			}
			if (s > bs) {
				bs = s;
				best = { r, T, tp, sep };
			}
		}
		return best ? Object.assign(best, { s: bs }) : null;
	}
	function throwTo(c: ThrowChoice, pressured: boolean): void {
		p.pending = { at: p.t + 0.24, c, pressured };
		qb.anim = "throw";
		qb.animT = 0;
		qb.faceAng = undefined;
		qb.faceTo = c.tp;
		halt(qb);
	}
	function release(): void {
		const c = p.pending!.c,
			r = c.r;
		p.pending = null;
		p.thrown = true;
		p.target = r;
		let T = c.T,
			tp = c.tp;
		if (r) {
			for (let k = 0; k < 2; k++) {
				tp = predict(r, T);
				T = flightT(hyp(tp.x - qb.x, tp.z - qb.z));
			}
		}
		const dd = hyp(tp.x - qb.x, tp.z - qb.z);
		const sig = r
			? (0.62 + 0.08 * dd) * (1.62 - qb.info!.thr) * (c.pressured ? 1.7 : 1)
			: 0;
		const tx = tp.x + R.gauss() * sig,
			tz = tp.z + R.gauss() * sig;
		p.land = { x: tx, z: tz };
		p.arrive = p.t + T;
		p.airYds = (tx - los) * d;
		launch(g, tx, r ? 1.45 : 0.3, tz, T, {
			x: qb.x + Math.cos(qb.face) * 0.5,
			y: 2.0,
			z: qb.z + Math.sin(qb.face) * 0.5,
		});
		g.events.push({ type: "throw" });
		qb.info!.s.patt++;
		p.att = true;
		if (r) {
			r.info!.s.tgt++;
			r.ai = { type: "toBall", x: tx, z: tz, hands: true, at: p.arrive };
			const near = D.filter((o) => !o.down && !(o.ai && o.ai.type === "rush"))
				.map((o): [number, Entity] => [hyp(o.x - tx, o.z - tz), o])
				.sort((a, b) => a[0] - b[0]);
			for (let i = 0; i < near.length; i++) {
				const o = near[i]![1];
				if (
					i < 2 ||
					near[i]![0] < 9 ||
					(o.ai && (o.ai as AiMan).target === r)
				) {
					o.ai = {
						type: "toBall",
						x: tx,
						z: tz,
						delay: R.range(0.12, 0.3) * (1.7 - o.info!.cov),
					};
				}
			}
		}
		for (const o of D) {
			if (o.ai && o.ai.type === "rush") {
				o.ai = { type: "drift", x: qb.x, z: qb.z };
			}
		}
	}
	function incomplete(text: string): void {
		p.incText = text;
		p.dead = 0.85;
		p.noTackle = true;
		const b = g.ball;
		b.state = "loose";
		b.vx *= 0.5;
		b.vz *= 0.5;
		for (const e of g.ents) {
			if (e.ai && e.ai.type !== "hold") {
				e.ai = { type: "hold" };
			}
			if (e.anim === "catch" || e.anim === "block") {
				e.anim = "auto";
			}
		}
	}
	function resolve(): void {
		p.resolved = true;
		const r = p.target,
			L = p.land!;
		if (!r) {
			return incomplete(qb.info!.short + " throws the ball away");
		}
		const inb = Math.abs(L.z) < HW && Math.abs(L.x) < HL + 10;
		const dr = hyp(r.x - L.x, r.z - L.z);
		let dn: Entity | null = null,
			dmin = 99;
		for (const o of D) {
			if (o.down || o.stun > 0) {
				continue;
			}
			const dd = hyp(o.x - L.x, o.z - L.z);
			if (dd < dmin) {
				dmin = dd;
				dn = o;
			}
		}
		const intercept = (): void => {
			p.turnover = true;
			p.intBy = dn!;
			p.intAt = dn!.x;
			dn!.info!.s.int++;
			qb.info!.s.pint++;
			give(g, dn!);
			dn!.anim = "auto";
			dn!.ai = { type: "carrier" };
			p.caught = true;
			p.shedBase = 0.6;
			allPursue(off, 0.5);
			allBlock(def, dn!);
			banner(g, "Interception", def);
		};
		if (!inb) {
			return incomplete(
				qb.info!.short + " pass incomplete, out of reach of " + r.info!.short,
			);
		}
		if (dr > 1.75) {
			if (dmin < 1.0 && R.chance(0.3)) {
				return intercept();
			}
			return incomplete(
				qb.info!.short +
					" pass incomplete, " +
					(R.chance(0.5) ? "overthrown" : "off target") +
					" for " +
					r.info!.short,
			);
		}
		if (dmin < 2.3) {
			const adv = dr - dmin;
			const pInt = clamp(
				0.1 + 0.055 * adv + (dn!.info!.cov - 0.76) * 0.12,
				0.012,
				0.3,
			);
			const pBrk = clamp(
				0.68 + 0.14 * adv + (dn!.info!.cov - r.info!.hands) * 0.6 - dmin * 0.07,
				0.1,
				0.72,
			);
			const u = R.f();
			if (u < pInt) {
				return intercept();
			}
			if (u < pInt + pBrk) {
				dn!.anim = "catch";
				dn!.animT = 0;
				if (R.chance(0.055)) {
					p.dpi = { x: L.x, z: L.z, by: dn! };
				}
				return incomplete(
					qb.info!.short + " pass incomplete, broken up by " + dn!.info!.short,
				);
			}
			if (!R.chance(0.91 + (r.info!.hands - 0.8) * 0.4)) {
				return incomplete(
					qb.info!.short +
						" pass incomplete, " +
						r.info!.short +
						" could not hold on",
				);
			}
		} else if (!R.chance(0.955 + (r.info!.hands - 0.8) * 0.3)) {
			return incomplete(
				qb.info!.short + " pass incomplete, dropped by " + r.info!.short,
			);
		}
		p.caught = true;
		p.catchX = r.x;
		give(g, r);
		r.anim = "auto";
		r.ai = { type: "carrier" };
		r.slowT = 0.45;
		g.events.push({ type: "catch" });
		qb.info!.s.pcmp++;
		r.info!.s.rec++;
		allPursue(def, 0.28);
		allBlock(off, r);
	}
	return { evaluate, throwTo, release, resolve };
}
