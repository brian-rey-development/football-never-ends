import { PHASE } from "../../../../common/constants.ts";
import type {
	CoachExecutive,
	Executive,
	ExecutiveTenure,
	TenureEndReason,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { serializeExecutiveWrite } from "../kernel/executiveWrites.ts";
import { isActiveAiTeam } from "../kernel/teams.ts";
import { markNow } from "../kernel/store.ts";
import { jobRng } from "../kernel/rng.ts";
import { isCoach, isGm, isOwner } from "../kernel/roles.ts";
import { reconcileStaff } from "./reconcileStaff.ts";
import type { CoachDeparture } from "./news.ts";
import {
	arrivalGroups,
	DEFAULT_RAPPORT,
	fitShareOf,
	nextRapport,
} from "./rapport.ts";
import {
	coordinatorRetirements,
	decideCoachExits,
	type CoachOutcome,
	type CoachReview,
} from "./review.ts";
import { ATTRIBUTE_CENTER } from "../kernel/attributes/engine.ts";
import type { ReviewSeason } from "../owner/jobSecurity.ts";
import { openTenureOf, openTenureOn } from "../kernel/tenure.ts";

export type JudgedSeasons = (
	tenure: ExecutiveTenure,
	from: number,
) => Promise<ReviewSeason[]>;

type Employed = { coach: CoachExecutive; tenure: ExecutiveTenure };

type Judged = Employed & {
	seasons: ReviewSeason[];
	rapport: number;
};

const employedCoaches = (people: readonly Executive[]): Employed[] =>
	people.filter(isCoach).flatMap((coach) => {
		const tenure = openTenureOf(coach);
		return tenure ? [{ coach, tenure }] : [];
	});

const winPctOf = (seasons: readonly ReviewSeason[]) => {
	const last = seasons.at(-1);
	const games = last ? last.won + last.lost + last.tied : 0;
	return last && games > 0 ? (last.won + last.tied / 2) / games : undefined;
};

// A season and the arrivals on the team move the rapport before the owner judges, so a falling out this year counts this year
const judgedOf = async (
	{ coach, tenure }: Employed,
	judgedSeasons: JudgedSeasons,
): Promise<Judged> => {
	const season = g.get("season");
	const seasons = await judgedSeasons(tenure, tenure.reviewedFrom ?? season);
	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		tenure.tid,
	);
	const evidence = {
		winPct: winPctOf(seasons),
		fitShare: fitShareOf(
			coach.scheme,
			arrivalGroups(players, tenure.tid, season),
		),
	};
	return {
		coach,
		tenure,
		seasons,
		rapport: nextRapport(tenure.rapport ?? DEFAULT_RAPPORT, evidence),
	};
};

// A GM who took the job after the playoffs is new, so his coach may be on the way out
const newGmTids = (people: readonly Executive[], at: TenureMark) =>
	new Set(
		people
			.filter(isGm)
			.flatMap((gm) => gm.tenures)
			.filter(
				(t) =>
					t.end === undefined &&
					t.start.season === at.season &&
					t.start.phase > PHASE.PLAYOFFS,
			)
			.map((t) => t.tid),
	);

const patienceOf = (people: readonly Executive[], tid: number) =>
	people.filter(isOwner).find((o) => openTenureOn(o, tid) !== undefined)?.traits
		.patience ?? ATTRIBUTE_CENTER;

const reviewOf = (
	judged: Judged,
	people: readonly Executive[],
	newGms: ReadonlySet<number>,
	at: TenureMark,
): CoachReview => {
	const rng = jobRng(g.get("scoutingSeed"), judged.coach.eid, at.season);
	return {
		eid: judged.coach.eid,
		age: at.season - judged.coach.born.year,
		seasons: judged.seasons,
		fireRoll: rng(),
		retireRoll: rng(),
		patience: patienceOf(people, judged.tenure.tid),
		rapport: judged.rapport,
		newGm: newGms.has(judged.tenure.tid),
	};
};

const closed = (
	{ coach, tenure }: Employed,
	at: TenureMark,
	endReason: TenureEndReason,
): CoachExecutive => ({
	...coach,
	tenures: coach.tenures.map((t) =>
		t === tenure
			? {
					tid: t.tid,
					start: t.start,
					end: at,
					endReason,
					...(t.reviewedFrom === undefined
						? {}
						: { reviewedFrom: t.reviewedFrom }),
					...(t.rapport === undefined ? {} : { rapport: t.rapport }),
				}
			: t,
	),
});

const stayed = (
	{ coach, tenure, rapport }: Judged,
	pressure: number | undefined,
	season: number,
): CoachExecutive => ({
	...coach,
	tenures: coach.tenures.map((t) =>
		t === tenure
			? {
					...t,
					rapport,
					...(pressure === undefined ? {} : { pressure }),
					reviewedFrom: t.reviewedFrom ?? season,
				}
			: t,
	),
});

type CoachReviewChanges = {
	changed: CoachExecutive[];
	exits: Map<number, TenureEndReason>;
};

// Only an AI team's coach is judged, the user decides about his own. Every coach's rapport moves though, since it also shapes how the user's coach and GM get along.
const reviewChanges = (
	judged: readonly Judged[],
	outcome: CoachOutcome,
	aiTids: ReadonlySet<number>,
	at: TenureMark,
): CoachReviewChanges => {
	const changed = judged.map((entry) => {
		const reason = outcome.exits.get(entry.coach.eid);
		return reason
			? closed(entry, at, reason)
			: stayed(
					entry,
					aiTids.has(entry.tenure.tid)
						? outcome.pressure.get(entry.coach.eid)
						: undefined,
					at.season,
				);
	});
	return { changed, exits: new Map(outcome.exits) };
};

const aiTidsNow = async () => {
	const league = { userTids: g.get("userTids"), spectator: g.get("spectator") };
	return new Set(
		(await idb.cache.teams.getAll())
			.filter((t) => isActiveAiTeam(t, league))
			.map((t) => t.tid),
	);
};

const successorsOf = (
	people: readonly Executive[],
	at: TenureMark,
): Map<number, CoachExecutive> =>
	new Map(
		people.filter(isCoach).flatMap((coach) => {
			const open = openTenureOf(coach);
			return open &&
				open.start.season === at.season &&
				open.start.phase === at.phase
				? [[open.tid, coach] as const]
				: [];
		}),
	);

const departuresOf = (
	before: readonly Employed[],
	exits: ReadonlyMap<number, TenureEndReason>,
	after: readonly Executive[],
	at: TenureMark,
): CoachDeparture[] => {
	const successors = successorsOf(after, at);
	return before.flatMap(({ coach, tenure }) => {
		const reason = exits.get(coach.eid);
		return reason
			? [
					{
						coach,
						tid: tenure.tid,
						reason,
						successor: successors.get(tenure.tid),
					},
				]
			: [];
	});
};

// Runs once after the GM review, on its own write, so a team's new GM and its coach decision fall at the same mark
export const runCoachReview = (
	judgedSeasons: JudgedSeasons,
): Promise<CoachDeparture[]> =>
	serializeExecutiveWrite(async () => {
		const at = await markNow();
		const people = await idb.cache.executives.getAll();
		const employed = employedCoaches(people);
		const aiTids = await aiTidsNow();
		const judged: Judged[] = [];
		for (const entry of employed) {
			judged.push(await judgedOf(entry, judgedSeasons));
		}
		const newGms = newGmTids(people, at);
		const reviews = judged
			.filter((entry) => aiTids.has(entry.tenure.tid))
			.map((entry) => reviewOf(entry, people, newGms, at));
		const { changed, exits } = reviewChanges(
			judged,
			decideCoachExits(reviews),
			aiTids,
			at,
		);
		const written = [
			...changed,
			...coordinatorRetirements(people, at, g.get("scoutingSeed")),
		];
		if (written.length > 0) {
			await idb.cache.executives.putAll(written);
		}
		await reconcileStaff(at, { refreshPool: true });
		return departuresOf(
			employed,
			exits,
			await idb.cache.executives.getAll(),
			at,
		);
	});
