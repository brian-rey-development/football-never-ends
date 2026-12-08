import type { AiRunBlock, Entity, Point, RunPlayDef } from "../../types.ts";
import { hyp } from "../../core/math.ts";
import { seek, halt, dist2 } from "../../movement/steer.ts";
import { xfer } from "../../movement/ball.ts";
import type { Scrim } from "./lineup.ts";

function assignBlocks(
	blockers: Entity[],
	targets: Entity[],
	type: "runblock",
	extra: Partial<AiRunBlock>,
): Set<Entity> {
	const pairs: [number, Entity, Entity][] = [];
	for (const bl of blockers) {
		for (const t of targets) {
			pairs.push([
				hyp(bl.pre!.x - t.pre!.x, (bl.pre!.z - t.pre!.z) * 1.6),
				bl,
				t,
			]);
		}
	}
	pairs.sort((a, b) => a[0] - b[0]);
	const ub = new Set<Entity>(blockers),
		ut = new Set<Entity>(targets);
	for (const [, bl, t] of pairs) {
		if (ub.has(bl) && ut.has(t)) {
			ub.delete(bl);
			ut.delete(t);
			bl.ai = Object.assign({ type, target: t }, extra) as AiRunBlock;
		}
	}
	for (const bl of ub) {
		let best: Entity | null = null,
			bd = 1e9;
		for (const t of targets) {
			const dd = hyp(bl.pre!.x - t.pre!.x, bl.pre!.z - t.pre!.z);
			if (dd < bd) {
				bd = dd;
				best = t;
			}
		}
		bl.ai = Object.assign({ type, target: best }, extra) as AiRunBlock;
	}
	return ut;
}

export function setupRun(scrim: Scrim, pl: RunPlayDef): void {
	const { g, dc, p, R, F, O, D, qb, rb, d, fo, mir, wx, wz, blitz, mkRoute } =
		scrim;
	const rs = pl.run,
		s = rs.s * mir,
		kind = rs.k,
		sneak = kind === "sneak",
		draw = !!rs.draw,
		toss = !!rs.toss;
	const holeL =
		(kind === "inside" ? 1.0 : kind === "tackle" ? 4.6 : sneak ? 0.4 : 9.5) * s;
	const hole: Point = { x: wx(0.6), z: wz(holeL) };
	p.runKind = kind;
	p.runSide = s;
	p.engF = 0.3;
	p.shedBase = rs.sh || 0.2;
	p.handed = false;
	p.tklMod = -0.112 - 0.06 * blitz.size + (pl.tk || 0);
	p.draw = draw;
	p.snap = function (): void {
		xfer(
			g,
			qb,
			F.gun ? 0.3 : 0.1,
			sneak
				? () => {
						p.handed = true;
						qb.ai = { type: "carrier", hole };
					}
				: null,
			F.gun ? 0.5 : 0.1,
		);
		for (const e of O) {
			e.anim = "auto";
		}
		const box = [D[0]!, D[1]!, D[2]!, D[3]!, D[4]!, D[5]!, D[10]!];
		if (F.fb) {
			box.push(D[6]!);
		}
		const bl = [O[6]!, O[7]!, O[8]!, O[9]!, O[10]!];
		if (!F.split) {
			bl.push(O[5]!);
		}
		const left = assignBlocks(bl, box, "runblock", { aim: hole });
		if (F.fb) {
			let t: Entity | null = null,
				bd = 1e9;
			for (const o of left) {
				const dd = hyp(o.pre!.x - hole.x, o.pre!.z - hole.z);
				if (dd < bd) {
					bd = dd;
					t = o;
				}
			}
			O[4]!.ai = {
				type: "goto",
				x: hole.x,
				z: hole.z,
				then: { type: "runblock", target: t, dyn: true },
			};
		} else {
			O[4]!.ai = { type: "runblock", target: D[6]!, aim: hole };
		}
		if (F.split) {
			O[5]!.ai = { type: "runblock", target: D[10]!, aim: hole };
		}
		const w = [O[2]!, O[3]!].sort((a, b) => a.rel!.l - b.rel!.l);
		if (draw) {
			mkRoute(w[0]!, "go");
			mkRoute(w[1]!, "go");
		} else {
			w[0]!.ai = { type: "runblock", target: D[7]!, aim: hole };
			w[1]!.ai = { type: "runblock", target: D[8]!, aim: hole };
		}
		const lag = draw ? 1.3 : 0;
		for (let i = 0; i < 4; i++) {
			D[i]!.ai = draw
				? { type: "pursue", delay: R.range(0.8, 1.15) }
				: { type: "pursue" };
		}
		for (const i of [4, 5]) {
			D[i]!.ai = blitz.has(i)
				? { type: "pursue" }
				: {
						type: "read",
						t:
							R.range(0.7, 1.05) +
							lag +
							(R.chance(0.28) ? R.range(0.3, 0.7) : 0),
					};
		}
		D[6]!.ai = F.fb
			? { type: "read", t: R.range(0.55, 0.9) + lag }
			: { type: "read", t: R.range(0.75, 1.05) + lag };
		D[7]!.ai = { type: "read", t: R.range(0.75, 1.05) + lag };
		D[8]!.ai = { type: "read", t: R.range(0.75, 1.05) + lag };
		const deep = dc.shell === 2 ? 0.25 : 0;
		D[9]!.ai = {
			type: "read",
			t: R.range(0.9, 1.3) + lag + (R.chance(0.2) ? 0.5 : 0),
		};
		D[10]!.ai = {
			type: "read",
			t: R.range(0.7, 1.0) + deep + lag + (R.chance(0.25) ? 0.5 : 0),
		};
		if (sneak) {
			rb.ai = { type: "runblock", target: null, dyn: true };
			return;
		}
		p.mesh = F.gun
			? { x: wx(-4.4), z: wz(mir * 0.4) }
			: toss
				? { x: wx(-5.2), z: wz(holeL * 0.55) }
				: { x: wx(-3.0), z: wz(s * 0.9) };
		rb.custom = true;
		qb.custom = true;
	};
	p.update = function (dt: number): void {
		const b = g.ball;
		if (sneak || p.handed) {
			return;
		}
		if (draw && p.t < 0.7) {
			seek(qb, wx(-6.3), wz(0), 0.5, 1);
			qb.faceAng = fo;
			halt(rb);
			rb.faceTo = qb;
			return;
		}
		qb.faceAng = undefined;
		if (draw) {
			p.mesh!.x = qb.x + d * 0.7;
			p.mesh!.z = qb.z + (rb.z > qb.z ? -0.4 : 0.4);
		}
		if (F.gun || toss) {
			halt(qb);
			qb.faceTo = rb;
		} else {
			seek(qb, wx(-2.3), wz(s * 0.45), 0.7, 1);
			qb.faceTo = rb;
		}
		seek(rb, p.mesh!.x, p.mesh!.z, 0.92);
		const ready = b.state === "held" && b.carrier === qb;
		if (
			ready &&
			!p.xferring &&
			(toss ? p.t > 0.32 : dist2(qb, rb) < 1.25 || p.t > (draw ? 2.2 : 1.5))
		) {
			p.xferring = true;
			xfer(
				g,
				rb,
				toss ? 0.42 : 0.12,
				() => {
					p.handed = true;
					rb.custom = false;
					qb.custom = false;
					rb.ai = { type: "carrier", hole };
					qb.ai = { type: "drift", x: wx(-6), z: wz(-s * 2) };
				},
				toss ? 0.9 : 0.05,
			);
		}
		if (p.xferring) {
			seek(rb, hole.x, hole.z, 0.95);
		}
	};
}
