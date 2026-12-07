import { helpers as commonHelpers } from "../../../common/helpers.ts";
import type { View } from "@fne/contract";
import { Height } from "../../components/Height.tsx";
import { Weight } from "../../components/Weight.tsx";
import {
	Table,
	Panel,
	Segmented,
	StatLine,
	usePages,
	useViewState,
	type Column,
	type Option,
	Text,
} from "@fne/ui";
import { RosterComposition } from "./RosterComposition.tsx";
import { PlayerLink, Stars, standingText } from "./parts.tsx";
import { useTableSort, type SortKey } from "./useTableSort.ts";
import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";

type Page = NonNullable<
	Extract<View<"collegeProgram">, { building: false }>["page"]
>;
type Row = Page["roster"]["rows"][number];
type Unit = "all" | Row["group"];

const UNITS: Option<Unit>[] = [
	{ id: "all", label: copy.college.program.units.all },
	{ id: "offense", label: copy.college.program.units.offense },
	{ id: "defense", label: copy.college.program.units.defense },
	{ id: "special", label: copy.college.program.units.special },
];

const POSITION_ORDER = [
	"QB",
	"RB",
	"WR",
	"TE",
	"OL",
	"DL",
	"LB",
	"CB",
	"S",
	"K",
	"P",
];
const DEPTH_SPAN = 100;
const REDSHIRT_SPAN = 2;
const AWARD_SEPARATOR = ", ";

const KEYS: Record<string, SortKey<Row>> = {
	number: { value: (r) => Number(r.number), first: "asc" },
	player: { value: (r) => r.name, first: "asc" },
	pos: {
		value: (r) => POSITION_ORDER.indexOf(r.pos) * DEPTH_SPAN + r.depth,
		first: "asc",
	},
	class: {
		value: (r) =>
			(r.classYear - Number(r.redshirt)) * REDSHIRT_SPAN + Number(r.redshirt),
		first: "desc",
	},
	age: { value: (r) => r.age, first: "desc" },
	hgt: { value: (r) => r.hgt, first: "desc" },
	stars: { value: (r) => r.stars, first: "desc" },
	gp: { value: (r) => r.gp, first: "desc" },
	awards: { value: (r) => r.awards.length, first: "desc" },
	draft: { value: (r) => r.draft?.rank, first: "asc" },
};

const DraftCell = ({ draft }: { draft: Row["draft"] }) => {
	if (!draft) {
		return null;
	}
	return (
		<>
			{draft.rank === undefined
				? ""
				: fill(copy.college.program.roster.draftRank, { rank: draft.rank })}
			<Text tone="sub">{standingText(draft.standing)}</Text>
		</>
	);
};

const depthText = (row: Row) =>
	row.starter
		? copy.college.program.roster.starter
		: commonHelpers.ordinal(row.depth + 1);

const columns = (statSeason: number | undefined): Column<Row>[] => [
	{
		key: "number",
		...copy.college.program.roster.columns.number,
		align: "right",
		sortable: true,
		cell: (row) => row.number ?? "",
	},
	{
		key: "player",
		label: copy.college.program.roster.columns.player,
		align: "left",
		sortable: true,
		cell: (row) => <PlayerLink pid={row.pid} name={row.name} />,
	},
	{
		key: "pos",
		...copy.college.program.roster.columns.pos,
		align: "left",
		sortable: true,
		cell: (row) => (
			<>
				{row.pos}
				<Text tone="sub">{depthText(row)}</Text>
			</>
		),
	},
	{
		key: "class",
		label: copy.college.program.roster.columns.class,
		align: "left",
		sortable: true,
		cell: (row) => (
			<>
				{row.classLabel}
				{row.transferredFrom ? (
					<Text tone="sub">
						{fill(copy.college.program.roster.columns.transfer, {
							school: row.transferredFrom,
						})}
					</Text>
				) : null}
			</>
		),
	},
	{
		key: "line",
		label: statSeason ?? copy.college.program.roster.columns.stats.label,
		tip: copy.college.program.roster.columns.stats.tip,
		align: "left",
		cell: (row) => (row.line.length > 0 ? <StatLine line={row.line} /> : ""),
	},
	{
		key: "gp",
		...copy.college.program.roster.columns.gp,
		sortable: true,
		cell: (row) => row.gp ?? "",
	},
	{
		key: "awards",
		...copy.college.program.roster.columns.awards,
		sortable: true,
		cell: (row) =>
			row.awards.length > 0 ? (
				<span title={row.awards.join(AWARD_SEPARATOR)}>
					{row.awards.length}
				</span>
			) : (
				""
			),
	},
	{
		key: "age",
		label: copy.college.program.roster.columns.age,
		sortable: true,
		cell: (row) => row.age,
	},
	{
		key: "hgt",
		...copy.college.program.roster.columns.size,
		sortable: true,
		cell: (row) => (
			<>
				<Height inches={row.hgt} />
				<Text tone="sub">
					<Weight pounds={row.weight} />
				</Text>
			</>
		),
	},
	{
		key: "stars",
		...copy.college.program.roster.columns.recruit,
		align: "left",
		sortable: true,
		cell: (row) => <Stars count={row.stars} />,
	},
	{
		key: "draft",
		...copy.college.program.roster.columns.draft,
		align: "left",
		sortable: true,
		cell: (row) => <DraftCell draft={row.draft} />,
	},
];

const rosterTitle = (season: number | undefined) =>
	season === undefined
		? copy.college.program.roster.title
		: fill(copy.college.program.roster.seasonTitle, { season });

const inUnit = (unit: Unit) => (row: Row) =>
	unit === "all" || row.group === unit;

const PAGE_SIZE = 50;

const RosterPanel = ({ roster }: { roster: Page["roster"] }) => {
	const [unit, setUnit] = useViewState<Unit>("roster-unit", "all");
	const shown = roster.rows.filter(inUnit(unit));
	const { rows, sort } = useTableSort(
		shown,
		KEYS,
		{ key: "pos", dir: "asc" },
		"roster",
	);
	const { shown: page, pager } = usePages(rows, PAGE_SIZE, unit, "roster");
	return (
		<Panel
			title={rosterTitle(roster.season)}
			sub={countText(rows.length, copy.gameShared.units.player)}
			actions={
				<Segmented
					label={copy.college.program.unitLabel}
					items={UNITS}
					value={unit}
					onChange={setUnit}
				/>
			}
			flush
		>
			<Table
				dense
				columns={columns(roster.statSeason)}
				rows={page}
				rowKey={(row) => row.pid}
				sort={sort}
				empty={copy.college.program.roster.empty}
				hideEmptyColumns
			/>
			{pager}
		</Panel>
	);
};

export const rosterParts = (roster: Page["roster"]) => ({
	lead: <RosterComposition rows={roster.rows} />,
	main: <RosterPanel roster={roster} />,
});
