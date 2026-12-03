import {
	StreamEid,
	boxMullerWith,
	clamp01,
	collegeCoachEid,
	shuffled,
} from "@fne/kernel";
import type {
	CoachExecutive,
	ExecutiveTenure,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { centered } from "../kernel/attributes/engine.ts";
import { executiveRng, jobRng } from "../kernel/rng.ts";
import {
	generateCoaches,
	buildCoach,
	type StaffInput,
} from "../staff/generate.ts";
import type { CollegeProgramRef } from "./collegeSource.ts";
import {
	EMPTY_MARKET,
	NEUTRAL_NEED,
	type MarketContext,
	type TeamNeed,
} from "./marketContext.ts";
import {
	deletable,
	neverWorked,
	POOL_MAX,
	POOL_MIN,
	poolOf,
	inPool,
} from "./pool.ts";
import { HIRED_RAPPORT } from "./rapport.ts";
import { reputationOf } from "./reputation.ts";

// Coaches without a team who are worth a call, a league starts with this many coordinators and college names waiting
export const FOUNDING_POOL_SIZE = 12;

export type CoachHiring = {
	// New people, written with add
	created: CoachExecutive[];
	// People already in the store who take a job, written with put
	moved: CoachExecutive[];
	// People nobody ever employed who left the pool, deleted
	removed: number[];
};

// Each vacancy sees this many new coordinators besides the pool, so a thin pool still has a choice
const FRESH_PER_VACANCY = 2;
// A proven record at its best, with an owner at his most ambitious, moves a candidate's score by this much, about a third of the spread of reputations
const AMBITION_FIT = 0.5;
// A roster as young as it gets makes a teacher this much more attractive
const TEACHER_FIT = 0.08;
// The NFL's average roster is about 26, and below that a team is building
const YOUNG_AGE = 26;
const YOUNG_SPAN = 1.5;
// Front offices disagree about candidates by about a tenth of the spread of reputations
const NOISE_SD = 0.05;

type Source = "pool" | "fresh" | "college";

type Entry = {
	coach: CoachExecutive;
	source: Source;
	reputation: number;
	recordScore: number;
	program?: CollegeProgramRef;
};

const youngness = (meanAge: number | undefined) =>
	meanAge === undefined ? 0 : clamp01((YOUNG_AGE - meanAge) / YOUNG_SPAN);

const fitOf = (entry: Entry, need: TeamNeed) =>
	AMBITION_FIT * centered(need.ambition) * centered(entry.recordScore) +
	(entry.coach.archetype === "teacher"
		? TEACHER_FIT * youngness(need.meanAge)
		: 0);

const entryOf = (
	coach: CoachExecutive,
	source: Source,
	input: StaffInput,
	context: MarketContext,
	program?: CollegeProgramRef,
): Entry => ({
	coach,
	source,
	...(program === undefined ? {} : { program }),
	...reputationOf(
		coach,
		context.seasons.get(coach.eid) ?? [],
		input.at.season,
		input.seed,
	),
});

const collegeCandidate = (
	input: StaffInput,
	program: CollegeProgramRef,
): CoachExecutive => {
	const synthetic = collegeCoachEid(program.ctid, program.startSeason);
	const archetype =
		executiveRng(input.seed, synthetic, "archetype")() < 0.5
			? "teacher"
			: "motivator";
	const built = buildCoach(
		{ ...input, taken: new Set(input.taken), founding: false },
		undefined,
		synthetic,
		archetype,
	);
	return {
		...built,
		background: "collegeHeadCoach",
		collegeStints: [
			{
				ctid: program.ctid,
				program: program.program,
				startSeason: program.startSeason,
				won: program.won,
				lost: program.lost,
			},
		],
	};
};

// A team does not take back the coach it just let go
const justLeft = (coach: CoachExecutive, tid: number, at: TenureMark) =>
	coach.tenures.some(
		(t) => t.tid === tid && t.end !== undefined && t.end.season === at.season,
	);

const bestFor = (
	tid: number,
	available: readonly Entry[],
	need: TeamNeed,
	at: TenureMark,
	rng: () => number,
) => {
	let best: Entry | undefined;
	let bestScore = -Infinity;
	for (const entry of available) {
		if (justLeft(entry.coach, tid, at)) {
			continue;
		}
		const score =
			entry.reputation + fitOf(entry, need) + boxMullerWith(rng, 0, NOISE_SD);
		if (score > bestScore) {
			best = entry;
			bestScore = score;
		}
	}
	return best;
};

// Vacancies pick in a seeded order that changes every year, so no team always gets the first choice
const assign = (
	input: StaffInput,
	tids: readonly number[],
	entries: readonly Entry[],
	context: MarketContext,
) => {
	const order = shuffled(
		tids,
		jobRng(input.seed, StreamEid.coachOrder, input.at.season),
	);
	const rng = jobRng(input.seed, StreamEid.coachPick, input.at.season);
	const available = new Set(entries);
	const picks = new Map<number, Entry>();
	for (const tid of order) {
		const need = context.teams.get(tid) ?? NEUTRAL_NEED;
		const best = bestFor(tid, [...available], need, input.at, rng);
		if (best) {
			picks.set(tid, best);
			available.delete(best);
		}
	}
	return picks;
};

export const hireTenure = (tid: number, at: TenureMark): ExecutiveTenure => ({
	tid,
	start: at,
	reviewedFrom: at.season,
	rapport: HIRED_RAPPORT,
});

const splitName = (full: string) => {
	const [first = full, ...rest] = full.split(" ");
	return { firstName: first, lastName: rest.join(" ") };
};

const fromCollege = (
	entry: Entry,
	eid: number,
	tenure: ExecutiveTenure,
	input: StaffInput,
): CoachExecutive => {
	const program = entry.program!;
	return {
		...entry.coach,
		...splitName(program.coach),
		eid,
		gender: input.leagueGender === "female" ? "female" : "male",
		collegeStints: entry.coach.collegeStints.map((stint) => ({
			...stint,
			endSeason: input.at.season,
		})),
		tenures: [tenure],
	};
};

const freshNeeded = (vacancies: number, poolSize: number) =>
	vacancies === 0
		? Math.max(0, POOL_MIN - poolSize)
		: Math.max(FRESH_PER_VACANCY * vacancies, POOL_MIN + vacancies - poolSize);

const freshCoaches = (
	input: StaffInput,
	count: number,
	coaches: readonly CoachExecutive[],
) =>
	count === 0
		? []
		: generateCoaches(
				input,
				Array.from({ length: count }, () => undefined),
				coaches,
				input.at.season,
			);

// The pool is cut back to POOL_MAX from the bottom, and only people nobody ever employed can go
const dropsFrom = (remaining: readonly Entry[]) => {
	const excess = remaining.length - POOL_MAX;
	if (excess <= 0) {
		return new Set<number>();
	}
	return new Set(
		remaining
			.filter((entry) => deletable(entry.coach))
			.toSorted(
				(a, b) => a.reputation - b.reputation || a.coach.eid - b.coach.eid,
			)
			.slice(0, excess)
			.map((entry) => entry.coach.eid),
	);
};

type MarketEntries = ReturnType<typeof entryOf>[];

const buildEntries = (
	input: StaffInput,
	tids: readonly number[],
	coaches: readonly CoachExecutive[],
	context: MarketContext,
	pool: readonly CoachExecutive[],
) => {
	const fresh = freshCoaches(
		input,
		freshNeeded(tids.length, pool.length),
		coaches,
	);
	const college = context.college.map((program) =>
		entryOf(
			collegeCandidate(input, program),
			"college",
			input,
			context,
			program,
		),
	);
	const entries: MarketEntries = [
		...pool.map((c) => entryOf(c, "pool", input, context)),
		...fresh.map((c) => entryOf(c, "fresh", input, context)),
		...college,
	];
	return { fresh, entries };
};

const applyPicks = (
	input: StaffInput,
	picks: ReturnType<typeof assign>,
	firstNewEid: number,
) => {
	let nextEid = firstNewEid;
	const created: CoachExecutive[] = [];
	const moved: CoachExecutive[] = [];
	for (const [tid, entry] of [...picks].toSorted((a, b) => a[0] - b[0])) {
		const tenure = hireTenure(tid, input.at);
		if (entry.source === "pool") {
			moved.push({ ...entry.coach, tenures: [...entry.coach.tenures, tenure] });
		} else if (entry.source === "fresh") {
			created.push({ ...entry.coach, tenures: [tenure] });
		} else {
			created.push(fromCollege(entry, nextEid++, tenure, input));
		}
	}
	return { created, moved };
};

const marketHiring = (
	input: StaffInput,
	tids: readonly number[],
	coaches: readonly CoachExecutive[],
	context: MarketContext,
): CoachHiring => {
	const season = input.at.season;
	const pool = poolOf(coaches, season);
	const { fresh, entries } = buildEntries(input, tids, coaches, context, pool);
	const picks = assign(input, tids, entries, context);
	const picked = new Set(picks.values());
	const { created, moved } = applyPicks(
		input,
		picks,
		input.firstEid + fresh.length,
	);
	const waiting = entries.filter(
		(entry) => entry.source !== "college" && !picked.has(entry),
	);
	const dropped = dropsFrom(waiting);
	created.push(
		...waiting
			.filter((e) => e.source === "fresh" && !dropped.has(e.coach.eid))
			.map((e) => e.coach),
	);
	const stale = coaches.filter((c) => neverWorked(c) && !inPool(c, season));
	return {
		created,
		moved,
		removed: [
			...stale.map((c) => c.eid),
			...pool.filter((c) => dropped.has(c.eid)).map((c) => c.eid),
		],
	};
};

// Fills each vacancy from the pool, the new coordinators and the top college programs, and keeps the pool between POOL_MIN and POOL_MAX. The founding league gets only new coaches and its pool.
export const fillCoachVacancies = (
	input: StaffInput,
	tids: readonly number[],
	coaches: readonly CoachExecutive[],
	context: MarketContext = EMPTY_MARKET,
): CoachHiring => {
	if (input.founding) {
		const pool = Array.from({ length: FOUNDING_POOL_SIZE }, () => undefined);
		return {
			created: generateCoaches(input, [...tids, ...pool], coaches),
			moved: [],
			removed: [],
		};
	}
	return marketHiring(input, tids, coaches, context);
};
