import { fileURLToPath } from "node:url";
import {
	DISTANCE_BUCKETS,
	DOWN_COUNT,
	FIELD_BUCKETS,
	PHASE_COUNT,
	SCORE_BUCKETS,
	bucketDistance,
	bucketField,
	bucketScore,
} from "@fne/football/sim";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import { SEASONS, nflTimePhase, readNflRows, seasonPath } from "./nflCache.ts";
import { REGULAR_SEASON, isScrimmagePlay } from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";
import { solveShift } from "./calibration.ts";
import { addCount, type Cell, type Counts, type Table } from "./counts.ts";
import { smoothTable } from "./smoothing.ts";

const OUTPUT = generatedOutput("passRates.ts");

const SMOOTHING_PSEUDO_COUNT = 40;
const DECIMALS = 3;

const COLUMNS = [
	"season_type",
	"play_type",
	"down",
	"ydstogo",
	"yardline_100",
	"qb_scramble",
	"qb_kneel",
	"qb_spike",
	"two_point_attempt",
	"score_differential",
	"qtr",
	"quarter_seconds_remaining",
] as const;

type Row = RowReader<(typeof COLUMNS)[number]>;
type PassPlay = { cell: Cell; field: number; isDropback: boolean };

const toPlay = (row: Row): PassPlay | undefined => {
	const down = row.number("down");
	const toGo = row.number("ydstogo");
	const yardsToGoal = row.number("yardline_100");
	const scoreDiff = row.number("score_differential");
	const quarter = row.number("qtr");
	const seconds = row.number("quarter_seconds_remaining");
	if (
		row.text("season_type") !== REGULAR_SEASON ||
		!isScrimmagePlay(row) ||
		down === undefined ||
		toGo === undefined ||
		yardsToGoal === undefined ||
		scoreDiff === undefined ||
		quarter === undefined ||
		seconds === undefined
	) {
		return undefined;
	}
	const phase = nflTimePhase(quarter, seconds);
	return {
		cell: [down - 1, bucketDistance(toGo), bucketScore(scoreDiff), phase],
		field: bucketField(yardsToGoal),
		isDropback: row.text("play_type") === "pass" || row.flag("qb_scramble"),
	};
};

const readPlays = async () => {
	const plays: PassPlay[] = [];
	for (const season of SEASONS) {
		for await (const row of readNflRows(seasonPath(season), COLUMNS)) {
			const play = toPlay(row);
			if (play) {
				plays.push(play);
			}
		}
	}
	return plays;
};

const countPlays = (plays: PassPlay[]) => {
	const counts: Counts = new Map();
	for (const play of plays) {
		addCount(counts, play.cell, play.isDropback);
	}
	return counts;
};

const lookup = (table: Table, [down, dist, score, phase]: Cell) => {
	const rate = table[down]?.[dist]?.[score]?.[phase];
	if (rate === undefined) {
		throw new Error(
			`Cell ${down}/${dist}/${score}/${phase} is outside the table`,
		);
	}
	return rate;
};

// Field position is not a table dimension, so its effect (a goal line stand is mostly runs) is a log-odds offset per zone fitted on what the table leaves over
const fitFieldOffsets = (plays: PassPlay[], table: Table) =>
	Array.from({ length: FIELD_BUCKETS }, (_, field) => {
		const inZone = plays.filter((p) => p.field === field);
		const expected = inZone.map((p) => lookup(table, p.cell));
		const hits = inZone.filter((p) => p.isDropback).length;
		return Number(solveShift(expected, hits).toFixed(DECIMALS));
	});

const render = async (
	table: Table,
	offsets: number[],
	overall: number,
) => `${await generatedHeader("build-pass-rates.ts")}
import { clamp } from "@fne/kernel";
import {
	bucketDistance,
	bucketField,
	bucketScore,
	shiftLogOdds,
	type GameSituation,
} from "../sim/situation.ts";

export const OVERALL_PASS_RATE = ${overall};

// Indexed [down - 1][distance bucket][score bucket][time phase], see situation.ts
export const PASS_RATES: number[][][][] = ${JSON.stringify(table)};

// Log-odds added to the table rate by field bucket, see situation.ts
export const PASS_FIELD_OFFSETS: number[] = ${JSON.stringify(offsets)};

const defined = <T>(value: T | undefined, label: string): T => {
	if (value === undefined) {
		throw new Error(\`No pass rate entry for \${label}\`);
	}
	return value;
};

export const lookupPassRate = ({
	down,
	toGo,
	yardsToGoal,
	scoreDiff,
	phase,
}: GameSituation) => {
	const downIndex = clamp(down, 1, ${DOWN_COUNT}) - 1;
	const rate = defined(
		PASS_RATES[downIndex]?.[bucketDistance(toGo)]?.[bucketScore(scoreDiff)]?.[phase],
		\`down \${down}, to go \${toGo}, score \${scoreDiff}, phase \${phase}\`,
	);
	const offset = defined(
		PASS_FIELD_OFFSETS[bucketField(yardsToGoal)],
		\`yards to goal \${yardsToGoal}\`,
	);
	return shiftLogOdds(rate, offset);
};
`;

const main = async () => {
	const plays = await readPlays();
	const passes = plays.filter((p) => p.isDropback).length;
	console.log(
		`${plays.length} plays, overall pass rate ${(100 * passes) / plays.length}%`,
	);
	const table = smoothTable({
		counts: countPlays(plays),
		shape: [DOWN_COUNT, DISTANCE_BUCKETS, SCORE_BUCKETS, PHASE_COUNT],
		pseudoCount: SMOOTHING_PSEUDO_COUNT,
		marginalPseudoCount: 0,
		calibrate: false,
		decimals: DECIMALS,
		allowEmptyMarginals: false,
	});
	const offsets = fitFieldOffsets(plays, table);
	console.log(`Field offsets ${offsets.join(", ")}`);
	const overall = Number((passes / plays.length).toFixed(DECIMALS));
	await writeGenerated(OUTPUT, await render(table, offsets, overall));
	console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
};

await main();
