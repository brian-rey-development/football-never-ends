import type { PassLocation, RunLane } from "@fne/football";
import type { SnapOutcome } from "@fne/field";
import type { PlayerGameSim, SnapInput, SnapResult } from "@fne/football/sim";
import { clamp } from "@fne/kernel";

const MIDDLE_YARDS = 3.5;
const GAP_YARDS = 1.5;
const TACKLE_YARDS = 7;
const FIELD_YARDS = 100;
const FRAME_VALUES = 7;
const PLAYERS_PER_SIDE = 11;
const RUSH_SPOTS = 4;
const ASSIST_YARDS = 1.2;

export const sideOf = (lateral: number): PassLocation => {
	if (Math.abs(lateral) <= MIDDLE_YARDS) {
		return "middle";
	}
	return lateral < 0 ? "left" : "right";
};

export const laneOf = (lateral: number): RunLane => {
	const wide = Math.abs(lateral);
	if (wide < GAP_YARDS) {
		return "middle";
	}
	const side = lateral < 0 ? "left" : "right";
	if (wide < MIDDLE_YARDS) {
		return `${side}Guard`;
	}
	return wide < TACKLE_YARDS ? `${side}Tackle` : `${side}End`;
};

export type Snap = {
	input: SnapInput;
	outcome: SnapOutcome;
	offense: readonly PlayerGameSim[];
	defense: readonly PlayerGameSim[];
};

const playerOf = ({ offense, defense }: Snap, id: number) =>
	[...offense, ...defense].find((p) => p.id === id)!;

const passer = (snap: Snap) => snap.offense[0]!;

// Only the time limit can end a sack with nobody credited, so the rusher closest to the passer gets it
const nearestRusher = ({ outcome, defense }: Snap) => {
	const { f } = outcome.frames.at(-1)!;
	const away = (slot: number) => {
		const at = (PLAYERS_PER_SIDE + slot) * FRAME_VALUES;
		return Math.hypot(f[at]! - f[0]!, f[at + 1]! - f[1]!);
	};
	const slots = Array.from({ length: RUSH_SPOTS }, (_, slot) => slot);
	return defense[slots.reduce((a, b) => (away(b) < away(a) ? b : a))]!;
};

// Slots 0 to 10 are the offense and 11 to 21 the defense, in the order the frames keep them
const spotOf = ({ outcome }: Snap, slot: number) => {
	const { f } = outcome.frames.at(-1)!;
	const at = slot * FRAME_VALUES;
	return [f[at]!, f[at + 1]!] as const;
};

// The field names one tackler, so a teammate who ends the play on top of him shares the tackle
const withAssist = (snap: Snap, tackler: PlayerGameSim) => {
	const players = [...snap.offense, ...snap.defense];
	const defending = snap.defense.includes(tackler);
	const [x, z] = spotOf(snap, players.indexOf(tackler));
	const near = players
		.map((p, slot) => {
			const [px, pz] = spotOf(snap, slot);
			return { p, away: Math.hypot(px - x, pz - z) };
		})
		.filter(
			({ p, away }) =>
				p !== tackler &&
				snap.defense.includes(p) === defending &&
				away <= ASSIST_YARDS,
		)
		.sort((a, b) => a.away - b.away);
	return near[0] ? [tackler, near[0].p] : [tackler];
};

const ending = (snap: Snap) => ({
	tacklers: snap.outcome.tacklers
		.slice(0, 1)
		.flatMap((id) => withAssist(snap, playerOf(snap, id))),
	outOfBounds: snap.outcome.end === "outOfBounds",
});

const aim = (snap: Snap) => {
	const { target, defender, airYards, lateral } = snap.outcome;
	return {
		qb: passer(snap),
		target: playerOf(snap, target!),
		defender: playerOf(snap, defender!),
		airYds: airYards!,
		loc: sideOf(lateral),
	};
};

// The field rounds each number on its own, so the return is pinned to where the play says it ended
const returnYards = ({ input, outcome }: Snap) => {
	const toOwnGoal = input.field.scrimmage + outcome.yards;
	const run = outcome.returnYards!;
	if (outcome.end === "touchdown") {
		return toOwnGoal;
	}
	if (outcome.end === "touchback") {
		return Math.min(run, toOwnGoal - FIELD_YARDS);
	}
	return clamp(run, toOwnGoal - FIELD_YARDS + 1, toOwnGoal - 1);
};

const carried = (snap: Snap) => ({
	kind: "run" as const,
	carrier: playerOf(snap, snap.outcome.carrier!),
	yds: snap.outcome.yards,
	lane: laneOf(snap.outcome.lateral),
	scramble: snap.outcome.kind === "scramble",
	...ending(snap),
});

const sacked = (snap: Snap) => {
	const { outcome, offense } = snap;
	const [tackler] = outcome.tacklers;
	const beaten = outcome.blocks.find(
		(b) => !b.won && offense.some((p) => p.id === b.id && p.pos === "OL"),
	);
	return {
		kind: "sack" as const,
		qb: passer(snap),
		sacker:
			tackler === undefined ? nearestRusher(snap) : playerOf(snap, tackler),
		beaten: beaten && playerOf(snap, beaten.id),
		yds: outcome.yards,
	};
};

const completed = (snap: Snap) => ({
	kind: "complete" as const,
	...aim(snap),
	...ending(snap),
	yds: snap.outcome.yards,
});

const picked = (snap: Snap) => ({
	kind: "interception" as const,
	...aim(snap),
	...ending(snap),
	airYds: snap.outcome.yards,
	returnYds: returnYards(snap),
});

const missed = (snap: Snap) => ({
	kind: "incomplete" as const,
	...aim(snap),
	defended: snap.outcome.defended,
});

const thrownAway = (snap: Snap) => ({
	kind: "throwaway" as const,
	qb: passer(snap),
	loc: sideOf(snap.outcome.lateral),
});

const RESULTS = {
	run: carried,
	scramble: carried,
	sack: sacked,
	complete: completed,
	interception: picked,
	incomplete: missed,
	throwaway: thrownAway,
};

export const toResult = (snap: Snap): SnapResult => ({
	...RESULTS[snap.outcome.kind](snap),
	blocks: new Map(
		snap.outcome.blocks.map((b) => [playerOf(snap, b.id), { won: b.won }]),
	),
});
