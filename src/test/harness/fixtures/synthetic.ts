import { clamp, makeSeededRandom, type Rng } from "@fne/kernel";
import type { ExecutiveTraits } from "../../../common/executiveTypes.ts";
import type { GmRecord } from "../gmRecords.ts";
import {
	ALL_METRIC_KEYS,
	type GmMetricKey,
	type HarnessMetric,
} from "../metricKeys.ts";
import type {
	BalanceRun,
	Decisions,
	GmRow,
	RunResult,
	TeamSeasonRow,
	TradeRow,
} from "../runResult.ts";
import { NEUTRAL_TRAITS } from "../../../worker/core/executive/testing/internals.ts";

const ARCHETYPE_NAMES = [
	"gambler",
	"draftBuilder",
	"accountant",
	"traditionalist",
	"opportunist",
] as const;

const NUM_TEAMS = 32;
const USER_TID = 0;
const NOISE = 0.3;

const uniform = (rng: Rng) => rng();
const gauss = (rng: Rng) =>
	Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

const randomTraits = (rng: Rng): ExecutiveTraits => ({
	...NEUTRAL_TRAITS,
	winNow: uniform(rng),
	pickValue: uniform(rng),
	riskTolerance: uniform(rng),
	capDiscipline: uniform(rng),
	activity: uniform(rng),
	endowment: uniform(rng),
	positional: {
		QB: uniform(rng),
		OL: uniform(rng),
		DL: uniform(rng),
		LB: uniform(rng),
		DB: uniform(rng),
		SKILL: uniform(rng),
		ST: uniform(rng),
	},
});

const has = (archetype: string, ...names: string[]) =>
	names.includes(archetype);

const draftAndSigningMetrics = (
	traits: ExecutiveTraits,
	s: number,
	n: () => number,
) => {
	const share = (lean: number) =>
		clamp(0.05 + 0.1 * s * lean + 0.01 * n(), 0, 1);
	return {
		draftAge: clamp(0.3 + 0.4 * s * traits.winNow + 0.02 * n(), 0, 1),
		contractYears: Math.max(
			1,
			2 + s * (4 * traits.riskTolerance - 3 * traits.capDiscipline) + n(),
		),
		avgSigningAmount: 1500 - s * 800 * traits.capDiscipline + 40 * n(),
		acquiredShareQB: share(traits.positional.QB),
		acquiredShareOL: share(traits.positional.OL),
		acquiredShareDL: share(traits.positional.DL),
		// No noise term, so adding this metric leaves the draws of the other metrics where they were
		draftShareOL: 0.05 + 0.1 * s * traits.positional.OL,
	};
};

// What a GM's evidence would be if the traits and the archetype moved behavior as the spec says. With signal off every value is noise around its mean.
const modelMetrics = (
	traits: ExecutiveTraits,
	archetype: string,
	signal: boolean,
	rng: Rng,
): Record<GmMetricKey, number> => {
	const s = signal ? 1 : 0;
	const n = () => NOISE * gauss(rng);
	const a = (name: string) => (has(archetype, name) ? s : 0);
	const front = (lean: number, offset: number) =>
		clamp(
			0.05 + 0.1 * s * lean + 0.03 * a("traditionalist") * offset + 0.01 * n(),
			0,
			1,
		);
	return {
		avgAgeAcquired:
			26 +
			s * (3 * traits.winNow + 3 * traits.riskTolerance + 1.5 * a("gambler")) +
			n(),
		firstsSent: Math.max(
			0,
			1 +
				s *
					(4 * traits.winNow -
						1.5 * traits.pickValue +
						1.5 * a("gambler") -
						1.5 * a("draftBuilder")) +
				n(),
		),
		firstsReceived: Math.max(0, 1 + n()),
		picksNet: s * (3 * traits.pickValue - 1.5 * traits.winNow) + n(),
		capShareQB: front(traits.positional.QB, 1),
		capShareOL: front(traits.positional.OL, 1),
		capShareDL: front(traits.positional.DL, 1),
		capShareLB: front(0.5, 0),
		capShareDB: front(0.5, 0),
		capShareSKILL: front(0.5, 0),
		capShareST: front(0.5, 0),
		capRoom:
			20000 +
			s * (30000 * traits.capDiscipline + 15000 * a("accountant")) +
			1000 * n(),
		commitNext3:
			100000 -
			s * (40000 * traits.capDiscipline + 20000 * a("accountant")) +
			1000 * n(),
		tradesPerSeason: Math.max(
			0,
			4 +
				s *
					(4 * traits.activity + 2 * a("opportunist") - 2 * a("draftBuilder")) +
				n(),
		),
		ownDrafteesKept: clamp(
			0.5 +
				s *
					(0.4 * traits.endowment -
						0.1 * a("opportunist") +
						0.1 * a("traditionalist")) +
				0.02 * n(),
			0,
			1,
		),
		builtShare: clamp(0.5 + 0.02 * n(), 0, 1),
		...draftAndSigningMetrics(traits, s, n),
	};
};

const SNAPSHOT_SEASONS = ["3", "5", "10"];
const ENOUGH_PLAYERS = 5;

const toMetricList = (values: Record<GmMetricKey, number>): HarnessMetric[] =>
	ALL_METRIC_KEYS.map((key) => ({
		key,
		value: values[key],
		base: ENOUGH_PLAYERS,
	}));

const LEAGUE_YEARS = 10;

export type SyntheticOptions = {
	seed: number;
	leagues: number;
	signal: boolean;
};

// Only the pieces the effect and discoverability gates read
export const syntheticDiscovery = ({
	seed,
	leagues,
	signal,
}: SyntheticOptions) => {
	const rng = makeSeededRandom(seed);
	const records: GmRecord[] = [];
	const runs: RunResult[] = [];
	for (let league = 1; league <= leagues; league++) {
		const gms: GmRow[] = [];
		const evidence: RunResult["evidence"] = {};
		for (let tid = 1; tid < NUM_TEAMS; tid++) {
			const archetype = ARCHETYPE_NAMES[tid % ARCHETYPE_NAMES.length]!;
			const traits = randomTraits(rng);
			gms.push({ eid: tid, tid, archetype, traits });
			for (const season of SNAPSHOT_SEASONS) {
				const metrics = modelMetrics(traits, archetype, signal, rng);
				(evidence[season] ??= {})[tid] = toMetricList(metrics);
				if (season === String(LEAGUE_YEARS)) {
					records.push({
						seed: league,
						tid,
						archetype,
						traits,
						metrics,
						capRoomMean: metrics.capRoom,
					});
				}
			}
		}
		runs.push({
			seed: league,
			mode: "drawn",
			fingerprint: "x",
			gms,
			teamSeasons: [],
			trades: [],
			decisions: { drafts: [], signings: [], reSigns: [] },
			evidence,
			inputs: {},
		});
	}
	return { records, runs };
};

const ASSUMED_PAYROLL = 190000;
const SALARY_CAP = 200000;
const MIN_CONTRACT = 500;
const MIN_ROSTER_SIZE = 40;
const ROSTER_SIZE = 52;
const OVER_CAP_BY = 1000;
const SHORT_BY = 3;
const BASE_WINS = 8.5;
// The on and off runs of a seed share most of their luck here, so the fixture stays a fair stand in for "off plus noise"
const JITTER = 0.6;

export type HardBreaks = {
	overCapTeams?: number;
	shortRosterTeams?: number;
};

// The fixture's payroll is noise around a level close to the cap, so a draw above it is folded back
const underCap = (payroll: number) => Math.min(payroll, SALARY_CAP);

const ARCHETYPE_BLOCK = 5;

// Sorted strengths dealt out in rotating blocks of five, so every archetype gets nearly the same mix of strong and weak teams and a playoff rate gap cannot come from the draw alone. The user's team and the last team sit at the average.
const balancedStrengths = (rng: Rng) => {
	const sorted = Array.from(
		{ length: NUM_TEAMS - 2 },
		() => 1.9 * gauss(rng),
	).sort((a, b) => a - b);
	const dealt = Array.from({ length: NUM_TEAMS }, () => 0);
	sorted.forEach((strength, rank) => {
		const block = Math.floor(rank / ARCHETYPE_BLOCK);
		const slot = (rank + block) % ARCHETYPE_BLOCK;
		dealt[1 + block * ARCHETYPE_BLOCK + slot] = strength;
	});
	return dealt;
};

// A league of 32 teams over several seasons. Team strength is a function of the seed and the team only, so the on and off runs of one seed share their rosters, as in the real harness.
const leagueRows = (
	seed: number,
	noiseSeed: number,
	boost: Record<number, number>,
	seasons: number,
	jitterSeed: number,
	breaks: HardBreaks = {},
) => {
	const strengthRng = makeSeededRandom(seed * 1000);
	const strength = balancedStrengths(strengthRng);
	const noise = makeSeededRandom(noiseSeed);
	const jitter = makeSeededRandom(jitterSeed);
	const teamSeasons: TeamSeasonRow[] = [];
	const trades: TradeRow[] = [];
	for (let season = 1; season <= seasons; season++) {
		const won = strength.map((x, tid) =>
			clamp(
				Math.round(
					BASE_WINS +
						x +
						(boost[tid] ?? 0) +
						2.2 * gauss(noise) +
						JITTER * gauss(jitter),
				),
				0,
				17,
			),
		);
		const ranked = [...won.keys()].sort((x, y) => won[y]! - won[x]!);
		ranked.forEach((tid, place) => {
			const payroll = underCap(ASSUMED_PAYROLL + 4000 * gauss(noise));
			const capRoom =
				SALARY_CAP - underCap(ASSUMED_PAYROLL + 4000 * gauss(noise));
			const broken = season === 1 && tid > USER_TID ? tid : Infinity;
			const overCap = broken <= (breaks.overCapTeams ?? 0);
			teamSeasons.push({
				season,
				tid,
				won: won[tid]!,
				lost: 17 - won[tid]!,
				tied: 0,
				payroll: overCap ? SALARY_CAP + OVER_CAP_BY : payroll,
				capRoom: overCap ? -OVER_CAP_BY : capRoom,
				rookiePayroll: 0,
				rosterSize:
					broken <= (breaks.shortRosterTeams ?? 0)
						? MIN_ROSTER_SIZE - SHORT_BY
						: ROSTER_SIZE,
				madePlayoffs: place < 14,
				wonTitle: place === Math.floor(noise() * 4),
			});
		});
		for (let i = 0; i < 20 + Math.floor(noise() * 5); i++) {
			trades.push({ season, tids: [1, 2], firsts: noise() < 0.4 ? 1 : 0 });
		}
	}
	return { teamSeasons, trades };
};

const DRAFTS_PER_TEAM = 7;
const SIGNINGS_PER_TEAM = 7;
const RESIGNS_PER_TEAM = 5;

export type DecisionShift = Partial<
	Record<"draftAge" | "signingAge" | "contractYears" | "reSignYears", number>
>;

// Ages and contract lengths of what every team did, in one league. The shift moves the mean of one quantity, which is how a feature that changes the league would look.
const leagueDecisions = (
	rngSeed: number,
	seasons: number,
	shift: DecisionShift,
): Decisions => {
	const rng = makeSeededRandom(rngSeed);
	const years = (mean: number) => Math.max(1, mean + 0.6 * gauss(rng));
	const decisions: Decisions = { drafts: [], signings: [], reSigns: [] };
	for (let season = 1; season <= seasons; season++) {
		for (let tid = 1; tid < NUM_TEAMS; tid++) {
			const row = { season, tid, pos: "QB" };
			for (let i = 0; i < DRAFTS_PER_TEAM; i++) {
				const age = 21.5 + (shift.draftAge ?? 0) + 0.5 * gauss(rng);
				decisions.drafts.push({ ...row, age });
			}
			for (let i = 0; i < SIGNINGS_PER_TEAM; i++) {
				decisions.signings.push({
					...row,
					age: 27 + (shift.signingAge ?? 0) + 2.5 * gauss(rng),
					amount: 1500,
					years: years(2 + (shift.contractYears ?? 0)),
				});
			}
			for (let i = 0; i < RESIGNS_PER_TEAM; i++) {
				decisions.reSigns.push({
					...row,
					age: 27 + 2.5 * gauss(rng),
					amount: 2000,
					years: years(2 + (shift.reSignYears ?? 0)),
				});
			}
		}
	}
	return decisions;
};

const limitsOf = () => ({
	minContract: MIN_CONTRACT,
	minRosterSize: MIN_ROSTER_SIZE,
});

const gmRowsOf = (): GmRow[] =>
	Array.from({ length: NUM_TEAMS - 1 }, (_, i) => ({
		eid: i + 1,
		tid: i + 1,
		archetype: ARCHETYPE_NAMES[(i + 1) % ARCHETYPE_NAMES.length]!,
		traits: NEUTRAL_TRAITS,
	}));

export const syntheticBalance = ({
	leagues,
	boostedArchetype,
	boost,
	decisionShift = {},
	overCapTeams,
	shortRosterTeams,
}: {
	leagues: number;
	boostedArchetype?: string;
	boost?: number;
	decisionShift?: DecisionShift;
} & HardBreaks) => {
	const on: BalanceRun[] = [];
	const off: BalanceRun[] = [];
	for (let seed = 1; seed <= leagues; seed++) {
		const gms = gmRowsOf();
		const boosts = Object.fromEntries(
			gms
				.filter((gm) => gm.archetype === boostedArchetype)
				.map((gm) => [gm.tid, boost ?? 0]),
		);
		const breaks = { overCapTeams, shortRosterTeams };
		on.push({
			seed,
			gms,
			...leagueRows(seed, seed * 7, boosts, LEAGUE_YEARS, seed * 7 + 1, breaks),
			decisions: leagueDecisions(seed * 7 + 3, LEAGUE_YEARS, decisionShift),
		});
		off.push({
			seed,
			gms,
			...leagueRows(seed, seed * 7, {}, LEAGUE_YEARS, seed * 7 + 2),
			decisions: leagueDecisions(seed * 7 + 4, LEAGUE_YEARS, {}),
		});
	}
	return { on, off, limits: limitsOf(), userTid: USER_TID };
};

const STRESS_YEARS = 5;

// Even tids play the high extreme and odd tids the low one, as the trait mode does. highBoost is how many wins a season the high side gains over the feature off league and the low side loses.
export const syntheticStress = ({
	leagues,
	highBoost = 0,
	overCapTeams,
	shortRosterTeams,
}: { leagues: number; highBoost?: number } & HardBreaks) => {
	const extreme: BalanceRun[] = [];
	const off: BalanceRun[] = [];
	const empty: Decisions = { drafts: [], signings: [], reSigns: [] };
	for (let seed = 1; seed <= leagues; seed++) {
		const gms = gmRowsOf();
		const boosts = Object.fromEntries(
			gms.map((gm) => [gm.tid, gm.tid % 2 === 0 ? highBoost : -highBoost]),
		);
		const breaks = { overCapTeams, shortRosterTeams };
		extreme.push({
			seed,
			gms,
			...leagueRows(seed, seed * 7, boosts, STRESS_YEARS, seed * 7 + 1, breaks),
			decisions: empty,
		});
		off.push({
			seed,
			gms,
			...leagueRows(seed, seed * 7, {}, STRESS_YEARS, seed * 7 + 2),
			decisions: empty,
		});
	}
	return { extreme, off, limits: limitsOf() };
};
