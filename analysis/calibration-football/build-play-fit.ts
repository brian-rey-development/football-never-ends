// Fits the sack, kickoff, return, fumble and special teams clock tables in packages/football/src/generated/playFit.ts to nflverse.
// Run with `node analysis/calibration-football/build-play-fit.ts`.
import { fileURLToPath } from "node:url";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import type { RowReader } from "./rowReader.ts";
import {
	assertFinite,
	classTable,
	probabilities,
	round,
	roundRate,
} from "./yardageTables.ts";

const OUTPUT = generatedOutput("playFit.ts");
const SOURCE =
	"nflverse play_by_play 2023-2025, regular season, plays without a penalty";

// The game's kickoff follows the 2025 rule, a touchback to the 35, which changed how often teams kick into the end zone, so the kickoff tables read that season alone
const KICKOFF_SEASON = 2025;
const KICKOFF_YARD_LINE = 35;
const FIELD_YARDS = 100;
const OPEN_FIELD_YARDS_TO_GOAL = 20;
const DEEP_PUNT_YARDS_TO_GOAL = 60;
const MIN_SMALL_SAMPLE = 100;
const SECONDS_DECIMALS = 4;

const COLUMNS = [
	"season_type",
	"game_id",
	"qtr",
	"game_seconds_remaining",
	"play_type",
	"desc",
	"penalty",
	"yards_gained",
	"yardline_100",
	"kick_distance",
	"touchback",
	"return_yards",
	"sack",
	"aborted_play",
	"qb_scramble",
	"complete_pass",
	"interception",
	"fumble",
	"fumble_lost",
	"fumble_out_of_bounds",
	"fumble_recovery_1_yards",
	"punt_blocked",
	"own_kickoff_recovery",
	"two_point_attempt",
] as const;
type Column = (typeof COLUMNS)[number];
type Reader = RowReader<Column>;

const FUMBLE_CONTEXTS = ["dropback", "catch", "run", "return"] as const;
type FumbleContext = (typeof FUMBLE_CONTEXTS)[number];

type Timed = { returnYds: number; seconds: number };

type Samples = {
	sackYds: number[];
	scrambleYds: number[];
	kickoffs: number;
	kickoffTouchbacks: number;
	kickoffLanding: number[];
	kickoffReturnYds: number[];
	kickoffSeconds: Timed[];
	onsideKicks: number;
	onsideRecovered: number;
	onsideLanding: number[];
	onsideReturnYds: number[];
	onsideSeconds: number[];
	puntDistance: number[];
	puntReturnYds: number[];
	puntSeconds: Timed[];
	fieldGoalSeconds: number[];
	interceptionReturnYds: number[];
	fumbleLostReturnYds: number[];
	fumbleKeptReturnYds: number[];
	fumbles: Record<FumbleContext, { n: number; lost: number }>;
};

const emptySamples = (): Samples => ({
	sackYds: [],
	scrambleYds: [],
	kickoffs: 0,
	kickoffTouchbacks: 0,
	kickoffLanding: [],
	kickoffReturnYds: [],
	kickoffSeconds: [],
	onsideKicks: 0,
	onsideRecovered: 0,
	onsideLanding: [],
	onsideReturnYds: [],
	onsideSeconds: [],
	puntDistance: [],
	puntReturnYds: [],
	puntSeconds: [],
	fieldGoalSeconds: [],
	interceptionReturnYds: [],
	fumbleLostReturnYds: [],
	fumbleKeptReturnYds: [],
	fumbles: {
		dropback: { n: 0, lost: 0 },
		catch: { n: 0, lost: 0 },
		run: { n: 0, lost: 0 },
		return: { n: 0, lost: 0 },
	},
});

const isOnside = (r: Reader) => r.text("desc").includes("onside");

const fumbleContext = (r: Reader): FumbleContext | undefined => {
	const playType = r.text("play_type");
	if (r.flag("sack") || r.flag("aborted_play")) {
		return "dropback";
	}
	if (playType === "pass") {
		return r.flag("complete_pass") ? "catch" : undefined;
	}
	if (playType === "run") {
		return "run";
	}
	return playType === "kickoff" || playType === "punt" ? "return" : undefined;
};

const addFumble = (r: Reader, s: Samples) => {
	const context = fumbleContext(r);
	if (context === undefined || r.flag("fumble_out_of_bounds")) {
		return;
	}
	const lost = r.flag("fumble_lost");
	s.fumbles[context].n += 1;
	s.fumbles[context].lost += lost ? 1 : 0;
	const yds = r.number("fumble_recovery_1_yards");
	if (yds !== undefined) {
		(lost ? s.fumbleLostReturnYds : s.fumbleKeptReturnYds).push(yds);
	}
};

const addScrimmage = (r: Reader, s: Samples) => {
	const yds = r.number("yards_gained");
	const toGoal = r.number("yardline_100");
	if (yds === undefined || r.flag("two_point_attempt")) {
		return;
	}
	if (r.flag("sack")) {
		s.sackYds.push(yds);
	} else if (
		r.flag("qb_scramble") &&
		toGoal !== undefined &&
		toGoal > OPEN_FIELD_YARDS_TO_GOAL
	) {
		s.scrambleYds.push(yds);
	}
	if (r.flag("interception")) {
		s.interceptionReturnYds.push(r.number("return_yards") ?? 0);
	}
};

// A kickoff's yard line is the receiving team's distance to the kicking team's goal line, so the landing spot is counted from the receiving team's own goal line, negative in the end zone
const landingOf = (r: Reader) => {
	const distance = r.number("kick_distance");
	const yardLine = r.number("yardline_100");
	return distance === undefined || yardLine === undefined
		? undefined
		: FIELD_YARDS - yardLine - distance;
};

const addOnside = (r: Reader, s: Samples) => {
	s.onsideKicks += 1;
	if (r.flag("own_kickoff_recovery")) {
		s.onsideRecovered += 1;
	} else {
		s.onsideReturnYds.push(r.number("return_yards") ?? 0);
	}
	const landing = landingOf(r);
	if (landing !== undefined) {
		s.onsideLanding.push(landing);
	}
};

const addDeepKickoff = (r: Reader, s: Samples) => {
	s.kickoffs += 1;
	if (r.flag("touchback")) {
		s.kickoffTouchbacks += 1;
		return;
	}
	const landing = landingOf(r);
	if (landing !== undefined) {
		s.kickoffLanding.push(landing);
	}
	s.kickoffReturnYds.push(r.number("return_yards") ?? 0);
};

const addKickoff = (r: Reader, s: Samples, season: number) => {
	if (isOnside(r)) {
		addOnside(r, s);
	} else if (
		season === KICKOFF_SEASON &&
		r.number("yardline_100") === KICKOFF_YARD_LINE
	) {
		addDeepKickoff(r, s);
	}
};

// A fair catch, a downed punt and one out of bounds are a return of no yards, because the game returns every punt that is not a touchback
const addPunt = (r: Reader, s: Samples) => {
	const distance = r.number("kick_distance");
	const toGoal = r.number("yardline_100");
	if (r.flag("punt_blocked") || distance === undefined) {
		return;
	}
	if (toGoal !== undefined && toGoal >= DEEP_PUNT_YARDS_TO_GOAL) {
		s.puntDistance.push(distance);
	}
	if (!r.flag("touchback")) {
		s.puntReturnYds.push(r.number("return_yards") ?? 0);
	}
};

const addPlay = (r: Reader, s: Samples, season: number) => {
	const playType = r.text("play_type");
	if (r.flag("fumble")) {
		addFumble(r, s);
	}
	if (playType === "pass" || playType === "run") {
		addScrimmage(r, s);
	} else if (playType === "kickoff") {
		addKickoff(r, s, season);
	} else if (playType === "punt") {
		addPunt(r, s);
	}
};

const isFitPlay = (r: Reader) =>
	r.text("season_type") === "REG" && !r.flag("penalty");

type Snap = { r: Reader; game: string; quarter?: number; seconds?: number };

const snapOf = (r: Reader): Snap => ({
	r,
	game: r.text("game_id"),
	quarter: r.number("qtr"),
	seconds: r.number("game_seconds_remaining"),
});

// The clock stops when a kick changes possession and starts again on the next snap, so the seconds between a kick and the next play of the quarter are the kick's own
const kickSeconds = (kick: Snap, next: Snap) =>
	kick.game === next.game &&
	kick.quarter === next.quarter &&
	kick.seconds !== undefined &&
	next.seconds !== undefined
		? kick.seconds - next.seconds
		: undefined;

const timedKick = (r: Reader) => ({ returnYds: r.number("return_yards") ?? 0 });

const addTiming = (kick: Snap, seconds: number, s: Samples, season: number) => {
	const { r } = kick;
	const playType = r.text("play_type");
	if (playType === "field_goal") {
		s.fieldGoalSeconds.push(seconds);
	} else if (playType === "punt" && !r.flag("fumble")) {
		s.puntSeconds.push({ ...timedKick(r), seconds });
	} else if (playType === "kickoff" && isOnside(r)) {
		s.onsideSeconds.push(seconds);
	} else if (
		playType === "kickoff" &&
		season === KICKOFF_SEASON &&
		!r.flag("touchback") &&
		!r.flag("fumble")
	) {
		s.kickoffSeconds.push({ ...timedKick(r), seconds });
	}
};

const readSamples = async () => {
	const samples = emptySamples();
	for (const season of SEASONS) {
		let previous: Snap | undefined;
		for await (const r of readNflRows(seasonPath(season), COLUMNS)) {
			const snap = snapOf(r);
			const seconds = previous && kickSeconds(previous, snap);
			if (previous && seconds !== undefined && isFitPlay(previous.r)) {
				addTiming(previous, seconds, samples, season);
			}
			previous = snap;
			if (isFitPlay(r)) {
				addPlay(r, samples, season);
			}
		}
	}
	return samples;
};

const mean = (values: readonly number[]) =>
	values.reduce((sum, v) => sum + v, 0) / values.length;

// Seconds of a kick as a base plus a cost per yard returned, by least squares, and the base as a table of what is left
const fitTimed = (label: string, kicks: readonly Timed[], probs: number[]) => {
	const yards = kicks.map((k) => Math.abs(k.returnYds));
	const meanYards = mean(yards);
	const meanSeconds = mean(kicks.map((k) => k.seconds));
	const covariance = mean(
		kicks.map((k, i) => (yards[i]! - meanYards) * (k.seconds - meanSeconds)),
	);
	const variance = mean(yards.map((y) => (y - meanYards) ** 2));
	const perReturnYard = round(covariance / variance, SECONDS_DECIMALS);
	const base = kicks.map((k, i) => k.seconds - perReturnYard * yards[i]!);
	return { perReturnYard, base: classTable(label, base, probs) };
};

const lostRates = (fumbles: Samples["fumbles"]) =>
	Object.fromEntries(
		FUMBLE_CONTEXTS.map((c) => [c, roundRate(fumbles[c].lost / fumbles[c].n)]),
	);

const kickoffFit = (s: Samples, probs: number[]) => ({
	season: KICKOFF_SEASON,
	touchbackRate: roundRate(s.kickoffTouchbacks / s.kickoffs),
	landing: classTable("deep kickoff landing", s.kickoffLanding, probs),
	onside: {
		recoveryRate: roundRate(s.onsideRecovered / s.onsideKicks),
		landing: classTable(
			"onside kick landing",
			s.onsideLanding,
			probs,
			MIN_SMALL_SAMPLE,
		),
	},
});

const returnsFit = (s: Samples, probs: number[]) => ({
	kickoff: classTable("kickoff return", s.kickoffReturnYds, probs),
	onside: classTable(
		"onside kick return",
		s.onsideReturnYds,
		probs,
		MIN_SMALL_SAMPLE,
	),
	punt: classTable("punt return", s.puntReturnYds, probs),
	interception: classTable(
		"interception return",
		s.interceptionReturnYds,
		probs,
	),
	fumbleLost: classTable(
		"lost fumble return",
		s.fumbleLostReturnYds,
		probs,
		MIN_SMALL_SAMPLE,
	),
	fumbleKept: classTable(
		"kept fumble return",
		s.fumbleKeptReturnYds,
		probs,
		MIN_SMALL_SAMPLE,
	),
});

const secondsFit = (s: Samples, probs: number[]) => ({
	punt: fitTimed("punt seconds", s.puntSeconds, probs),
	kickoffReturn: fitTimed("kickoff return seconds", s.kickoffSeconds, probs),
	fieldGoal: classTable("field goal seconds", s.fieldGoalSeconds, probs),
	onside: classTable(
		"onside kick seconds",
		s.onsideSeconds,
		probs,
		MIN_SMALL_SAMPLE,
	),
});

const fitOf = (s: Samples, probs: number[]) => ({
	source: SOURCE,
	seasons: SEASONS,
	probs,
	sackYards: classTable("sack", s.sackYds, probs),
	scrambleYards: classTable("open field scramble", s.scrambleYds, probs),
	puntDistance: classTable("punt from own 40 or deeper", s.puntDistance, probs),
	kickoff: kickoffFit(s, probs),
	returns: returnsFit(s, probs),
	fumbleLostRate: lostRates(s.fumbles),
	seconds: secondsFit(s, probs),
});

const samples = await readSamples();
const fit = fitOf(samples, probabilities());
assertFinite(fit);
console.log(
	`Kickoffs ${samples.kickoffs} (touchback ${fit.kickoff.touchbackRate}), onside ${samples.onsideKicks} (recovered ${fit.kickoff.onside.recoveryRate}), fumbles lost ${JSON.stringify(fit.fumbleLostRate)}`,
);
await writeGenerated(
	OUTPUT,
	`${await generatedHeader("build-play-fit.ts")}\nexport const PLAY_FIT = ${JSON.stringify(fit, null, "\t")} as const;\n`,
);
console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
