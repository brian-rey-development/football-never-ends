import type { Entity, GameState, Play, PlayerInfo } from "../types.ts";
import { hyp } from "./math.ts";
import { ACC } from "../data/roster.ts";

export function side(g: GameState, t: number): Entity[] {
	return g.ents.slice(t * 11, t * 11 + 11);
}

export function setUnit(g: GameState, t: number, arr: PlayerInfo[]): boolean {
	let ch = false;
	const S = side(g, t);
	for (let i = 0; i < 11; i++) {
		const e = S[i]!;
		if (e.info !== arr[i]!) {
			ch = true;
		}
		e.info = arr[i]!;
		e.maxSpd = arr[i]!.spd;
		e.acc = ACC[arr[i]!.pos];
	}
	return ch;
}

export function place(g: GameState, p: Play): void {
	g.playNo++;
	let far = 0;
	for (const e of g.ents) {
		far = Math.max(far, hyp(e.x - e.pre!.x, e.z - e.pre!.z));
	}
	const cut = p.unitsChanged || far > 26 || g.playNo === 1 || g.forceCut;
	g.forceCut = false;
	for (const e of g.ents) {
		if (cut) {
			const own = -g.dir[e.team]!;
			e.x = e.pre!.x + own * g.rng.range(1.5, 4.5);
			e.z = e.pre!.z + g.rng.range(-1.5, 1.5);
			e.vx = e.vz = 0;
			e.face = e.pre!.face;
		}
		e.down = false;
		e.stun = 0;
		e.engagedBy = null;
		e.engaging = null;
		e.noEngT = 0;
		e.tklCd = 0;
		e.hasBall = false;
		e.anim = "auto";
		e.animT = 0;
		e.ai = null;
		e.custom = false;
		e.faceAng = undefined;
		e.celebrate = false;
		e.faceTo = null;
		e.backpedal = false;
		e.slowT = 0;
		e.dbl = false;
		e.spdMul = 1;
	}
	if (cut) {
		g.events.push({ type: "cut" });
	}
	const b = g.ball;
	if (b.carrier) {
		b.carrier.hasBall = false;
	}
	b.state = "dead";
	b.carrier = null;
	b.x = p.ballPos.x;
	b.z = p.ballPos.z;
	b.y = p.ballPos.y || 0.15;
	b.vx = b.vy = b.vz = 0;
	g.showLines = p.kind !== "kickoff" && !p.pat;
}
