import { fileURLToPath } from "node:url";
import {
	FOURTH_DOWN_GO_PHASE_COUNT,
	FOURTH_DOWN_PHASE_COUNT,
	fourthDownGoPhase,
	fourthDownPhase,
} from "@fne/football/sim";
import {
	readDecisions,
	type Choice,
	type Decision,
} from "./fourthDownDecisions.ts";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import type { Table } from "./counts.ts";
import {
	cellOf,
	goCounts,
	kickCounts,
	smoothGo,
	smoothKick,
} from "./fourthDownTables.ts";
import {
	correlationInterval,
	persistenceIntervals,
	sdInterval,
	summarizeSpread,
	type TeamSeason,
	type TeamSpread,
} from "./teamAggressiveness.ts";

const OUTPUT = generatedOutput("fourthDownRates.ts");

// Spread of go log-odds between teams that kicker and matchup shifts already add in the sim, the true SD of the "roster shifts only" line that fourthDownTeams.test.ts prints, where the drawn tendency is removed from the expected go
const ROSTER_GO_SD = 0.11;
const SUMMARY_DECIMALS = 3;
const PERSISTENCE_DECIMALS = 2;

const goTeamSeasons = (decisions: Decision[], goTable: Table) => {
	const groups = new Map<string, TeamSeason & { expected: number[] }>();
	for (const d of decisions) {
		const key = `${d.team}/${d.season}`;
		const group = groups.get(key) ?? {
			team: d.team,
			season: d.season,
			expected: [],
			goes: 0,
		};
		const [dist, zone, score, phase] = cellOf(d, fourthDownGoPhase);
		group.expected.push(goTable[dist]?.[zone]?.[score]?.[phase] ?? 0);
		group.goes += d.choice === "go" ? 1 : 0;
		groups.set(key, group);
	}
	return [...groups.values()];
};

const logSpread = (spread: TeamSpread, goTeamSeasonRows: TeamSeason[]) => {
	const sd = sdInterval(spread.observedSd, spread.teamSeasons);
	const corr = correlationInterval(
		spread.observedLagCorrelation,
		spread.lagPairs,
	);
	const [lag1, lag2] = persistenceIntervals(goTeamSeasonRows, [1, 2]);
	console.log(
		`Team seasons ${spread.teamSeasons}: observed SD of go log-odds over expected ${spread.observedSd.toFixed(3)} (95% ${sd.low.toFixed(3)} to ${sd.high.toFixed(3)}), sampling noise SD ${spread.noiseSd.toFixed(3)}, true SD ${spread.trueSd.toFixed(3)}`,
	);
	console.log(
		`Same team next season: observed r ${spread.observedLagCorrelation.toFixed(3)} (95% ${corr.low.toFixed(3)} to ${corr.high.toFixed(3)} if the ${spread.lagPairs} pairs were independent), disattenuated persistence ${spread.persistenceUncapped.toFixed(2)} (95% ${lag1?.low.toFixed(2)} to ${lag1?.high.toFixed(2)} resampling teams), used ${spread.persistence.toFixed(2)}`,
	);
	console.log(
		`Same team two seasons apart: observed r ${spread.observedLag2Correlation.toFixed(3)} over ${spread.lag2Pairs} pairs, disattenuated ${spread.persistenceLag2.toFixed(2)} (95% ${lag2?.low.toFixed(2)} to ${lag2?.high.toFixed(2)} resampling teams). A fading tendency predicts about ${(spread.persistenceUncapped ** 2).toFixed(2)}, a permanent one about ${spread.persistenceUncapped.toFixed(2)}`,
	);
};

const residualSd = (trueSd: number) => {
	const residual = Math.sqrt(trueSd ** 2 - ROSTER_GO_SD ** 2);
	if (!Number.isFinite(residual) || residual <= 0) {
		throw new Error(
			`NFL team spread ${trueSd} does not exceed the roster spread ${ROSTER_GO_SD}, so there is no tendency left to draw. Re-measure ROSTER_GO_SD with fourthDownTeams.test.ts`,
		);
	}
	return residual;
};

const render = async (
	go: Table,
	kick: Table,
	spread: TeamSpread,
) => `${await generatedHeader("build-fourth-down-rates.ts")}
import {
	bucketFourthDownDistance,
	bucketFourthDownScore,
	bucketFourthDownZone,
} from "../sim/fourthDownBuckets.ts";
import {
	fourthDownGoPhase,
	fourthDownPhase,
	type FourthDownGoPhase,
	type TimePhase,
} from "../sim/situation.ts";

// Indexed [distance bucket][zone][score bucket][time phase], see fourthDownBuckets.ts and situation.ts. The go table has the two phases of the end of the first half of its own, the kick table does not, see FOURTH_DOWN_GO_PHASE_COUNT
export const GO_RATES: number[][][][] = ${JSON.stringify(go)};

// Share of field goal attempts among the plays that were not go for it, same indexing
export const KICK_FIELD_GOAL_RATES: number[][][][] = ${JSON.stringify(kick)};

// NFL spread across team seasons of go for it log-odds over what the table expects, with the sampling noise removed, the part of it the sim's own roster shifts already add, and what is left for the per team tendency. Persistence is the correlation of the same team's value in consecutive seasons
/** @internal read by the tests that hold it equal to the rules using it */
export const TEAM_GO_TENDENCY_SD = ${Number(spread.trueSd.toFixed(SUMMARY_DECIMALS))};
export const TEAM_GO_TENDENCY_RESIDUAL_SD = ${Number(residualSd(spread.trueSd).toFixed(SUMMARY_DECIMALS))};
export const TEAM_GO_TENDENCY_PERSISTENCE = ${Number(spread.persistence.toFixed(PERSISTENCE_DECIMALS))};

export type FourthDownSituation = {
	toGo: number;
	yardsToGoal: number;
	scoreDiff: number;
	phase: TimePhase;
};

const rateAt = (
	table: number[][][][],
	dist: number,
	zone: number,
	score: number,
	phase: FourthDownGoPhase,
) => {
	const rate = table[dist]?.[zone]?.[score]?.[phase];
	if (rate === undefined) {
		throw new Error(\`No fourth-down rate for cell \${dist}/\${zone}/\${score}/\${phase}\`);
	}
	return rate;
};

export const lookupFourthDownRates = ({
	toGo,
	yardsToGoal,
	scoreDiff,
	phase,
}: FourthDownSituation) => {
	const dist = bucketFourthDownDistance(toGo);
	const zone = bucketFourthDownZone(yardsToGoal);
	const score = bucketFourthDownScore(scoreDiff);
	const tablePhase = fourthDownPhase(phase);
	return {
		go: rateAt(GO_RATES, dist, zone, score, fourthDownGoPhase(phase)),
		fieldGoalWhenKicking: rateAt(KICK_FIELD_GOAL_RATES, dist, zone, score, tablePhase),
	};
};
`;

const main = async () => {
	const decisions = await readDecisions();
	const count = (choice: Choice) =>
		decisions.filter((d) => d.choice === choice).length;
	console.log(
		`${decisions.length} fourth downs: go ${count("go")}, field goal ${count("fieldGoal")}, punt ${count("punt")}`,
	);
	const goTable = smoothGo(
		goCounts(decisions, fourthDownGoPhase),
		FOURTH_DOWN_GO_PHASE_COUNT,
	);
	const teamSeasons = goTeamSeasons(decisions, goTable);
	const spread = summarizeSpread(teamSeasons);
	logSpread(spread, teamSeasons);
	await writeGenerated(
		OUTPUT,
		await render(
			goTable,
			smoothKick(
				kickCounts(decisions, fourthDownPhase),
				FOURTH_DOWN_PHASE_COUNT,
			),
			spread,
		),
	);
	console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
};

await main();
