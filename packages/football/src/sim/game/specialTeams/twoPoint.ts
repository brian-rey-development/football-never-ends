import type { TeamNum } from "../../../playByPlay.ts";
import {
	TWO_POINT_PASS_SHARE,
	TWO_POINT_SUCCESS_RATE,
} from "../../../generated/clockFit.ts";
import type { GameSimHost, RulesHost } from "../host.ts";
import { SCRIMMAGE_EXTRA_POINT } from "../constants.ts";
import { LATE_TRY_CHART, type TryChoice } from "./twoPointChart.ts";

export type TwoPointHost = Pick<
	GameSimHost,
	| "clockState"
	| "currentPlay"
	| "doPass"
	| "doRun"
	| "field"
	| "playByPlay"
	| "rng"
	| "settings"
	| "twoPointConversionTeam"
>;

export type TryHost = Pick<GameSimHost, "settings" | "rng" | "settings"> &
	RulesHost<"probMadeFieldGoal">;

// Down two, a team usually goes for two right away to tie
const DOWN_TWO_GO_FOR_TWO = 0.7;
const DEFAULT_KICK_SHARE = 0.95;

// The try after a touchdown, with ptsDown counted after the touchdown
const decidedTry = (sim: TryHost, ptsDown: number): TryChoice | undefined => {
	if (!sim.settings.twoPointConversions) {
		return "extraPoint";
	}
	// If an extra point is less likely to succeed than a 2 point conversion (bad or injured kicker, or league settings), the 2 point conversion is better in every situation. Would be better to be more aware of game situation, because a 2 point conversion is worth twice as much as an XP so usually the cutoff should be much lower, but sometimes (tie game late) you really just want whatever is most likely to get any points.
	if (
		sim.rules.probMadeFieldGoal(undefined, SCRIMMAGE_EXTRA_POINT) <
		TWO_POINT_SUCCESS_RATE
	) {
		return "twoPointConversion";
	}
	if (ptsDown === 2 && sim.rng() < DOWN_TWO_GO_FOR_TWO) {
		return "twoPointConversion";
	}
	return undefined;
};

export const chooseTry = (
	sim: TryHost,
	ptsDown: number,
	quarter: number,
): TryChoice => {
	const decided = decidedTry(sim, ptsDown);
	if (decided !== undefined) {
		return decided;
	}
	const late = quarter >= sim.settings.numPeriods - 1;
	const charted = late ? LATE_TRY_CHART.get(ptsDown) : undefined;
	if (charted !== undefined) {
		return charted;
	}
	return sim.rng() < DEFAULT_KICK_SHARE ? "extraPoint" : "twoPointConversion";
};

const getTotalPts = (sim: TwoPointHost) =>
	sim.currentPlay.state.current.pts[0] + sim.currentPlay.state.current.pts[1];

const startTwoPointConversion = (sim: TwoPointHost, t: TeamNum) => {
	sim.currentPlay.addEvent({
		type: "twoPointConversion",
		t,
	});

	sim.twoPointConversionTeam = t;

	sim.playByPlay.logEvent({
		type: "twoPointConversion",
		clock: sim.clockState.clock,
		t,
	});
};

const finishTwoPointConversion = (
	sim: TwoPointHost,
	t: TeamNum,
	made: boolean,
) => {
	sim.currentPlay.addEvent({ type: "twoPointConversionDone", t, made });

	if (!made) {
		// Must have failed!
		sim.playByPlay.logEvent({
			type: "twoPointConversionFailed",
			clock: sim.clockState.clock,
			t,
		});
	}

	sim.twoPointConversionTeam = undefined;
};

const playTwoPointTry = (sim: TwoPointHost) => {
	const ptsBefore = getTotalPts(sim);

	const probPass = TWO_POINT_PASS_SHARE * sim.settings.passFactor;

	if (sim.rng() < probPass) {
		sim.doPass();
	} else {
		sim.doRun();
	}

	return getTotalPts(sim) > ptsBefore;
};

export const doTwoPointConversion = (sim: TwoPointHost) => {
	const twoPointConversionTeam = sim.field.o;

	startTwoPointConversion(sim, twoPointConversionTeam);

	finishTwoPointConversion(sim, twoPointConversionTeam, playTwoPointTry(sim));

	return 0;
};
