import type { Kick } from "./kick.ts";
import { RUN, toward, type BallKey, type Key, type Spot } from "./paths.ts";

export type Deep = Extract<Kick, { type: "punt" | "kickoff" }>;

// When the kick leaves the foot, where it comes down and when
export type Flight = {
	contact: number;
	from: Spot;
	land: Spot;
	down: number;
};

const END_LINE = 58;
const GOAL_LINE = 50;
const RETURN_SPEED = 8;

export const flightOf = (
	x: number,
	kick: Deep,
	contact: number,
	from: Spot,
): Flight => {
	const far = Math.min(END_LINE, x + kick.yds);
	const hang = Math.min(4.6, Math.max(2.4, kick.yds / 13));
	return { contact, from, land: [far, 3], down: contact + hang };
};

// Where the return ends, back toward the kicking team's goal
const stopOf = ({ land }: Flight, { returnYds, td }: Deep): Spot => [
	td ? -GOAL_LINE - 1 : Math.max(-GOAL_LINE + 1, land[0] - returnYds),
	land[1] - Math.min(8, returnYds / 4),
];

export const returnOf = (flight: Flight, kick: Deep) => {
	const brought = kick.returner !== undefined && !kick.touchback;
	const stop = brought ? stopOf(flight, kick) : flight.land;
	const far = Math.hypot(stop[0] - flight.land[0], stop[1] - flight.land[1]);
	const done = flight.down + Math.max(0.4, far / RETURN_SPEED);
	return { brought, stop, done };
};

export type Return = ReturnType<typeof returnOf>;

export const returner = (
	flight: Flight,
	{ brought, stop, done }: Return,
	td: boolean,
): Key[] => [
	{ t: 0, at: flight.land, anim: "ready" },
	{ t: flight.down - 0.5, at: flight.land, anim: "catch" },
	{ t: flight.down + 0.2, at: flight.land, anim: "auto" },
	{
		t: done,
		at: stop,
		anim: brought && !td ? "down" : td ? "celebrate" : "auto",
		down: brought && !td,
	},
];

// Where a man covering the kick is headed once someone has the ball
const pursuit = ({ stop }: Return, lane: number, tackles: boolean): Spot =>
	tackles
		? [stop[0] - 0.8, stop[1] + 0.3]
		: [stop[0] - 3 - Math.abs(lane) / 6, stop[1] + lane / 3];

// Runs down under the kick, then after the man with the ball. `lane` fans them out
export const cover = (
	from: Spot,
	lane: number,
	flight: Flight,
	back: Return,
	tackles: boolean,
): Key[] => {
	const release = flight.contact + 0.2;
	const under: Spot = [flight.land[0] - 3 - Math.abs(lane) / 4, lane];
	const there = toward(from, under, flight.down - release, RUN);
	const gap = pursuit(back, lane, tackles);
	const end = toward(there, gap, back.done - flight.down, RUN);
	const anim = tackles && back.brought ? "dive" : "auto";
	return [
		{ t: 0, at: from, anim: "stance2" },
		{ t: release, at: from, anim: "auto" },
		{ t: flight.down, at: there },
		{ t: back.done, at: end, anim },
	];
};

// Gets in the way, drifting from where he lined up toward the front of the return
export const screen = (from: Spot, flight: Flight, { done }: Return): Key[] => {
	const release = flight.contact + 0.3;
	const front: Spot = [flight.land[0] - 9, from[1] * 0.6];
	const there = toward(from, front, flight.down - release, RUN - 1.5);
	return [
		{ t: 0, at: from, anim: "ready" },
		{ t: release, at: from, anim: "auto" },
		{ t: flight.down, at: there, anim: "block" },
		{ t: done, at: there },
	];
};

// Nobody takes it: one bounce, then it rolls out of the back of the end zone
const deadBall = ({ land, down }: Flight, done: number): BallKey[] => [
	{ t: down, state: "loose", at: [land[0], 0.4, land[1]], peak: 1 },
	{ t: done + 1, state: "dead", at: [END_LINE + 1, 0.15, land[1]] },
];

const carried = (
	{ land, down }: Flight,
	{ stop, done }: Return,
	td: boolean,
): BallKey[] => {
	const held = { state: "held", carrier: 11 } as const;
	return [
		{ t: down, ...held, at: [land[0], 1.3, land[1]] },
		{ t: done, ...held, at: [stop[0], td ? 1.3 : 0.4, stop[1]] },
	];
};

export const kickedBall = (
	flight: Flight,
	back: Return,
	{ td, touchback }: Deep,
): BallKey[] => {
	const air: BallKey = {
		t: flight.contact,
		state: "air",
		at: [flight.from[0], 0.8, flight.from[1]],
		peak: 15,
	};
	const dead = !back.brought && (touchback || flight.land[0] >= GOAL_LINE);
	return [
		air,
		...(dead ? deadBall(flight, back.done) : carried(flight, back, td)),
	];
};
