import { logistic } from "@fne/kernel";
// Fits the pass and run yardage tables in packages/football/src/generated/yardageFit.ts to nflverse.
// Run with `node analysis/calibration-football/build-yardage-fit.ts`.
import { fileURLToPath } from "node:url";
import {
	AIR_CLASS_LABELS,
	YAC_CLASS_LABELS,
	airYardsClass,
	yacClass,
	GOAL_CLASS_LABELS,
	goalClass,
	interpolate,
	logit,
} from "@fne/football/sim";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import { isScrimmagePlay } from "./nflRows.ts";
import { isOutsideStatePass } from "./passStateRows.ts";
import type { RowReader } from "./rowReader.ts";
import {
	assertFinite,
	classTable,
	knotRates,
	probabilities,
	round,
	roundRate,
	runComponents,
} from "./yardageTables.ts";

const OUTPUT = generatedOutput("yardageFit.ts");
const SOURCE =
	"nflverse play_by_play_2023-2025.csv.gz, regular season, scrimmage passes and designed carries";

const COLUMNS = [
	"season_type",
	"play_type",
	"down",
	"ydstogo",
	"sack",
	"qb_scramble",
	"qb_kneel",
	"qb_spike",
	"two_point_attempt",
	"air_yards",
	"yards_after_catch",
	"complete_pass",
	"interception",
	"yards_gained",
	"yardline_100",
	"qtr",
	"quarter_seconds_remaining",
	"score_differential",
] as const;
type Column = (typeof COLUMNS)[number];
type Reader = RowReader<Column>;

const COMPLETION_KNOTS = [
	-8, -4, -1, 1, 3, 5, 7, 9, 11, 13, 16, 19, 22, 26, 31, 38,
];
const INTERCEPTION_KNOTS = [-5, 2, 7, 12, 17, 22, 27, 35];
const INTERCEPTION_WIDTH_FACTOR = 2;
const MIN_GOAL_CLASS_COUNT = 100;
const SHIFT_RANGE = 6;
const BISECTION_STEPS = 60;
const SHIFT_DECIMALS = 3;
const MULTIPLIER_DECIMALS = 2;

type Pass = {
	air: number;
	down: number;
	toGo: number;
	toGoal: number | undefined;
	complete: boolean;
	interception: boolean;
	yac: number | undefined;
	gained: number | undefined;
};

const toPass = (r: Reader): Pass | undefined => {
	const air = r.number("air_yards");
	const down = r.number("down");
	const toGo = r.number("ydstogo");
	const toGoal = r.number("yardline_100");
	// A pass in the last two minutes of the first half or of the game has its own shifts, see build-pass-state.ts, so the tables here describe the rest and the two together give the NFL's passes
	if (
		!isOutsideStatePass(r) ||
		air === undefined ||
		down === undefined ||
		toGo === undefined
	) {
		return undefined;
	}
	return {
		air,
		down,
		toGo,
		toGoal,
		complete: r.flag("complete_pass"),
		interception: r.flag("interception"),
		yac: r.number("yards_after_catch"),
		gained: r.number("yards_gained"),
	};
};

const defined = (values: readonly (number | undefined)[]) =>
	values.filter((v): v is number => v !== undefined);

const airTables = (passes: readonly Pass[], probs: readonly number[]) =>
	AIR_CLASS_LABELS.map((label, c) =>
		classTable(
			label,
			passes
				.filter((a) => airYardsClass(a.down, a.toGo) === c)
				.map((a) => a.air),
			probs,
		),
	);

const yacTables = (completions: readonly Pass[], probs: readonly number[]) =>
	YAC_CLASS_LABELS.map((label, c) =>
		classTable(
			label,
			defined(
				completions.filter((a) => yacClass(a.air) === c).map((a) => a.yac),
			),
			probs,
		),
	);

const isOpenField = (toGoal: number | undefined) =>
	toGoal === undefined || goalClass(toGoal) === undefined;

const inGoalClass = (toGoal: number | undefined, c: number) =>
	toGoal !== undefined && goalClass(toGoal) === c;

const goalAirTables = (passes: readonly Pass[], probs: readonly number[]) =>
	GOAL_CLASS_LABELS.map((label, c) =>
		classTable(
			label,
			passes.filter((a) => inGoalClass(a.toGoal, c)).map((a) => a.air),
			probs,
			MIN_GOAL_CLASS_COUNT,
		),
	);

const goalPassYardTables = (
	completions: readonly Pass[],
	probs: readonly number[],
) =>
	GOAL_CLASS_LABELS.map((label, c) =>
		classTable(
			label,
			defined(
				completions
					.filter((a) => inGoalClass(a.toGoal, c))
					.map((a) => a.gained),
			),
			probs,
			MIN_GOAL_CLASS_COUNT,
		),
	);

const solveShift = (predicted: (shift: number) => number, target: number) => {
	let low = -SHIFT_RANGE;
	let high = SHIFT_RANGE;
	for (let i = 0; i < BISECTION_STEPS; i += 1) {
		const mid = (low + high) / 2;
		if (predicted(mid) < target) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return (low + high) / 2;
};

const goalCompletionShifts = (
	passes: readonly Pass[],
	knots: readonly number[],
	rates: readonly number[],
) =>
	GOAL_CLASS_LABELS.map((_, c) => {
		const near = passes.filter((a) => inGoalClass(a.toGoal, c));
		const base = near.map((a) => logit(interpolate(knots, rates, a.air)));
		const target = near.filter((a) => a.complete).length / near.length;
		const predicted = (shift: number) =>
			base.reduce((sum, x) => sum + logistic(x + shift), 0) / base.length;
		return round(solveShift(predicted, target), SHIFT_DECIMALS);
	});

const buildPassFit = (passes: readonly Pass[], probs: readonly number[]) => {
	const overallInt =
		passes.filter((a) => a.interception).length / passes.length;
	const hits = (pick: (a: Pass) => boolean) =>
		passes.map((a) => ({ air: a.air, hit: pick(a) }));
	const completions = passes.filter((a) => a.complete);
	const open = passes.filter((a) => isOpenField(a.toGoal));
	const completionRates = knotRates(
		open.map((a) => ({ air: a.air, hit: a.complete })),
		COMPLETION_KNOTS,
	).map(roundRate);
	return {
		attempts: passes.length,
		airYards: airTables(open, probs),
		yac: yacTables(
			open.filter((a) => a.complete),
			probs,
		),
		goalAirYards: goalAirTables(passes, probs),
		goalPassYards: goalPassYardTables(completions, probs),
		goalCompletionShift: goalCompletionShifts(
			passes,
			COMPLETION_KNOTS,
			completionRates,
		),
		completionRate: { knots: COMPLETION_KNOTS, rates: completionRates },
		interceptionRelative: {
			knots: INTERCEPTION_KNOTS,
			overall: roundRate(overallInt),
			multipliers: knotRates(
				hits((a) => a.interception),
				INTERCEPTION_KNOTS,
				INTERCEPTION_WIDTH_FACTOR,
			).map((rate) => round(rate / overallInt, MULTIPLIER_DECIMALS)),
		},
	};
};

type Carry = { yds: number; toGoal: number | undefined };

const toCarry = (r: Reader): Carry | undefined => {
	const designed =
		r.text("play_type") === "run" &&
		!r.flag("qb_scramble") &&
		isScrimmagePlay(r);
	const yds = designed ? r.number("yards_gained") : undefined;
	return yds === undefined
		? undefined
		: { yds, toGoal: r.number("yardline_100") };
};

const goalRunTables = (carries: readonly Carry[], probs: readonly number[]) =>
	GOAL_CLASS_LABELS.map((label, c) =>
		classTable(
			label,
			carries.filter((k) => inGoalClass(k.toGoal, c)).map((k) => k.yds),
			probs,
			MIN_GOAL_CLASS_COUNT,
		),
	);

const buildRunFit = (carries: readonly Carry[], probs: readonly number[]) => {
	return {
		carries: carries.length,
		components: runComponents(
			carries.filter((k) => isOpenField(k.toGoal)).map((k) => k.yds),
			probs,
		),
		goal: goalRunTables(carries, probs),
	};
};

// Each row is reduced to the few fields the fit needs as it streams past, one season at a time, so memory holds the passes and carries and not the raw records
const readPlays = async () => {
	const passes: Pass[] = [];
	const carries: Carry[] = [];
	for (const season of SEASONS) {
		for await (const r of readNflRows(seasonPath(season), COLUMNS)) {
			if (r.text("season_type") !== "REG") {
				continue;
			}
			const pass = toPass(r);
			const carry = toCarry(r);
			if (pass) {
				passes.push(pass);
			}
			if (carry) {
				carries.push(carry);
			}
		}
	}
	return { passes, carries };
};

const { passes, carries } = await readPlays();
const probs = probabilities();
const fit = {
	source: SOURCE,
	seasons: SEASONS,
	probs,
	pass: buildPassFit(passes, probs),
	run: buildRunFit(carries, probs),
};
assertFinite(fit);
await writeGenerated(
	OUTPUT,
	`${await generatedHeader("build-yardage-fit.ts")}\nexport const YARDAGE_FIT = ${JSON.stringify(fit, null, "\t")} as const;\n`,
);
console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
