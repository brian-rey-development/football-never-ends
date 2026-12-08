import type { halt } from "../movement/steer.ts";
import type { stepLive } from "../core/live.ts";
import type { RNG } from "../core/rng.ts";
import type { place } from "../core/units.ts";
import type { mkScrim } from "../plays/scrimmage.ts";
import type { ALL_DCALLS, ALL_PLAYS } from "../playcall/book.ts";
import type {
	Entity,
	GameState,
	LivePlay,
	PlayerInfo,
	Position,
	Team,
} from "../types.ts";

export type Engine = {
	RNG: typeof RNG;
	ALL_PLAYS: typeof ALL_PLAYS;
	ALL_DCALLS: typeof ALL_DCALLS;
	mkScrim: typeof mkScrim;
	place: typeof place;
	halt: typeof halt;
	stepLive: typeof stepLive;
};

const STEP = 1 / 120;
const MAX_STEPS = 3000;
const YARD_LINES = [1, 8, 25, 50, 75, 92, 99];
const STATS =
	"patt pcmp pyds ptd pint ratt ryds rtd rec recyds rectd tgt tkl sack int fgm fga xpm xpa punts puntyds";

const player = (pos: Position, num: number, spd: number, q: number) =>
	({
		pos,
		num,
		name: `${pos} ${num}`,
		short: `${pos}${num}`,
		last: `${pos}${num}`,
		spd,
		thr: 0.8 + q,
		hands: 0.8 + q,
		elu: 0.72 + q,
		blk: 0.76 - q,
		shed: 0.75 + q,
		tkl: 0.76 - q,
		cov: 0.76 - q,
		kick: 0.75,
		tone: 0,
		team: 0,
		s: Object.fromEntries(STATS.split(" ").map((key) => [key, 0])),
	}) as unknown as PlayerInfo;

const team = (q: number): Team => {
	const mk = (pos: Position, num: number, spd: number) =>
		player(pos, num, spd, q);
	const line = (num: number) => mk("OL", num, 7.3);
	const off = {
		QB: mk("QB", 1, 8.3),
		RB: mk("RB", 22, 9.6),
		FB: mk("FB", 44, 8.5),
		WR1: mk("WR", 11, 9.95),
		WR2: mk("WR", 81, 9.85),
		WR3: mk("WR", 13, 9.75),
		TE: mk("TE", 87, 8.95),
		LT: line(71),
		LG: line(62),
		C: line(55),
		RG: line(63),
		RT: line(72),
	};
	const def = {
		DE1: mk("DE", 91, 8.5),
		DT1: mk("DT", 92, 7.7),
		DT2: mk("DT", 93, 7.7),
		DE2: mk("DE", 94, 8.5),
		LB1: mk("LB", 51, 8.95),
		LB2: mk("LB", 52, 8.9),
		LB3: mk("LB", 43, 8.95),
		NB: mk("CB", 24, 9.8),
		CB1: mk("CB", 21, 9.95),
		CB2: mk("CB", 23, 9.9),
		FS: mk("S", 31, 9.6),
		SS: mk("S", 33, 9.45),
	};
	const base = { city: "Test", name: "Side", abbr: "TST", roster: [] };
	return { ...base, off, def, K: mk("K", 3, 7.4), P: mk("P", 4, 7.4) };
};

const entity = (index: number): Entity => {
	const t = index < 11 ? 0 : 1;
	return {
		team: t,
		slot: index % 11,
		info: null,
		x: (t ? 1 : -1) * 8,
		z: -20 + (index % 11) * 4,
		vx: 0,
		vz: 0,
		dvx: 0,
		dvz: 0,
		face: 0,
		maxSpd: 8,
		acc: 12,
		anim: "auto",
		animT: 0,
		down: false,
		stun: 0,
		engagedBy: null,
		engaging: null,
		noEngT: 0,
		tklCd: 0,
		hasBall: false,
		ai: null,
		pre: null,
		faceTo: null,
		backpedal: false,
		slowT: 0,
		dbl: false,
	} as unknown as Entity;
};

const state = (engine: Engine, index: number): GameState => {
	const spot = YARD_LINES[index % YARD_LINES.length]! - 50;
	const q = ((index % 5) - 2) * 0.04;
	return {
		rng: new engine.RNG(index + 1),
		teams: [team(q), team(-q)],
		ents: Array.from({ length: 22 }, (_, i) => entity(i)),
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
		clock: 900,
		elapsed: 0,
		ts: [{ top: 0 }, { top: 0 }],
		phase: "pre",
		t: 0,
		playNo: 0,
		next: { kind: "scrim" },
		qtr: 1,
		qlen: 900,
		score: [0, 0],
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
	const play = engine.ALL_PLAYS[index % engine.ALL_PLAYS.length]!;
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
	g.phase = "live";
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
