import type { View } from "@fne/contract";
import {
	Cluster,
	Table,
	FilterBar,
	ExplorerLayout,
	Panel,
	Select,
	Sparkline,
	recordText,
	UnderMark,
	usePages,
	useViewState,
	type Column,
	Text,
} from "@fne/ui";
import { copy, fill } from "../copy.ts";
import { Notice, ProgramLabel, Stars } from "./CollegeProgram/parts.tsx";
import { useTableSort, type SortKey } from "./CollegeProgram/useTableSort.ts";

type Ready = Extract<View<"collegePrograms">, { building: false }>;
type Row = Ready["rows"][number];

const ALL = "all";
const EPA_DIGITS = 2;
const text = copy.college.programs;
const shared = copy.college.common;
const league = copy.college.league.header;
const SHARE_DOMAIN = [0, 1] as const;
const EVEN_SHARE = 0.5;
const MIN_TREND_SEASONS = 2;

const share = (won: number, lost: number) =>
	won + lost === 0 ? undefined : won / (won + lost);

const KEYS: Record<string, SortKey<Row>> = {
	rank: { value: (r) => r.rank, first: "asc" },
	program: { value: (r) => r.name, first: "asc" },
	record: { value: (r) => share(r.won, r.lost), first: "desc" },
	epaPlay: { value: (r) => r.epaPlay, first: "desc" },
	coach: { value: (r) => r.coach, first: "asc" },
	prestige: { value: (r) => r.prestige, first: "desc" },
	titles: {
		value: (r) => r.nationalTitles * 1000 + r.conferenceTitles,
		first: "desc",
	},
};

const played = (row: Row) =>
	row.lastFive.filter((line) => line.won + line.lost > 0);

// Oldest season first, so the line runs forward in time
const winShares = (row: Row) =>
	played(row)
		.toReversed()
		.map((line) => line.won / (line.won + line.lost));

const LastFive = ({ row }: { row: Row }) => {
	const [latest] = played(row);
	const shares = winShares(row);
	if (!latest) {
		return null;
	}
	return (
		<Cluster>
			{shares.length >= MIN_TREND_SEASONS ? (
				<Sparkline
					values={shares}
					domain={SHARE_DOMAIN}
					reference={EVEN_SHARE}
					label={fill(text.lastFive.chartLabel, { name: row.name })}
				/>
			) : null}
			{recordText(latest.won, latest.lost)}
		</Cluster>
	);
};

const titleParts = (row: Row) =>
	[
		row.nationalTitles > 0
			? fill(text.nationalTitles, { count: row.nationalTitles })
			: "",
		row.conferenceTitles > 0
			? fill(text.conferenceTitles, { count: row.conferenceTitles })
			: "",
	].filter((part) => part !== "");

const Titles = ({ row }: { row: Row }) => {
	const [first, second] = titleParts(row);
	return (
		<>
			{first}
			{second ? <Text tone="sub">{second}</Text> : null}
		</>
	);
};

const COLUMNS: Column<Row>[] = [
	{
		key: "rank",
		label: copy.college.standings.rank.label,
		sortable: true,
		cell: (row) => row.rank ?? "",
	},
	{
		key: "program",
		label: copy.college.standings.program,
		align: "left",
		sortable: true,
		tip: text.programTip,
		cell: (row) => (
			<>
				<ProgramLabel abbrev={row.abbrev} name={row.name} />
				<UnderMark>
					{row.conference} {row.division}
				</UnderMark>
			</>
		),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		tip: text.recordTip,
		sortable: true,
		cell: (row) => (
			<>
				{recordText(row.won, row.lost)}
				<Text tone="sub">
					{fill(text.confRecord, {
						record: recordText(row.confWon, row.confLost),
					})}
				</Text>
			</>
		),
	},
	{
		key: "epaPlay",
		...text.epa,
		sortable: true,
		cell: (row) => row.epaPlay?.toFixed(EPA_DIGITS) ?? "",
	},
	{
		key: "prestige",
		...text.prestige,
		sortable: true,
		align: "left",
		cell: (row) => (
			<>
				<Stars count={row.prestigeStars} />
				<Text tone="sub">
					{fill(text.prestigeRank, { rank: row.prestigeRank })}
				</Text>
			</>
		),
	},
	{
		key: "coach",
		label: text.coach,
		align: "left",
		sortable: true,
		cell: (row) => (
			<>
				{row.coach}
				<Text tone="sub">
					{row.scheme === ""
						? fill(text.coachSince, { year: row.coachSince })
						: fill(text.coachSchemeSince, {
								scheme: row.scheme,
								year: row.coachSince,
							})}
				</Text>
			</>
		),
	},
	{
		key: "lastFive",
		...text.lastFive,
		align: "left",
		cell: (row) => <LastFive row={row} />,
	},
	{
		key: "titles",
		label: copy.terms.titles.label,
		tip: text.titlesTip,
		sortable: true,
		cell: (row) => <Titles row={row} />,
	},
];

const PAGE_SIZE = 50;

const Conferences = ({
	value,
	conferences,
	onChange,
}: {
	value: string;
	conferences: string[];
	onChange: (conference: string) => void;
}) => (
	<FilterBar>
		<Select
			aria-label={shared.conference}
			value={value}
			onChange={(e) => onChange(e.target.value)}
		>
			<option value={ALL}>{shared.allConferences}</option>
			{conferences.map((name) => (
				<option key={name} value={name}>
					{name}
				</option>
			))}
		</Select>
	</FilterBar>
);

const ProgramsBody = (view: Ready) => {
	const [conference, setConference] = useViewState("conference", ALL);
	const shown = view.rows.filter(
		(row) => conference === ALL || row.conference === conference,
	);
	const columns = view.rows.some((row) => played(row).length > 0)
		? COLUMNS
		: COLUMNS.filter((column) => column.key !== "lastFive");
	const { rows, sort } = useTableSort(
		shown,
		KEYS,
		{ key: "rank", dir: "asc" },
		"programs",
	);
	const { shown: page, pager } = usePages(
		rows,
		PAGE_SIZE,
		conference,
		"programs",
	);
	return (
		<ExplorerLayout
			header={{
				title: text.title,
				facts: [
					{
						label: league.labels.programs,
						value: view.programs,
					},
					{
						label: league.labels.conferences,
						value: view.conferences.length,
					},
				],
			}}
			filters={
				<Conferences
					value={conference}
					conferences={view.conferences}
					onChange={setConference}
				/>
			}
		>
			<Panel
				title={text.allPrograms}
				sub={fill(text.panelMeta, {
					season: view.season,
					count: rows.length,
				})}
				flush
			>
				<Table
					dense
					columns={columns}
					rows={page}
					rowKey={(row) => row.ctid}
					sort={sort}
					empty={text.empty}
				/>
				{pager}
			</Panel>
		</ExplorerLayout>
	);
};

const CollegePrograms = (props: View<"collegePrograms">) => {
	if (!props.enabled) {
		return <Notice title={text.title}>{shared.off}</Notice>;
	}
	if (props.building) {
		return <Notice title={text.title}>{shared.building}</Notice>;
	}
	return <ProgramsBody {...props} />;
};

export default CollegePrograms;
