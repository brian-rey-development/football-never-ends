// Writes clockFit.ts from the cached NFL play-by-play. Generator order: build-targets.ts downloads the seasons into .cache/, choose-timeout-prior.ts then writes timeoutPrior.ts, which the timeout rates here are shrunk toward, and this script runs last.
import { meanOr } from "@fne/kernel";
import { fileURLToPath } from "node:url";
import {
	CHASE_DEFICIT_EDGES,
	CHASE_MINUTE_EDGES,
	CLOCK_PHASE_EDGES,
	DESPERATION_TIER_BOUNDS,
	TIMEOUT_BUCKET_EDGES,
	TIMEOUT_SHAPE,
} from "@fne/football/sim";
import {
	MIN_CELL_SAMPLE,
	fitChasePace,
	fitClockKeeperPace,
	fitClockKeeperRunning,
	fitClockRunning,
	fitDesperation,
	fitHurryUp,
	fitHurryUpMinutes,
	fitSteadyPace,
	fitTimeoutLag,
} from "./clockFitting.ts";
import { collectLog, LOG_COLUMNS, type SnapLogData } from "./snapLog.ts";
import { collectSnaps, CLOCK_COLUMNS, type ClockData } from "./clockSnaps.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import { requireSample } from "./clockFitting.ts";
import { NFL_PERIODS } from "./constants.ts";
import { fitTimeoutRates } from "./timeoutFit.ts";
import { fitEarlyTimeoutSpread } from "./earlyTimeouts.ts";

const OUTPUT = generatedOutput("clockFit.ts");
const DECIMALS = 3;

const readClockData = async (): Promise<ClockData> => {
	const data: ClockData = { snaps: [], twoPoints: [] };
	for (const season of SEASONS) {
		await collectSnaps(
			readNflRows(seasonPath(season), CLOCK_COLUMNS),
			season,
			data,
		);
	}
	return data;
};

const readLog = async (): Promise<SnapLogData> => {
	const data: SnapLogData = { snaps: [], gameIds: [] };
	for (const season of SEASONS) {
		await collectLog(
			readNflRows(seasonPath(season), LOG_COLUMNS),
			season,
			data,
		);
	}
	return data;
};

const share = (values: readonly boolean[], label: string) => {
	requireSample(values.length, { label, min: MIN_CELL_SAMPLE });
	return Number(
		meanOr(
			values.map((v) => (v ? 1 : 0)),
			0,
		).toFixed(DECIMALS),
	);
};

const render = async (
	data: ClockData,
	log: SnapLogData,
	earlyTimeoutSpread: number,
) => {
	const { snaps, twoPoints } = data;
	const draws = fitClockRunning(snaps);
	const keeperRunning = fitClockKeeperRunning(snaps);
	const windowMinutes = {
		half: fitHurryUpMinutes(snaps, NFL_PERIODS / 2),
		game: fitHurryUpMinutes(snaps, NFL_PERIODS),
	};
	const desperation = fitDesperation(snaps, DESPERATION_TIER_BOUNDS.length);
	return `${await generatedHeader("build-clock-fit.ts")}
// Gaps are seconds from the end of a play to the next snap of the same drive. A qb_spike or qb_kneel row is not a snap, so its time and its stopped clock fold into the gap of the play before it. stayRunning is the share of plays that Play.ts already leaves with the clock running (see CLOCK_RUNNING_AFTER) that stay running, so it is conditional on that draw and the two are not multiplied into a second stop.

// The phase and bucket edges the draws and the rates below are fitted for, which a test holds equal to CLOCK_PHASE_EDGES and TIMEOUT_BUCKET_EDGES in clockRules.ts so a change to either fails until this file is regenerated
/** @internal read by the tests that hold it equal to the rules using it */
export const FITTED_CLOCK_PHASE_EDGES = ${JSON.stringify(CLOCK_PHASE_EDGES)};
/** @internal read by the tests that hold it equal to the rules using it */
export const FITTED_TIMEOUT_BUCKET_EDGES = ${JSON.stringify(TIMEOUT_BUCKET_EDGES)};

// The chance Play.ts leaves the clock running after a run, a completion or a sack that no touchdown, turnover or penalty ends, for each phase of CLOCK_PHASE_EDGES in clockRules.ts. Going out of bounds is followed by a gap almost as long as any other except late in a half, so the draw is what is left after the share of snaps that go out of bounds takes the share of the gap they save.
export const CLOCK_RUNNING_AFTER = ${JSON.stringify(draws)};

// The chance a run leaves the clock running for the offense that leads in the final period, see isClockKeeper in clockRules.ts, which stays in bounds on purpose
export const CLOCK_KEEPER_RUNNING_AFTER = ${JSON.stringify(keeperRunning)};

// Minutes before the end of the half and of the game in a 15 minute quarter, see fitHurryUpMinutes in clockFitting.ts
export const HURRY_UP_WINDOW_MINUTES = ${JSON.stringify(windowMinutes)};

export const HURRY_UP_TIMING = ${JSON.stringify(fitHurryUp(snaps, draws, windowMinutes))};

// Seconds a team lets run before it calls a timeout on a running clock, for each phase of CLOCK_PHASE_EDGES in clockRules.ts
export const TIMEOUT_LAG = ${JSON.stringify(fitTimeoutLag(snaps))};

export const STEADY_PACE = ${JSON.stringify(fitSteadyPace(snaps, draws))};

// The pace of the offense that leads in the final period, see isClockKeeper in clockRules.ts, which lets the play clock run down
export const CLOCK_KEEPER_PACE = ${JSON.stringify(fitClockKeeperPace(snaps, draws, keeperRunning))};

// The pace of the offense that trails in the final period before the hurry-up window, indexed [deficit][minutes-left bucket] by CHASE_DEFICIT_EDGES and CHASE_MINUTE_EDGES in clockRules.ts, which a test holds equal to the edges below
/** @internal read by the tests that hold it equal to the rules using it */
export const FITTED_CHASE_DEFICIT_EDGES = ${JSON.stringify(CHASE_DEFICIT_EDGES)};
/** @internal read by the tests that hold it equal to the rules using it */
export const FITTED_CHASE_MINUTE_EDGES = ${JSON.stringify(CHASE_MINUTE_EDGES)};
export const CHASE_PACE = ${JSON.stringify(fitChasePace(snaps, draws, windowMinutes))};

// The chance a team calls a timeout after a snap, at the NFL's 15 minute quarters. It is flat in the order of TIMEOUT_TABLE_SHAPE, which is role (offense, defense), period (before the half, final, other), clock class (running, stopped after the play by an incomplete pass, a spike, going out of bounds when the next snap comes within ten seconds, a penalty or a turnover), margin (trailing, tied, leading, blowout), minutes-left bucket (see TIMEOUT_BUCKET_EDGES in clockRules.ts), timeouts left (1, 2, 3). It is conditional on the team having a timeout left, so it already includes the earlier timeouts of a half, challenges and the icing of kickers.
/** @internal read by the tests that hold it equal to the rules using it */
export const TIMEOUT_TABLE_SHAPE = ${JSON.stringify(TIMEOUT_SHAPE)};
export const TIMEOUT_RATES = ${JSON.stringify(fitTimeoutRates(log.snaps))};

// How much one standard deviation of a head coach's game management lowers the rates of the periods that end without a stoppage, as a share of them: the spread between NFL team seasons in timeouts called then, net of chance. It credits the whole spread to the coach and the spread barely carries over to the next season, so it is an upper bound
export const EARLY_TIMEOUT_SPREAD = ${Number(earlyTimeoutSpread.toFixed(DECIMALS))};

export const DESPERATION_PASS_SHARES = ${JSON.stringify(desperation.shares)};
export const DESPERATION_OVERTIME_PASS_SHARE = ${desperation.overtimeShare};

export const TWO_POINT_SUCCESS_RATE = ${share(
		twoPoints.map((t) => t.success),
		"two-point tries",
	)};
export const TWO_POINT_PASS_SHARE = ${share(
		twoPoints.map((t) => t.isPass),
		"two-point tries",
	)};
`;
};

const main = async () => {
	const data = await readClockData();
	const log = await readLog();
	console.log(
		`${data.snaps.length} snaps, ${data.twoPoints.length} two-point tries, ${log.snaps.length} logged snaps in ${log.gameIds.length} games`,
	);
	const spread = await fitEarlyTimeoutSpread();
	await writeGenerated(OUTPUT, await render(data, log, spread));
	console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
};

await main();
