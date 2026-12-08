import { fieldGoalProbability } from "../../model/advancedModel/index.ts";
import type { State } from "./PlayState.ts";
import {
	getPts,
	type PlayEvent,
	type PlayEventOf,
	type PlayType,
	type StatChange,
} from "./playEvents.ts";
import { type PlayerGameSim } from "../types.ts";
import { type TeamNum } from "../../playByPlay.ts";

type StatHandler<T extends PlayType> = (
	event: PlayEventOf<T>,
	state: State,
) => StatChange[];

type StatHandlers = { [T in PlayType]?: StatHandler<T> };

const PUNT_INSIDE_20_FROM = 80;
const KICKOFF_SPOT_YDS = 65;

// Distance buckets of the field goal attempt columns, each starting at its lower bound
const FIELD_GOAL_BUCKETS = [
	[20, "0"],
	[30, "20"],
	[40, "30"],
	[50, "40"],
] as const;

const returnStats = (
	t: TeamNum,
	p: PlayerGameSim,
	kind: "kr" | "pr" | "rus",
	yds: number,
): StatChange[] => [
	[t, p, kind],
	[t, p, `${kind}Yds`, yds],
	[t, p, `${kind}Lng`, yds],
];

const blockingStats = (
	t: TeamNum,
	wins: Map<PlayerGameSim, { won: boolean }>,
	kind: "rb" | "pb",
): StatChange[] =>
	[...wins].flatMap(([p, { won }]): StatChange[] =>
		won
			? [
					[t, p, `${kind}a`],
					[t, p, `${kind}w`],
				]
			: [[t, p, `${kind}a`]],
	);

const kickColumns = (event: PlayEventOf<"fg" | "xp">) => {
	if (event.type === "xp") {
		return { att: "xpa", made: "xp" };
	}
	const bucket =
		FIELD_GOAL_BUCKETS.find(([below]) => event.distance < below)?.[1] ?? "50";
	return { att: `fga${bucket}`, made: `fg${bucket}` };
};

const kickStats = (
	event: PlayEventOf<"fg" | "xp">,
	state: State,
): StatChange[] => {
	const { att, made } = kickColumns(event);
	const changes: StatChange[] = [[state.o, event.p, att]];
	if (event.type === "fg") {
		changes.push(
			[state.o, event.p, "fgaTrk"],
			[state.o, event.p, "fgExp", fieldGoalProbability(event.distance)],
		);
		if (event.made) {
			changes.push([state.o, event.p, "fgTrk"]);
		}
	}
	if (event.made) {
		changes.push([state.o, event.p, made]);
		if (event.type !== "xp") {
			changes.push([state.o, event.p, "fgLng", event.distance]);
		}
	}
	return changes;
};

const interceptionStats: StatHandler<"int"> = (event, state) => {
	const changes: StatChange[] = [
		[state.d, event.qb, "pssInt"],
		[state.o, event.defender, "defPssDef"],
		[state.o, event.defender, "defInt"],
	];
	const touchback = state.scrimmage + event.ydsReturn <= 0;
	if (!touchback) {
		changes.push(
			[state.o, event.defender, "defIntYds", event.ydsReturn],
			[state.o, event.defender, "defIntLng", event.ydsReturn],
		);
	}
	return changes;
};

const fumbleRecoveryStats: StatHandler<"fmbRec"> = (event, state) => [
	[state.o, event.pRecovered, "defFmbRec"],
	...(event.lost
		? [[state.d, event.pFumbled, "fmbLost"] satisfies StatChange]
		: []),
	[state.o, event.pRecovered, "defFmbYds", event.yds],
	[state.o, event.pRecovered, "defFmbLng", event.yds],
];

const sackStats: StatHandler<"sk"> = (event, state) => [
	[state.o, event.qb, "pssSk"],
	[state.o, event.qb, "pssSkYds", Math.abs(event.yds)],
	[state.d, event.p, "defSk"],
	[state.d, event.p, "defTckSolo"],
	[state.d, event.p, "defTckLoss"],
	...(event.ol ? [[state.o, event.ol, "skAlw"] satisfies StatChange] : []),
];

const tackleStats: StatHandler<"tck"> = (event, state) => {
	const credit = event.tacklers.size === 1 ? "defTckSolo" : "defTckAst";
	return [...event.tacklers].flatMap((tackler): StatChange[] =>
		event.loss
			? [
					[state.d, tackler, credit],
					[state.d, tackler, "defTckLoss"],
				]
			: [[state.d, tackler, credit]],
	);
};

// A pass interference foul is enforced at the spot, so its yards are the spot's
const penaltyStats: StatHandler<"penalty"> = (event) => {
	const actualPenYds =
		event.name === "Pass interference" && event.penYds === 0
			? event.spotYds
			: event.penYds;
	return [
		[event.t, event.p, "pen"],
		[event.t, event.p, "penYds", actualPenYds],
	];
};

const puntStats: StatHandler<"p"> = (event, state) => {
	const kickTo = state.scrimmage + event.yds;
	return [
		[state.o, event.p, "pnt"],
		[state.o, event.p, "pntYds", event.yds],
		[state.o, event.p, "pntLng", event.yds],
		...(kickTo > PUNT_INSIDE_20_FROM && kickTo < 100
			? [[state.o, event.p, "pntIn20"] satisfies StatChange]
			: []),
	];
};

const KICK_HANDLERS: StatHandlers = {
	k: (event, state) => [
		[state.o, event.p, "ko"],
		[state.o, event.p, "koYds", KICKOFF_SPOT_YDS - event.kickTo],
	],
	kr: (event, state) => returnStats(state.o, event.p, "kr", event.yds),
	onsideKick: (event, state) => [[state.o, event.p, "ok"]],
	onsideKickRecovery: (event, state) =>
		event.success
			? [[state.o, event.kicker, "okRec"]]
			: returnStats(state.o, event.p, "kr", event.yds),
	krTD: (event, state) => [[state.o, event.p, "krTD"]],
	p: puntStats,
	touchbackPunt: (event, state) => [[state.d, event.p, "pntTB"]],
	touchbackKick: (event, state) => [[state.d, event.p, "koTB"]],
	pr: (event, state) => returnStats(state.o, event.p, "pr", event.yds),
	prTD: (event, state) => [[state.o, event.p, "prTD"]],
	fg: kickStats,
	xp: kickStats,
};

const SCRIMMAGE_HANDLERS: StatHandlers = {
	rus: (event, state) => [
		...returnStats(state.o, event.p, "rus", event.yds),
		...(event.rbw ? blockingStats(state.o, event.rbw, "rb") : []),
	],
	rusTD: (event, state) => [[state.o, event.p, "rusTD"]],
	kneel: (event, state) => returnStats(state.o, event.p, "rus", event.yds),
	sk: sackStats,
	pss: (event, state) => [
		[state.o, event.qb, "pss"],
		...(event.target
			? [[state.o, event.target, "tgt"] satisfies StatChange]
			: []),
	],
	pssCmp: (event, state) => [
		[state.o, event.qb, "pssCmp"],
		[state.o, event.qb, "pssYds", event.yds],
		[state.o, event.qb, "pssLng", event.yds],
		[state.o, event.target, "rec"],
		[state.o, event.target, "recYds", event.yds],
		[state.o, event.target, "recLng", event.yds],
	],
	pssInc: (event, state) =>
		event.defender ? [[state.d, event.defender, "defPssDef"]] : [],
	pssTD: (event, state) => [
		[state.o, event.qb, "pssTD"],
		[state.o, event.target, "recTD"],
	],
	dropback: (event, state) => blockingStats(state.o, event.pbw, "pb"),
};

const DEFENSE_HANDLERS: StatHandlers = {
	int: interceptionStats,
	intTD: (event, state) => [[state.o, event.p, "defIntTD"]],
	fmb: (event, state) => [
		[state.o, event.pFumbled, "fmb"],
		[state.d, event.pForced, "defFmbFrc"],
	],
	fmbRec: fumbleRecoveryStats,
	fmbTD: (event, state) => [[state.o, event.p, "defFmbTD"]],
	defSft: (event, state) => [[state.d, event.p, "defSft"]],
	tck: tackleStats,
	penalty: penaltyStats,
	newDrive: (event, state) => [
		[state.o, undefined, "drives"],
		[state.o, undefined, "totStartYds", state.scrimmage],
	],
};

const HANDLERS: StatHandlers = {
	...KICK_HANDLERS,
	...SCRIMMAGE_HANDLERS,
	...DEFENSE_HANDLERS,
};

// During a two-point try only the team's attempt and conversion count, and the extra point is the one kick after a touchdown that does
const eventStats = (event: PlayEvent, state: State): StatChange[] => {
	if (event.type === "twoPointConversionDone") {
		return event.made
			? [
					[event.t, undefined, "tpa"],
					[event.t, undefined, "tp"],
				]
			: [[event.t, undefined, "tpa"]];
	}
	if (state.awaitingAfterTouchdown && event.type !== "xp") {
		return [];
	}
	const handler = HANDLERS[event.type] as StatHandler<PlayType> | undefined;
	return handler?.(event, state) ?? [];
};

// state is the state just before the event. Possession only changes in its own events, so state.o has the ball even for an interception or a return
export const getStatChanges = (
	event: PlayEvent,
	state: State,
): StatChange[] => {
	const changes = eventStats(event, state);
	const pts = getPts(event, state.twoPointConversionTeam !== undefined);
	if (pts !== undefined) {
		const scoringTeam = event.type === "defSft" ? state.d : state.o;
		changes.push([scoringTeam, undefined, "pts", pts]);
	}
	return changes;
};
