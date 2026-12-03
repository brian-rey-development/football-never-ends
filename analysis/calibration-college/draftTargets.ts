import { tryCorrelation, trySpearman } from "./rank.ts";
import { DRAFT_SEASONS, OUTCOME_SEASONS, PRIOR_DECADE } from "./windows.ts";
import { canonicalCollege, isTopTier } from "./topTier.ts";

export type Pick = {
	season: number;
	round: number;
	pick: number;
	position: string;
	college: string;
	age: number | null;
	careerValue: number | null;
	seasonsStarted: number | null;
};

export type Rookie = { rookieSeason: number; drafted: boolean };

type SeasonWindow = { first: number; last: number };
export type Windows = {
	draft: SeasonWindow;
	outcome: SeasonWindow;
	prior: SeasonWindow;
};

type AgeBucket = "21" | "22" | "23" | "24plus";
type MixGroup = "passGame" | "frontSeven" | "secondary";

export type DraftTargets = {
	picksPerDraft: number;
	ageShare: Record<AgeBucket, number>;
	concentration: { top10: number; top25: number; top50: number };
	decadePersistence: number | null;
	positionMixPersistence: Record<MixGroup, number | null> & {
		programs: number;
	};
	outsideTopTierShare: number;
	orderVsCareer: {
		all: number | null;
		byPosition: Record<string, number | null>;
	};
	outcomesByRound: {
		round: number;
		n: number;
		startedThree: number;
		neverStarted: number;
	}[];
	undraftedRookiesPerYear: number;
};

const DEFAULT_WINDOWS: Windows = {
	draft: DRAFT_SEASONS,
	outcome: OUTCOME_SEASONS,
	prior: PRIOR_DECADE,
};
const YOUNGEST_BUCKET = 21;
const OLDEST_BUCKET = 24;
const MIN_PROGRAM_PICKS = 30;
const MIN_POSITION_PICKS = 60;
const STARTER_SEASONS = 3;
const MIX_GROUPS: Record<MixGroup, ReadonlySet<string>> = {
	passGame: new Set(["QB", "WR", "TE"]),
	frontSeven: new Set(["DE", "DT", "NT", "DL", "LB", "OLB", "ILB"]),
	secondary: new Set(["DB", "CB", "S", "FS", "SS"]),
};

const within = (season: number, w: SeasonWindow) =>
	season >= w.first && season <= w.last;

const seasonsIn = (w: SeasonWindow) => w.last - w.first + 1;

const share = (count: number, total: number) =>
	total === 0 ? 0 : count / total;

const countBy = <T>(items: readonly T[], key: (item: T) => string) => {
	const counts = new Map<string, number>();
	for (const item of items) {
		counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
	}
	return counts;
};

const ageBucket = (age: number): AgeBucket => {
	if (age <= YOUNGEST_BUCKET) {
		return "21";
	}
	return age >= OLDEST_BUCKET ? "24plus" : (String(age) as AgeBucket);
};

const ageShare = (picks: readonly Pick[]): Record<AgeBucket, number> => {
	const ages = picks.flatMap((p) => (p.age === null ? [] : [p.age]));
	const counts = countBy(ages, ageBucket);
	const of = (bucket: AgeBucket) => share(counts.get(bucket) ?? 0, ages.length);
	return {
		"21": of("21"),
		"22": of("22"),
		"23": of("23"),
		"24plus": of("24plus"),
	};
};

const byCollege = (picks: readonly Pick[]) =>
	countBy(
		picks.filter((p) => p.college.trim() !== ""),
		(p) => canonicalCollege(p.college),
	);

const concentration = (picks: readonly Pick[]) => {
	const counts = [...byCollege(picks).values()].sort((a, b) => b - a);
	const total = counts.reduce((sum, n) => sum + n, 0);
	const top = (k: number) =>
		share(
			counts.slice(0, k).reduce((sum, n) => sum + n, 0),
			total,
		);
	return { top10: top(10), top25: top(25), top50: top(50) };
};

const decadePersistence = (prior: readonly Pick[], recent: readonly Pick[]) => {
	const before = byCollege(prior);
	const after = byCollege(recent);
	const colleges = [...new Set([...before.keys(), ...after.keys()])];
	return tryCorrelation(
		colleges.map((c) => before.get(c) ?? 0),
		colleges.map((c) => after.get(c) ?? 0),
	);
};

const groupShare = (picks: readonly Pick[], group: ReadonlySet<string>) => {
	const all = byCollege(picks);
	const inGroup = byCollege(picks.filter((p) => group.has(p.position)));
	return (college: string) =>
		share(inGroup.get(college) ?? 0, all.get(college) ?? 0);
};

const positionMixPersistence = (
	prior: readonly Pick[],
	recent: readonly Pick[],
): DraftTargets["positionMixPersistence"] => {
	const before = byCollege(prior);
	const after = byCollege(recent);
	const programs = [...before.keys()].filter(
		(c) =>
			(before.get(c) ?? 0) >= MIN_PROGRAM_PICKS &&
			(after.get(c) ?? 0) >= MIN_PROGRAM_PICKS,
	);
	const persistence = (group: ReadonlySet<string>) =>
		programs.length === 0
			? null
			: tryCorrelation(
					programs.map(groupShare(prior, group)),
					programs.map(groupShare(recent, group)),
				);
	return {
		programs: programs.length,
		passGame: persistence(MIX_GROUPS.passGame),
		frontSeven: persistence(MIX_GROUPS.frontSeven),
		secondary: persistence(MIX_GROUPS.secondary),
	};
};

const outsideTopTierShare = (picks: readonly Pick[]) => {
	const named = picks.filter((p) => p.college.trim() !== "");
	return share(named.filter((p) => !isTopTier(p.college)).length, named.length);
};

const orderCorrelation = (picks: readonly Pick[]) => {
	const valued = picks.filter((p) => p.careerValue !== null);
	return trySpearman(
		valued.map((p) => -p.pick),
		valued.map((p) => p.careerValue ?? 0),
	);
};

const orderVsCareer = (
	picks: readonly Pick[],
): DraftTargets["orderVsCareer"] => {
	const positions = [...countBy(picks, (p) => p.position)]
		.filter(([, n]) => n >= MIN_POSITION_PICKS)
		.map(([position]) => position)
		.sort();
	return {
		all: orderCorrelation(picks),
		byPosition: Object.fromEntries(
			positions.map((position) => [
				position,
				orderCorrelation(picks.filter((p) => p.position === position)),
			]),
		),
	};
};

const outcomesByRound = (picks: readonly Pick[]) => {
	const known = picks.filter((p) => p.seasonsStarted !== null);
	const rounds = [...new Set(known.map((p) => p.round))].sort((a, b) => a - b);
	return rounds.map((round) => {
		const started = known
			.filter((p) => p.round === round)
			.map((p) => p.seasonsStarted ?? 0);
		return {
			round,
			n: started.length,
			startedThree: share(
				started.filter((s) => s >= STARTER_SEASONS).length,
				started.length,
			),
			neverStarted: share(
				started.filter((s) => s === 0).length,
				started.length,
			),
		};
	});
};

const undraftedRookiesPerYear = (
	rookies: readonly Rookie[],
	w: SeasonWindow,
) => {
	const inWindow = rookies.filter((r) => within(r.rookieSeason, w));
	const seasons = new Set(inWindow.map((r) => r.rookieSeason)).size;
	return share(inWindow.filter((r) => !r.drafted).length, seasons);
};

export const draftTargets = (
	picks: readonly Pick[],
	rookies: readonly Rookie[],
	windows: Windows = DEFAULT_WINDOWS,
): DraftTargets => {
	const recent = picks.filter((p) => within(p.season, windows.draft));
	const prior = picks.filter((p) => within(p.season, windows.prior));
	const outcome = picks.filter((p) => within(p.season, windows.outcome));
	return {
		picksPerDraft: recent.length / seasonsIn(windows.draft),
		ageShare: ageShare(recent),
		concentration: concentration(recent),
		decadePersistence: decadePersistence(prior, recent),
		positionMixPersistence: positionMixPersistence(prior, recent),
		outsideTopTierShare: outsideTopTierShare(recent),
		orderVsCareer: orderVsCareer(outcome),
		outcomesByRound: outcomesByRound(outcome),
		undraftedRookiesPerYear: undraftedRookiesPerYear(rookies, windows.draft),
	};
};
