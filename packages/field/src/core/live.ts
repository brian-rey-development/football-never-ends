import { runAI } from "../ai/behaviors.ts";
import { tryTackles, updateEngagements } from "../ai/contact.ts";
import { moveEnt, separate } from "../movement/move.ts";
import { stepBall } from "../movement/ball.ts";
import type {
	Anim,
	Ball,
	Entity,
	GameState,
	LivePlay,
	Point,
} from "../types.ts";

function record(g: GameState): void {
	if (g.rec.length > 1300) {
		return;
	}
	const f: Float32Array = new Float32Array(22 * 7),
		a: Anim[] = new Array<Anim>(22),
		E: Entity[] = g.ents;
	for (let i = 0; i < 22; i++) {
		const e: Entity = E[i]!,
			k: number = i * 7;
		f[k] = e.x;
		f[k + 1] = e.z;
		f[k + 2] = e.face;
		f[k + 3] = e.vx;
		f[k + 4] = e.vz;
		f[k + 5] = e.animT;
		f[k + 6] = e.down ? 1 : 0;
		a[i] = e.celebrate ? "celebrate" : e.anim;
	}
	const b: Ball = g.ball,
		L: Point | null | undefined = g.play.land;
	g.rec.push({
		f,
		a,
		c: b.carrier ? b.carrier.team * 11 + b.carrier.slot : -1,
		b: [b.x, b.y, b.z, b.vx, b.vy, b.vz],
		s: b.state,
		land: L && b.state === "air" ? [L.x, L.z] : null,
	});
}

export function stepLive(g: GameState, dt: number): void {
	const p: LivePlay = g.play as LivePlay;
	p.t += dt;
	p.update(dt);
	for (const e of g.ents) {
		if (!e.down && !e.custom) {
			runAI(g, e, dt);
		}
	}
	updateEngagements(g, dt);
	for (const e of g.ents) {
		if (e.stun > 0 && e.anim === "dive" && e.stun < 0.25) {
			e.anim = "auto";
		}
		moveEnt(g, e, dt);
	}
	separate(g, 1);
	stepBall(g, dt);
	tryTackles(g);
	if (p.clockOn && g.clock > 0) {
		const u: number = Math.min(g.clock, dt);
		g.clock -= u;
		g.elapsed += u;
		g.ts[p.off]!.top += u;
	}
	g.recAcc += dt;
	if (g.recAcc >= 1 / 60) {
		g.recAcc -= 1 / 60;
		record(g);
	}
	if (p.over) {
		g.phase = "post";
		g.t = 0;
		g.events.push({ type: "end", big: p.big || null, kind: p.kind });
	}
}
