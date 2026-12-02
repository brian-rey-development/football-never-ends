import { roundTo } from "@fne/kernel";
import { expectedCompletionProbability as expectedCompletion } from "../../model/advancedModel/index.ts";
import { gameSpread } from "../../model/gameSpread.ts";
import type { GameInfo } from "../../model/playValue.ts";
import type { TeamNum } from "../../playByPlay.ts";
import type { PlayerGameSim } from "../types.ts";
import type { GameSimHost } from "./host.ts";
import type { SnapInput, ValuedPlay, PassCredit } from "./valuation.ts";

export type AdvancedCreditHost = Pick<
	GameSimHost,
	| "awaitingAfterTouchdown"
	| "awaitingKickoff"
	| "clockState"
	| "field"
	| "neutralSite"
	| "settings"
	| "team"
	| "valuer"
>;

const ADVANCED_FLOAT_STATS = [
	"drbEpa",
	"pssCmpExp",
	"tgtEpa",
	"covEpa",
	"rusEpa",
	"fgExp",
	"pssShEpa",
	"pssMdEpa",
	"pssDpEpa",
	"drbQ4Epa",
] as const;

const EXPLOSIVE_PASS_YARDS = 20;

const MID_AIR_YARDS = 10;

const DEEP_AIR_YARDS = 20;

const LAST_QUARTER = 4;

const FOURTH_DOWN = 4;

const DOWN_KEYS: Record<number, { ply: string; succ: string }> = {
	1: { ply: "dn1Ply", succ: "dn1Succ" },
	2: { ply: "dn2Ply", succ: "dn2Succ" },
	3: { ply: "dn3Ply", succ: "dn3Succ" },
	4: { ply: "dn4Ply", succ: "dn4Succ" },
};

const depthKeys = (airYds: number) => {
	if (airYds < MID_AIR_YARDS) {
		return { trk: "pssShTrk", cmp: "pssShCmp", epa: "pssShEpa" };
	}
	return airYds < DEEP_AIR_YARDS
		? { trk: "pssMdTrk", cmp: "pssMdCmp", epa: "pssMdEpa" }
		: { trk: "pssDpTrk", cmp: "pssDpCmp", epa: "pssDpEpa" };
};

const EXPLOSIVE_RUN_YARDS = 10;

const STAT_DECIMAL_PLACES = 2;

export const gameInfo = (sim: AdvancedCreditHost): GameInfo => {
	const [ovr0, ovr1] = [sim.team[0].ovr, sim.team[1].ovr];
	const quarterLength = sim.settings.quarterLength;
	const spread =
		ovr0 === undefined || ovr1 === undefined
			? 0
			: gameSpread({
					homeCourtAdvantage: sim.settings.homeCourtAdvantage,
					neutral: sim.neutralSite || sim.team[0].id === -1,
					numPeriods: sim.settings.numPeriods,
					ovrs: [ovr0, ovr1],
					quarterLength,
				});
	return { numPeriods: sim.settings.numPeriods, quarterLength, spread };
};

// The same snap the play-by-play logger records, so the engine and the match center value identical segments
export const valueSnap = (sim: AdvancedCreditHost): SnapInput => {
	return {
		snap: {
			t: sim.field.o,
			down: sim.field.down,
			toGo: sim.field.toGo,
			scrimmage: sim.field.scrimmage,
			quarter: sim.team[0].stat.ptsQtrs.length,
			clock: sim.clockState.clock,
			awaitingKickoff: sim.awaitingKickoff,
			awaitingAfterTouchdown: sim.awaitingAfterTouchdown,
		},
		scoreBefore: [sim.team[0].stat.pts, sim.team[1].stat.pts],
		timeouts: [...sim.clockState.timeouts],
	};
};

export const recordValuedPlay = (
	sim: AdvancedCreditHost,
	play: ValuedPlay | undefined,
) => {
	if (!play) {
		return;
	}
	creditDown(sim, play);
	if (play.credit.kind === "run") {
		creditRusher(sim, play, play.credit);
		return;
	}
	creditPasser(sim, play, play.credit.qb);
	const pass = play.credit.pass;
	if (pass) {
		creditAttempt(sim, play, play.credit.qb, pass);
		creditDepth(sim, play, play.credit.qb, pass);
		creditTarget(sim, play, pass);
		creditCoverage(sim, play, pass);
	}
};

// Advanced stats skip recordStat: they are never logged, never longest-play stats and never reverted, so a plain sum on player and team is all they need
const addAdvanced = (
	sim: AdvancedCreditHost,
	t: TeamNum,
	p: PlayerGameSim,
	key: string,
	amt = 1,
) => {
	p.stat[key]! += amt;
	sim.team[t].stat[key]! += amt;
};

// Team only: every valued play on its down, and a valued fourth-down play is a fourth down the offense went for
const creditDown = (
	sim: AdvancedCreditHost,
	{ t, snap, success }: ValuedPlay,
) => {
	const stat = sim.team[t].stat;
	const keys = DOWN_KEYS[snap.down];
	if (keys) {
		stat[keys.ply]! += 1;
		stat[keys.succ]! += success ? 1 : 0;
	}
	if (snap.down === FOURTH_DOWN) {
		stat.fd4 += 1;
		stat.fd4Go += 1;
	}
};

const creditPasser = (
	sim: AdvancedCreditHost,
	{ t, epa, success, snap }: ValuedPlay,
	qb: PlayerGameSim,
) => {
	addAdvanced(sim, t, qb, "drb");
	addAdvanced(sim, t, qb, "drbEpa", epa);
	if (success) {
		addAdvanced(sim, t, qb, "drbSucc");
	}
	if (snap.quarter >= LAST_QUARTER) {
		addAdvanced(sim, t, qb, "drbQ4");
		addAdvanced(sim, t, qb, "drbQ4Epa", epa);
	}
};

const creditDepth = (
	sim: AdvancedCreditHost,
	{ t, epa }: ValuedPlay,
	qb: PlayerGameSim,
	pass: PassCredit,
) => {
	const keys = depthKeys(pass.airYds);
	addAdvanced(sim, t, qb, keys.trk);
	addAdvanced(sim, t, qb, keys.epa, epa);
	if (pass.complete) {
		addAdvanced(sim, t, qb, keys.cmp);
	}
};

const creditAttempt = (
	sim: AdvancedCreditHost,
	{ t, snap }: ValuedPlay,
	qb: PlayerGameSim,
	pass: PassCredit,
) => {
	addAdvanced(sim, t, qb, "pssTrk");
	if (pass.complete) {
		addAdvanced(sim, t, qb, "pssCmpTrk");
	}
	addAdvanced(sim, t, qb, "pssAir", pass.airYds);
	addAdvanced(
		sim,
		t,
		qb,
		"pssCmpExp",
		expectedCompletion({
			airYards: pass.airYds,
			down: snap.down,
			toGo: snap.toGo,
			yardsToGoal: 100 - snap.scrimmage,
		}),
	);
	if (pass.complete && pass.yds >= EXPLOSIVE_PASS_YARDS) {
		addAdvanced(sim, t, qb, "pssExpl");
	}
};

const creditTarget = (
	sim: AdvancedCreditHost,
	{ t, epa, success }: ValuedPlay,
	pass: PassCredit,
) => {
	addAdvanced(sim, t, pass.target, "tgtTrk");
	addAdvanced(sim, t, pass.target, "tgtEpa", epa);
	addAdvanced(sim, t, pass.target, "tgtAir", pass.airYds);
	if (success) {
		addAdvanced(sim, t, pass.target, "tgtSucc");
	}
	if (pass.complete) {
		addAdvanced(sim, t, pass.target, "recTrk");
		addAdvanced(sim, t, pass.target, "recYac", pass.yds - pass.airYds);
	}
};

const creditCoverage = (
	sim: AdvancedCreditHost,
	{ t, epa }: ValuedPlay,
	pass: PassCredit,
) => {
	const d = t === 0 ? 1 : 0;
	addAdvanced(sim, d, pass.defender, "covTgt");
	addAdvanced(sim, d, pass.defender, "covEpa", epa);
	if (pass.complete) {
		addAdvanced(sim, d, pass.defender, "covCmp");
		addAdvanced(sim, d, pass.defender, "covYds", pass.yds);
	}
};

const creditRusher = (
	sim: AdvancedCreditHost,
	{ t, epa, success }: ValuedPlay,
	{ rusher, yds }: { rusher: PlayerGameSim; yds: number },
) => {
	addAdvanced(sim, t, rusher, "rusPly");
	addAdvanced(sim, t, rusher, "rusEpa", epa);
	if (success) {
		addAdvanced(sim, t, rusher, "rusSucc");
	}
	if (yds >= EXPLOSIVE_RUN_YARDS) {
		addAdvanced(sim, t, rusher, "rusExpl");
	}
};

// Sums of model values are kept to two decimals, so box scores and seasons store short numbers
export const finishAdvancedStats = (sim: AdvancedCreditHost) => {
	for (const [t, team] of sim.team.entries()) {
		team.stat.advGp = 1;
		team.stat.fd4 += sim.valuer.fourthDownKicks[t]!;
		for (const stat of [team.stat, ...team.player.map((p) => p.stat)]) {
			for (const key of ADVANCED_FLOAT_STATS) {
				stat[key] = roundTo(stat[key], STAT_DECIMAL_PLACES);
			}
		}
	}
};
