import { DEFAULT_LEVEL } from "@fne/football";
import { PHASE, PLAYER } from "../../common/constants.ts";
import { getReportPrecision } from "../../common/scoutingReports.ts";
import type { Player } from "../../common/types/player.ts";
import { resetG, withSeededRandom } from "../helpers.ts";
import g from "../../worker/util/g.ts";
import develop from "../../worker/core/player/develop.ts";
import generate from "../../worker/core/player/generate.ts";

export const BENCH_SEASON = 2016;
export const BENCH_USER_TID = 0;
export const BENCH_AI_TID = 7;
const NUM_PLAYERS = 1500;
const SEED = 99;
const FIRST_AGE = 20;
const AGE_SPAN = 12;
const DRAFT_YEAR_SPAN = 9;
const REPORT_SEASONS = 3;

export const makeBenchPlayers = () =>
	withSeededRandom(SEED, () => {
		const made: Player[] = [];
		for (let i = 0; i < NUM_PLAYERS; i++) {
			const p = generate(
				PLAYER.FREE_AGENT,
				FIRST_AGE + (i % AGE_SPAN),
				BENCH_SEASON - (i % DRAFT_YEAR_SPAN),
				false,
			);
			develop(p, 0);
			made.push({ ...p, pid: i });
		}
		return made;
	});

export const setUpBenchLeague = () => {
	resetG();
	g.setWithoutSavingToDB("season", BENCH_SEASON);
	g.setWithoutSavingToDB("userTid", BENCH_USER_TID);
	g.setWithoutSavingToDB("userTids", [BENCH_USER_TID]);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
};

export const withUserReports = (p: Player, count: number): Player => ({
	...p,
	scoutingReports: Array.from({ length: count }, (_, i) => ({
		tid: BENCH_USER_TID,
		season: BENCH_SEASON - (i % REPORT_SEASONS),
		phase: PHASE.REGULAR_SEASON,
		deliveredSeason: BENCH_SEASON - (i % REPORT_SEASONS),
		deliveredPhase: PHASE.REGULAR_SEASON,
		precision: getReportPrecision(DEFAULT_LEVEL),
		text: "",
		before: { ovr: 0, ovrRange: [0, 0] },
		after: { ovr: 0, ovrRange: [0, 0] },
	})),
});
