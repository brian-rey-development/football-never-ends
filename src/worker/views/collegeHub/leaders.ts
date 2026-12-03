import type {
	CollegeHonor,
	CollegeLeader,
	CollegeRoster,
	CollegeSeason,
} from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import { M, type MetricDef } from "@fne/football";
import { valueOf } from "../footballAnalytics/teamMetrics.ts";
import { classLabel } from "./classLabel.ts";
import { lookup, programOf, type ByCtid, type Teams } from "./shared.ts";
import type { LeaderBoard, LeaderColumn, LeaderPlayer } from "./types.ts";

const SHOWN = 5;

type Sums = Record<string, number>;
type Spec = {
	key: LeaderBoard["key"];
	title: string;
	category: string;
	columns: LeaderColumn[];
	values: (sums: Sums) => number[];
};

const stat = (sums: Sums, key: string) => sums[key] ?? 0;

const EPA_DIGITS = 2;

type Advanced = { def: MetricDef; plays: string; tip: string };

const EPA_PASSING: Advanced = {
	def: M.epaPerDropback,
	plays: "drb",
	tip: "Expected points added per dropback, sacks included",
};
const EPA_RUSHING: Advanced = {
	def: M.epaPerRun,
	plays: "rusPly",
	tip: "Expected points added per carry",
};
const EPA_RECEIVING: Advanced = {
	def: M.epaPerTarget,
	plays: "tgtTrk",
	tip: "Expected points added per target",
};

const advancedColumn = ({ def, tip }: Advanced): LeaderColumn => ({
	label: def.short,
	tip,
	digits: EPA_DIGITS,
});

// A leader whose plays were not tracked has no figure, so the row is one value shorter and the board can drop the column
const advancedValue = (sums: Sums, { def, plays }: Advanced) =>
	stat(sums, plays) > 0 ? [valueOf(def, sums)] : [];

const SPECS: Spec[] = [
	{
		key: "passing",
		title: "Passing leaders",
		category: "Passing Yards",
		columns: [{ label: "Yds" }, { label: "TD" }, advancedColumn(EPA_PASSING)],
		values: (s) => [
			stat(s, "pssYds"),
			stat(s, "pssTD"),
			...advancedValue(s, EPA_PASSING),
		],
	},
	{
		key: "rushing",
		title: "Rushing leaders",
		category: "Rushing Yards",
		columns: [{ label: "Yds" }, { label: "TD" }, advancedColumn(EPA_RUSHING)],
		values: (s) => [
			stat(s, "rusYds"),
			stat(s, "rusTD"),
			...advancedValue(s, EPA_RUSHING),
		],
	},
	{
		key: "receiving",
		title: "Receiving leaders",
		category: "Receiving Yards",
		columns: [{ label: "Yds" }, { label: "TD" }, advancedColumn(EPA_RECEIVING)],
		values: (s) => [
			stat(s, "recYds"),
			stat(s, "recTD"),
			...advancedValue(s, EPA_RECEIVING),
		],
	},
];

const classOf = (roster: CollegeRoster | undefined, pid: number) => {
	const index = roster?.pid.indexOf(pid) ?? -1;
	return roster && index >= 0
		? classLabel(roster.classYear[index]!, roster.redshirt[index] === 1)
		: undefined;
};

type Sources = {
	byCtid: ByCtid;
	facts: SeasonFacts | undefined;
	roster: CollegeRoster | undefined;
};

const rowOf = (
	spec: Spec,
	honor: CollegeHonor,
	{ byCtid, facts, roster }: Sources,
): LeaderPlayer => {
	const sums = facts?.players.get(honor.pid)?.stats;
	const label = classOf(roster, honor.pid);
	return {
		pid: honor.pid,
		name: honor.name,
		...(label === undefined ? {} : { classLabel: label }),
		program: programOf(byCtid, honor.ctid),
		values: sums ? spec.values(sums) : [honor.value],
	};
};

// A season whose player totals were not kept has only the figure its leader board was made from, so the other columns would stand empty
export const shownColumns = <C>(columns: C[], rows: { values: number[] }[]) =>
	rows.length === 0
		? columns
		: columns.slice(0, Math.max(...rows.map((row) => row.values.length)));

export const shapeLeaders = (
	teams: Teams,
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
	roster: CollegeRoster | undefined,
): LeaderBoard[] => {
	const sources = { byCtid: lookup(teams), facts, roster };
	const categories = new Map<string, CollegeLeader>(
		(doc.leaders ?? []).map((leader) => [leader.category, leader]),
	);
	return SPECS.map((spec) => {
		const rows = (categories.get(spec.category)?.players ?? [])
			.slice(0, SHOWN)
			.map((honor) => rowOf(spec, honor, sources));
		return {
			key: spec.key,
			title: spec.title,
			columns: shownColumns(spec.columns, rows),
			rows,
		};
	});
};
