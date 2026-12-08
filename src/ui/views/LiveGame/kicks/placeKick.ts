import type { BallKey, Key, Motion, Spot } from "./paths.ts";

const SNAP = 0.5;
const HELD = 0.95;
const CONTACT = 1.6;
const HOLD_DEPTH = 7.5;
const PAST_POSTS = 64;
const WIDE = 5.5;
const LINE = [-6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6];

const stood = (at: Spot, anim: Key["anim"]): Key[] => [{ t: 0, at, anim }];

const holder = (x: number, made: boolean, over: number): Key[] => [
	{ t: 0, at: [x - HOLD_DEPTH, 0.5], anim: "hold" },
	{ t: over, at: [x - HOLD_DEPTH, 0.5], anim: made ? "celebrate" : "auto" },
];

const kicker = (x: number, made: boolean, over: number): Key[] => [
	{ t: 0, at: [x - 10, -2.4], anim: "stance2" },
	{ t: 0.9, at: [x - 10, -2.4], anim: "auto" },
	{ t: CONTACT - 0.25, at: [x - 8.2, -0.5], anim: "kick" },
	{ t: CONTACT + 0.4, at: [x - 7.4, -0.1] },
	{ t: over, at: [x - 7.4, -0.1], anim: made ? "celebrate" : "auto" },
];

const blocker = (x: number, z: number): Key[] => stood([x - 0.6, z], "stance3");

const rusher = (x: number, z: number): Key[] => [
	{ t: 0, at: [x + 0.7, z], anim: "stance3" },
	{ t: SNAP, at: [x + 0.7, z], anim: "block" },
	{ t: CONTACT + 0.3, at: [x - 1, z * 0.8], anim: "auto" },
];

const waiting = (x: number, z: number): Key[] => stood([x + 5, z], "ready");

const placedBall = (x: number, made: boolean, over: number): BallKey[] => {
	const spot = [x - HOLD_DEPTH, 0.25, 0] as const;
	return [
		{ t: 0, state: "dead", at: [x, 0.2, 0] },
		{ t: SNAP, state: "xfer", at: [x, 0.4, 0] },
		{ t: HELD, state: "dead", at: spot },
		{ t: CONTACT, state: "air", at: spot, peak: 9 },
		{ t: over, state: "dead", at: [PAST_POSTS, 3, made ? 0.8 : WIDE] },
	];
};

// A snap, a hold and a swing, then the ball goes where the result says it did
export const placeKick = (x: number, made: boolean): Motion => {
	const over = CONTACT + (PAST_POSTS - x) / 24 + 0.6;
	return {
		players: [
			holder(x, made, over),
			kicker(x, made, over),
			...LINE.map((z) => blocker(x, z)),
			...LINE.slice(1, -1).map((z) => rusher(x, z)),
			...[-12, -4, 4, 12].map((z) => waiting(x, z)),
		],
		ball: placedBall(x, made, over),
		seconds: over + 1.2,
	};
};
