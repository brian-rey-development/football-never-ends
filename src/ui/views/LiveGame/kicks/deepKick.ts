import {
	cover,
	flightOf,
	kickedBall,
	returner,
	returnOf,
	screen,
	type Deep,
	type Flight,
} from "./openField.ts";
import type { BallKey, Key, Motion, Spot } from "./paths.ts";

type Side = { men: Spot[]; lanes: number[] };

const AFTER = 1.3;
const GUNNERS = [-22, 22];
const PUNT_LINE = [-5, -3.4, -1.8, 0, 1.8, 3.4, 5, 6.6];
const ACROSS = [-24, -19, -14, -9, -4, 4, 9, 14, 19, 24];
const FRONT = [-18, -9, 0, 9, 18];

// Everything after the foot meets the ball, which a punt and a kickoff share
const downfield = (
	kick: Deep,
	flight: Flight,
	first: Key[],
	{ men, lanes }: Side,
	receiving: Spot[],
) => {
	const back = returnOf(flight, kick);
	const tackler = Math.floor(men.length / 2);
	const covering = men.map((from, i) =>
		cover(from, lanes[i]!, flight, back, i === tackler),
	);
	const catching = returner(flight, back, kick.td);
	const screening = receiving.map((from) => screen(from, flight, back));
	return {
		players: [first, ...covering, catching, ...screening],
		ball: kickedBall(flight, back, kick),
		seconds: back.done + AFTER,
	};
};

const punter = (x: number, finish: Spot): Key[] => [
	{ t: 0, at: [x - 14, 0], anim: "ready" },
	{ t: 1, at: [x - 13.5, 0], anim: "auto" },
	{ t: 1.35, at: [x - 12.2, 0.2], anim: "kick" },
	{ t: 2.2, at: finish, anim: "auto" },
];

const longSnap = (x: number): BallKey[] => [
	{ t: 0, state: "dead", at: [x, 0.2, 0] },
	{ t: 0.45, state: "xfer", at: [x, 0.4, 0] },
	{ t: 1, state: "held", at: [x - 13.5, 1.1, 0], carrier: 0 },
	{ t: 1.5, state: "held", at: [x - 12, 1, 0.2], carrier: 0 },
];

export const punt = (x: number, kick: Deep): Motion => {
	const finish: Spot = [x - 11.5, 0.3];
	const flight = flightOf(x, kick, 1.6, finish);
	const zs = [...GUNNERS, ...PUNT_LINE];
	const kicking: Side = {
		men: zs.map((z) => [x - 0.6, z]),
		lanes: zs.map((z) => z * 0.8),
	};
	const receiving = zs.map((z): Spot => [x + 1, z]);
	const play = downfield(kick, flight, punter(x, finish), kicking, receiving);
	return { ...play, ball: [...longSnap(x), ...play.ball] };
};

const placeKicker = (x: number): Key[] => [
	{ t: 0, at: [x - 8, 0], anim: "ready" },
	{ t: 0.3, at: [x - 8, 0], anim: "auto" },
	{ t: 1.1, at: [x - 1.4, 0], anim: "kick" },
	{ t: 2, at: [x + 1, 0], anim: "auto" },
];

export const kickoff = (x: number, kick: Deep): Motion => {
	const flight = flightOf(x, kick, 1.3, [x, 0]);
	const kicking: Side = {
		men: ACROSS.map((z) => [x - 1, z]),
		lanes: ACROSS.map((z) => z * 0.7),
	};
	const receiving: Spot[] = [
		...FRONT.map((z): Spot => [x + 12, z]),
		...FRONT.map((z): Spot => [x + 26, z * 0.8]),
	];
	const play = downfield(kick, flight, placeKicker(x), kicking, receiving);
	const teed: BallKey = { t: 0, state: "dead", at: [x, 0.3, 0] };
	return { ...play, ball: [teed, ...play.ball] };
};
