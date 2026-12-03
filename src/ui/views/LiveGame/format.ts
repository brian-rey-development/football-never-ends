import { signed } from "@fne/kernel";
import type { RunLane } from "@fne/football";
import type { DriveResult, Play } from "../../util/matchCenter/index.ts";
import {
	formatDownAndDistance,
	scrimmageToFieldPos,
} from "../../util/playback/downAndDistance.ts";
import { copy, fill } from "../../copy.ts";

const PERCENT = 100;
const SECONDS_PER_MINUTE = 60;

export type TeamLabel = { abbrev: string; region: string; name: string };

export const EPA_DIGITS = 2;

// Win probability changes are percentage points, so a move from 40% to 50% reads +10 pp
export const wpDelta = (delta: number) => `${signed(delta * PERCENT, 0)} pp`;

export const duration = (seconds: number) => {
	const whole = Math.round(seconds);
	const s = whole % SECONDS_PER_MINUTE;
	return `${Math.floor(whole / SECONDS_PER_MINUTE)}:${s < 10 ? `0${s}` : s}`;
};

const laneLabel = (
	lane: keyof typeof copy.liveGame.lanes,
): [string, string] => [
	copy.liveGame.lanes[lane].abbrev,
	copy.liveGame.lanes[lane].name,
];

export const LANE_LABELS: Record<RunLane, [string, string]> = {
	leftEnd: laneLabel("leftEnd"),
	leftTackle: laneLabel("leftTackle"),
	leftGuard: laneLabel("leftGuard"),
	middle: laneLabel("middle"),
	rightGuard: laneLabel("rightGuard"),
	rightTackle: laneLabel("rightTackle"),
	rightEnd: laneLabel("rightEnd"),
};

const yards = (n: number) =>
	`${n} ${Math.abs(n) === 1 ? copy.liveGame.play.yard : copy.liveGame.play.yards}`;

const passText = (play: Play) => {
	const pass = play.pass!;
	const who = [pass.passer, pass.target].filter(Boolean).join(" to ");
	if (pass.intercepted) {
		return fill(copy.liveGame.play.interception, {
			who: pass.passer ?? copy.liveGame.play.passFallback,
		});
	}
	if (!pass.complete) {
		return fill(copy.liveGame.play.incomplete, { who });
	}
	return fill(copy.liveGame.play.result, {
		who,
		result: play.touchdown ? copy.liveGame.play.touchdown : yards(play.yards),
	});
};

const KIND_TEXT: Partial<Record<Play["kind"], string>> =
	copy.liveGame.play.kindText;

export const playText = (play: Play) => {
	if (play.kind === "pass" && play.pass) {
		return passText(play);
	}
	if (play.kind === "run") {
		return fill(copy.liveGame.play.result, {
			who: play.run?.rusher ?? copy.liveGame.play.runFallback,
			result: play.touchdown ? copy.liveGame.play.touchdown : yards(play.yards),
		});
	}
	if (play.kind === "sack") {
		return fill(copy.liveGame.play.sack, { yards: yards(play.yards) });
	}
	if (play.kind === "fieldGoal") {
		return play.points[play.t] > 0
			? copy.liveGame.play.fieldGoalGood
			: copy.liveGame.play.fieldGoalMissed;
	}
	return KIND_TEXT[play.kind] ?? copy.liveGame.play.fallback;
};

export const playKindLabel = (play: Play) =>
	copy.liveGame.play.kinds[play.kind];

export const situationText = (
	play: Play,
	teams: readonly [TeamLabel, TeamLabel],
) => {
	const own = teams[play.t].abbrev;
	const opp = teams[play.t === 0 ? 1 : 0].abbrev;
	return fill(copy.liveGame.play.situation, {
		down: formatDownAndDistance(play.down, play.toGo, play.scrimmage),
		pos: scrimmageToFieldPos(play.scrimmage, own, opp),
	});
};

export const periodLabel = (quarter: number, numPeriods: number) =>
	quarter > numPeriods
		? fill(copy.liveGame.play.overtime, {
				n: quarter - numPeriods > 1 ? quarter - numPeriods : "",
			})
		: fill(copy.liveGame.play.quarter, { n: quarter });

const RESULTS = copy.liveGame.driveResults;

export const RESULT_SHORT: Record<DriveResult, string> = {
	Touchdown: RESULTS.touchdown.short,
	"Field goal": RESULTS.fieldGoal.short,
	"Missed FG": RESULTS.missedFg.short,
	Punt: RESULTS.punt.short,
	Interception: RESULTS.interception.short,
	Fumble: RESULTS.fumble.short,
	Downs: RESULTS.downs.short,
	Safety: RESULTS.safety.short,
	"End of half": RESULTS.endOfHalf.short,
	"End of game": RESULTS.endOfGame.short,
	"In progress": RESULTS.inProgress.short,
};

export const RESULT_LONG: Record<DriveResult, string> = {
	Touchdown: RESULTS.touchdown.long,
	"Field goal": RESULTS.fieldGoal.long,
	"Missed FG": RESULTS.missedFg.long,
	Punt: RESULTS.punt.long,
	Interception: RESULTS.interception.long,
	Fumble: RESULTS.fumble.long,
	Downs: RESULTS.downs.long,
	Safety: RESULTS.safety.long,
	"End of half": RESULTS.endOfHalf.long,
	"End of game": RESULTS.endOfGame.long,
	"In progress": RESULTS.inProgress.long,
};
