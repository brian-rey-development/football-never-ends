import type { Ball, Entity, GameState, TeamIndex } from "../types.ts";
import { RNG } from "../core/rng.ts";
import type { SnapSetup } from "./types.ts";

const PLAYERS_PER_SIDE = 11;
const FIELD_HALF = 50;

const IDLE: Omit<Entity, "team" | "slot" | "x" | "z"> = {
	info: null,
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
};

export const createEntity = (index: number): Entity => {
	const team: TeamIndex = index < PLAYERS_PER_SIDE ? 0 : 1;
	const slot = index % PLAYERS_PER_SIDE;
	return { ...IDLE, team, slot, x: (team ? 1 : -1) * 8, z: -20 + slot * 4 };
};

const DEAD_BALL: Ball = {
	x: 0,
	y: 0.15,
	z: 0,
	vx: 0,
	vy: 0,
	vz: 0,
	state: "dead",
	carrier: null,
	air: 0,
};

// The offense is always team 0 attacking toward positive x. The play does not exist until mkScrim builds it
export const createState = (setup: SnapSetup): Omit<GameState, "play"> => {
	const spot = setup.yardLine - FIELD_HALF;
	return {
		rng: new RNG(setup.seed),
		units: [setup.offense, setup.defense],
		ents: Array.from({ length: 2 * PLAYERS_PER_SIDE }, (_, i) =>
			createEntity(i),
		),
		ball: { ...DEAD_BALL },
		dir: [1, -1],
		poss: 0,
		spot,
		ballZ: 0,
		down: setup.down,
		ltg: Math.min(spot + setup.toGo, FIELD_HALF),
		events: [],
		rec: [],
		recAcc: 0,
		playNo: 0,
	};
};
