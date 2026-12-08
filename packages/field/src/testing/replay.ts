import { createEntity } from "../snap/state.ts";
import type { halt } from "../movement/steer.ts";
import type { stepLive } from "../core/live.ts";
import type { RNG } from "../core/rng.ts";
import type { place } from "../core/units.ts";
import type { mkScrim } from "../plays/scrimmage.ts";
import type { ALL_DCALLS, ALL_PLAYS } from "../playcall/book.ts";
import type { FORMS } from "../data/playbook.ts";
import type {
	Entity,
	GameState,
	LivePlay,
	FieldPlayer,
	Position,
} from "../types.ts";

export type Engine = {
	RNG: typeof RNG;
	ALL_PLAYS: typeof ALL_PLAYS;
	ALL_DCALLS: typeof ALL_DCALLS;
	FORMS: typeof FORMS;
	mkScrim: typeof mkScrim;
	place: typeof place;
	halt: typeof halt;
	stepLive: typeof stepLive;
};

const STEP = 1 / 120;
// The snaps were recorded when the book held this many plays
const RECORDED_PLAYS = 66;
const MAX_STEPS = 3000;
const YARD_LINES = [1, 8, 25, 50, 75, 92, 99];
const player = (
	pos: Position,
	num: number,
	spd: number,
	q: number,
): FieldPlayer => ({
	id: num,
	num,
	name: `${pos} ${num}`,
	pos,
	spd,
	thr: 0.8 + q,
	hands: 0.8 + q,
	elu: 0.72 + q,
	blk: 0.76 - q,
	shed: 0.75 + q,
	tkl: 0.76 - q,
	cov: 0.76 - q,
	kick: 0.75,
});

const offense = (q: number, fb: boolean): FieldPlayer[] => {
	const mk = (pos: Position, num: number, spd: number) =>
		player(pos, num, spd, q);
	const line = (num: number) => mk("OL", num, 7.3);
	return [
		mk("QB", 1, 8.3),
		mk("RB", 22, 9.6),
		mk("WR", 11, 9.95),
		mk("WR", 81, 9.85),
		fb ? mk("FB", 44, 8.5) : mk("WR", 13, 9.75),
		mk("TE", 87, 8.95),
		line(71),
		line(62),
		line(55),
		line(63),
		line(72),
	];
};

const defense = (q: number, nickel: boolean): FieldPlayer[] => {
	const mk = (pos: Position, num: number, spd: number) =>
		player(pos, num, spd, q);
	return [
		mk("DE", 91, 8.5),
		mk("DT", 92, 7.7),
		mk("DT", 93, 7.7),
		mk("DE", 94, 8.5),
		mk("LB", 51, 8.95),
		mk("LB", 52, 8.9),
		nickel ? mk("CB", 24, 9.8) : mk("LB", 43, 8.95),
		mk("CB", 21, 9.95),
		mk("CB", 23, 9.9),
		mk("S", 31, 9.6),
		mk("S", 33, 9.45),
	];
};

const state = (engine: Engine, index: number): GameState => {
	const spot = YARD_LINES[index % YARD_LINES.length]! - 50;
	const q = ((index % 5) - 2) * 0.04;
	const play = engine.ALL_PLAYS[index % RECORDED_PLAYS]!;
	const fb = engine.FORMS[play.form].fb;
	return {
		rng: new engine.RNG(index + 1),
		units: [offense(q, fb), defense(-q, !fb)],
		ents: Array.from({ length: 22 }, (_, i) => createEntity(i)),
		ball: {
			x: 0,
			y: 0.15,
			z: 0,
			vx: 0,
			vy: 0,
			vz: 0,
			state: "dead",
			carrier: null,
			air: 0,
		},
		dir: [1, -1],
		poss: 0,
		spot,
		ballZ: ((index % 3) - 1) * 3,
		down: (index % 4) + 1,
		ltg: Math.min(spot + 10, 50),
		events: [],
		rec: [],
		recAcc: 0,
		playNo: 0,
	} as unknown as GameState;
};

const checksum = (g: GameState): number =>
	g.rec.reduce((hash, frame) => {
		let next = hash;
		for (const value of [...frame.f, ...frame.b]) {
			next = (Math.imul(next, 31) + Math.round(value * 1000)) | 0;
		}
		return next;
	}, 7);

const slot = (e: Entity | null | undefined) => (e ? e.team * 11 + e.slot : -1);

export const replay = (engine: Engine, index: number): string => {
	const g = state(engine, index);
	const play = engine.ALL_PLAYS[index % RECORDED_PLAYS]!;
	const call = engine.ALL_DCALLS[index % engine.ALL_DCALLS.length]!;
	const p = engine.mkScrim(g, play, call, index % 2 ? 1 : -1);
	p.finish = (result) => {
		if (!p.over) {
			p.over = true;
			p.res = result;
		}
	};
	g.play = p;
	engine.place(g, p);
	for (const e of g.ents) {
		e.x = e.pre!.x;
		e.z = e.pre!.z;
		e.vx = e.vz = 0;
		engine.halt(e);
	}
	(p as LivePlay).snap();
	for (let i = 0; i < MAX_STEPS && !p.over; i++) {
		engine.stepLive(g, STEP);
	}
	const r = p.res;
	return [
		play.id,
		call.id,
		r?.end ?? "none",
		r?.x?.toFixed(4) ?? "",
		r?.z?.toFixed(4) ?? "",
		slot(r?.carrier),
		slot(r?.tackler),
		g.rec.length,
		checksum(g),
	].join(" ");
};
