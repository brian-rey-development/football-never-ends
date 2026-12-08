import { HL, HW } from "../core/constants.ts";
import { clamp, hyp } from "../core/math.ts";
import { dist2 } from "../movement/steer.ts";
import type { Entity, GameState, LivePlay, Play, Rng } from "../types.ts";
import { contactTuning } from "./contact.tuning.ts";

export function updateEngagements(g: GameState, dt: number): void {
	const p: Play = g.play,
		R: Rng = g.rng,
		c: Entity | null = g.ball.carrier;
	for (const e of g.ents) {
		if (e.noEngT > 0) {
			e.noEngT -= dt;
		}
		if (e.stun > 0) {
			e.stun -= dt;
		}
		if (e.slowT > 0) {
			e.slowT -= dt;
		}
		if (e.tklCd > 0) {
			e.tklCd -= dt;
		}
		e.animT += dt;
	}
	for (const e of g.ents) {
		const a = e.ai;
		if (!a || e.down || e.stun > 0) {
			continue;
		}
		if (
			(a.type === "passblock" || a.type === "runblock") &&
			a.target &&
			!e.engaging
		) {
			const t: Entity = a.target;
			if (
				!t.down &&
				t.noEngT <= 0 &&
				t.team !== e.team &&
				dist2(e, t) < contactTuning.blockEngageRange
			) {
				if (!t.engagedBy) {
					t.engagedBy = e;
					e.engaging = t;
					t.dbl = false;
				} else if (t.engagedBy !== e) {
					t.dbl = true;
					e.engaging = t;
				}
			}
		}
	}
	for (const df of g.ents) {
		const bl: Entity | null = df.engagedBy;
		if (!bl) {
			continue;
		}
		if (
			bl.down ||
			bl.stun > 0 ||
			df.down ||
			dist2(df, bl) > contactTuning.blockBreakRange ||
			bl.engaging !== df
		) {
			df.engagedBy = null;
			if (bl.engaging === df) {
				bl.engaging = null;
			}
			continue;
		}
		let lam: number;
		if (p.kind === "pass" && !p.caught && !p.scramble && !p.thrown) {
			lam = p.rushBase! + p.rushRamp! * Math.max(0, p.t - 2.1);
		} else if (p.kind === "fg" || (p.kind === "punt" && !p.kicked)) {
			lam = 0.015;
		} else {
			lam = p.shedBase || 0.4;
			if (c && c.team !== df.team) {
				const dc: number = dist2(df, c);
				if (dc < 3.5) {
					lam += 0.5 * (1 - dc / 3.5);
				}
			}
		}
		lam *= Math.pow(df.info!.shed / bl.info!.blk, 2) * (df.dbl ? 0.5 : 1);
		if (p.kind === "pass" && df.slot >= 4 && !p.thrown) {
			lam *= p.blitzK || 1;
		}
		if (R.f() < lam * dt) {
			df.engagedBy = null;
			df.noEngT = 1.6;
			bl.engaging = null;
			bl.stun = contactTuning.shedStunTime;
			(p.sheds ??= []).push({ blocker: bl, at: p.t });
			for (const o of g.ents) {
				if (o.engaging === df) {
					o.engaging = null;
				}
			}
		} else if (p.kind === "run" || p.caught) {
			const dx: number = df.x - bl.x,
				dz: number = df.z - bl.z,
				dl: number = hyp(dx, dz) || 1,
				k: number = (0.9 * dt * bl.info!.blk) / df.info!.shed;
			df.x += (dx / dl) * k;
			df.z += (dz / dl) * k;
		}
	}
	for (const e of g.ents) {
		if (e.engaging && e.engaging.engagedBy !== e && !e.engaging.dbl) {
			e.engaging = null;
		}
	}
}

export function tryTackles(g: GameState): void {
	const b = g.ball,
		c: Entity | null = b.carrier,
		p: LivePlay = g.play as LivePlay,
		R: Rng = g.rng;
	if (!c || b.state !== "held" || p.over || p.noTackle) {
		return;
	}
	const d: number = g.dir[c.team]!;
	if (Math.abs(c.z) > HW) {
		p.finish({ end: "oob", x: c.x, z: clamp(c.z, -HW, HW), carrier: c });
		return;
	}
	if (c.x * d >= HL) {
		p.finish({ end: "td", x: c.x, z: c.z, carrier: c });
		return;
	}
	for (const e of g.ents) {
		if (e.team === c.team || e.down || e.stun > 0 || e.tklCd > 0) {
			continue;
		}
		const dd: number = dist2(e, c);
		if (
			dd >
			(e.engagedBy
				? contactTuning.tackleReachEngaged
				: contactTuning.tackleReach)
		) {
			continue;
		}
		e.tklCd = contactTuning.tackleCooldown;
		let pr: number =
			contactTuning.tackleProbBase -
			(e.noEngT > 0 ? 0.22 : 0) -
			(e.info!.pos === "DT" || e.info!.pos === "DE" ? 0.14 : 0) +
			(e.info!.tkl - 0.76) * 0.9 -
			(c.info!.elu - 0.72) * 0.8;
		if (e.info!.pos === "OL" || e.info!.pos === "QB" || e.info!.pos === "WR") {
			pr -= 0.12;
		}
		if (e.engagedBy) {
			pr *= 0.25;
		}
		let help: number = 0;
		for (const o of g.ents) {
			if (
				o !== e &&
				o.team === e.team &&
				!o.down &&
				o.stun <= 0 &&
				!o.engagedBy &&
				dist2(o, c) < 2.0
			) {
				help++;
			}
		}
		pr += 0.1 * Math.min(help, 2);
		if (c.slowT > 0) {
			pr += 0.12;
		}
		if (p.kind === "pass" && c === p.qb && !p.scramble) {
			pr = 0.9;
		}
		if (p.tklMod) {
			pr += p.tklMod;
		}
		if (
			R.chance(
				clamp(pr, contactTuning.tackleProbMin, contactTuning.tackleProbMax),
			)
		) {
			c.down = true;
			c.anim = "down";
			c.animT = 0;
			c.vx *= 0.55;
			c.vz *= 0.55;
			e.stun = contactTuning.tackleStunTime;
			e.anim = "dive";
			e.animT = 0;
			e.vx = c.vx;
			e.vz = c.vz;
			g.events.push({ type: "hit" });
			p.finish({
				end: "tackle",
				x: c.x + d * (0.3 + 0.13 * Math.max(0, c.vx * d)),
				z: c.z,
				carrier: c,
				tackler: e,
			});
			return;
		}
		e.stun = contactTuning.brokenTackleStunTime;
		e.anim = "dive";
		e.animT = 0;
		c.slowT = contactTuning.brokenTackleSlowTime;
		p.broken = (p.broken || 0) + 1;
		g.events.push({ type: "hit" });
	}
}
