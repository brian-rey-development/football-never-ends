import { copy, fill } from "../../copy.ts";
import { getCols } from "../../util/getCols.ts";
import type { View } from "@fne/contract";

export type LeadersView = View<"leaders">;
export type Category = LeadersView["categories"][number];
export type Leader = Category["leaders"][number];

export type GroupId =
	| "passing"
	| "rushing"
	| "receiving"
	| "blocking"
	| "defense"
	| "overall";

export const GROUPS: { id: GroupId; label: string }[] = [
	{ id: "passing", label: copy.terms.passing.label },
	{ id: "rushing", label: copy.terms.rushing.label },
	{ id: "receiving", label: copy.terms.receiving.label },
	{ id: "blocking", label: copy.terms.blocking.label },
	{ id: "defense", label: copy.terms.defense.label },
	{ id: "overall", label: copy.leaders.groups.overall },
];

const GROUP_OF: Record<string, GroupId> = {
	pssYds: "passing",
	pssYdsPerAtt: "passing",
	cmpPct: "passing",
	pssTD: "passing",
	pssInt: "passing",
	qbRat: "passing",
	rusYds: "rushing",
	rusYdsPerAtt: "rushing",
	rusTD: "rushing",
	recYds: "receiving",
	recYdsPerRec: "receiving",
	recTD: "receiving",
	pbwr: "blocking",
	rbwr: "blocking",
	skAlw: "blocking",
	defTck: "defense",
	defSk: "defense",
	defInt: "defense",
	defFmbFrc: "defense",
	defFmbRec: "defense",
};

// Yards from scrimmage, scrimmage touchdowns and approximate value cross positions, so they sit together
export const groupOf = (stat: string): GroupId => GROUP_OF[stat] ?? "overall";

export const categoriesIn = (categories: Category[], group: GroupId) =>
	categories.filter((cat) => groupOf(cat.stat) === group);

export const firstGroupWithLeaders = (categories: Category[]) =>
	GROUPS.find((g) =>
		categoriesIn(categories, g.id).some((cat) => cat.leaders.length > 0),
	)?.id ?? "passing";

export const categoryTitle = (cat: Category) => {
	const col = getCols([`stat:${cat.stat}`])[0]!;
	return {
		title: cat.titleOverride ?? col.desc ?? col.title,
		abbrev: col.title,
		description: cat.titleOverride ? col.desc : undefined,
	};
};

export type Scope = number | "career" | "all";

export const scopeText = (season: Scope) =>
	season === "career"
		? copy.terms.career.label
		: season === "all"
			? copy.leaders.scope.singleSeasonsAllTime
			: fill(copy.league.shared.seasonOf, { season });

export type StatusMarks = { hof: boolean; active: boolean };

// Past seasons and all-time lists can mark Hall of Famers and active players. Active is only worth saying when someone on the list has retired, otherwise it is on every row
export const statusMarks = (
	leaders: Pick<Leader, "retiredYear">[],
	highlight: boolean,
): StatusMarks => ({
	hof: highlight,
	active: highlight && leaders.some((l) => l.retiredYear !== Infinity),
});

export const leaderNote = (
	leader: Pick<Leader, "abbrev" | "pos" | "season" | "hof" | "retiredYear">,
	marks: StatusMarks,
): string => {
	const parts = [
		leader.abbrev,
		leader.pos,
		leader.season === undefined ? undefined : String(leader.season),
		marks.hof && leader.hof ? copy.league.shared.hallOfFame : undefined,
		marks.active && leader.retiredYear === Infinity
			? copy.league.shared.active
			: undefined,
	];
	return parts.filter(Boolean).join(" · ");
};

export const leaderName = (leader: {
	firstName: string;
	firstNameShort?: string;
	lastName: string;
}) => `${leader.firstNameShort ?? leader.firstName} ${leader.lastName}`;
