import type { View } from "@fne/contract";
import {
	EmptyState,
	ExplorerLayout,
	FilterBar,
	Panel,
	SearchField,
	Table,
	TeamMark,
	Text,
	TextLink,
	useColumnSort,
	usePages,
	useViewState,
	type Column,
} from "@fne/ui";
import { Avatar } from "../components/domain/avatar/Avatar.tsx";
import { PersonLabel } from "../components/PersonLabel.tsx";
import { copy, fill } from "../copy.ts";
import { helpers } from "../util/helpers.ts";
import { fullName, teamUrl } from "../util/links.ts";
import { markOfInfo } from "../util/teamMark.ts";
import { useLocal } from "../util/local.ts";
import { seasonPhaseFacts } from "../util/seasonPhaseFacts.ts";
import {
	ARCHETYPE_LABEL,
	BACKGROUND_LABEL,
	OCCASION_LABEL,
	recordText,
	tenureText,
	whenLabel,
	winRate,
	winRateText,
} from "./Gm/labels.ts";
import { shortName } from "./FootballAnalytics/format.ts";

const TEXT = copy.frontOffices;
const COLUMN_TEXT = TEXT.columns;
const PAGE_SIZE = 50;
const QUOTE_LINES = 2;

type Props = View<"frontOffices">;
type Row = Props["rows"][number];

// The user's own row links to the GM history, the one record of the user's career the game keeps
const GmName = ({ row }: { row: Row }) =>
	row.user ? (
		<span>
			<TextLink href={helpers.leagueUrl(["gm_history"])}>
				{fullName(row)}
			</TextLink>
			<Text tone="sub">{TEXT.you}</Text>
		</span>
	) : (
		<span>
			<TextLink href={helpers.leagueUrl(["gm", row.eid])}>
				{fullName(row)}
			</TextLink>
			{row.background ? (
				<Text tone="sub">{BACKGROUND_LABEL[row.background]}</Text>
			) : null}
		</span>
	);

const GmCell = ({ row }: { row: Row }) => (
	<PersonLabel
		face={
			row.user ? (
				<Avatar
					kind="user"
					seed={row.user.faceSeed}
					sex={row.gender}
					frame="md"
				/>
			) : (
				<Avatar kind="staff" post="gm" person={row} frame="md" />
			)
		}
	>
		<GmName row={row} />
	</PersonLabel>
);

const TeamOwner = ({ row }: { row: Row }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<PersonLabel
			face={<TeamMark team={markOfInfo(teamInfoCache[row.tid])} size="sm" />}
		>
			<TextLink href={teamUrl("roster", row.tid)}>
				{`${row.region} ${row.name}`}
			</TextLink>
			{row.owner ? (
				<Text tone="sub" as="div">
					{fill(TEXT.ownerLine, { name: fullName(row.owner) })}
				</Text>
			) : null}
		</PersonLabel>
	);
};

// The user's GM speaks through the user's own moves, so that row has no statements to show
const QuoteCell = ({ row }: { row: Row }) => {
	const quote = row.lastQuote;
	if (row.user) {
		return null;
	}
	if (!quote) {
		return <Text tone="sub">{TEXT.noStatements}</Text>;
	}
	return (
		<>
			<Text
				tone={undefined}
				as="div"
				title={quote.text}
				clamp={QUOTE_LINES}
			>{`“${quote.text}”`}</Text>
			<Text tone="sub">
				{OCCASION_LABEL[quote.occasion]}, {whenLabel(quote.season, quote.week)}
			</Text>
		</>
	);
};

const WEEKS_PER_SEASON_KEY = 100;

// Newest statement first when sorted descending, with season outranking week
const quoteOrder = (quote: Row["lastQuote"]) =>
	quote && quote.season * WEEKS_PER_SEASON_KEY + quote.week;

const archetypeOf = (props: Props, eid: number) => {
	const found = props.hidden?.byEid[eid];
	return found && ARCHETYPE_LABEL[found.archetype];
};

const CoordinatorLine = ({
	line,
	person,
	scheme,
}: {
	line: string;
	person: NonNullable<Row["oc"] | Row["dc"]>;
	scheme: string;
}) => (
	<Text tone="sub" as="div">
		{fill(line, { name: shortName(fullName(person)), scheme })}
	</Text>
);

// The head coach over the two coordinators, as the team sits over its owner. Initials keep the table inside 1440 wide with room for longer names
const StaffCell = ({ row: { coach, oc, dc } }: { row: Row }) => (
	<>
		{coach ? (
			<TextLink href={helpers.leagueUrl(["coach", coach.eid])}>
				{fullName(coach)}
			</TextLink>
		) : null}
		{oc ? (
			<CoordinatorLine
				line={TEXT.ocLine}
				person={oc}
				scheme={copy.staffTerms.offenseShort[oc.scheme]}
			/>
		) : null}
		{dc ? (
			<CoordinatorLine
				line={TEXT.dcLine}
				person={dc}
				scheme={copy.staffTerms.defenseShort[dc.scheme]}
			/>
		) : null}
	</>
);

const sortName = (
	person: { firstName: string; lastName: string } | undefined,
) => person && `${person.lastName} ${person.firstName}`;

const PEOPLE_COLUMNS: Column<Row>[] = [
	{
		key: "gm",
		label: COLUMN_TEXT.gm,
		align: "left",
		wrap: true,
		cell: (row) => <GmCell row={row} />,
		sortValue: (row) => `${row.lastName} ${row.firstName}`,
		ascendingFirst: true,
	},
	{
		key: "team",
		label: COLUMN_TEXT.team,
		align: "left",
		cell: (row) => <TeamOwner row={row} />,
		sortValue: (row) => `${row.region} ${row.name}`,
		ascendingFirst: true,
	},
	{
		key: "staff",
		label: COLUMN_TEXT.staff,
		tip: COLUMN_TEXT.staffTip,
		align: "left",
		cell: (row) => <StaffCell row={row} />,
		sortValue: (row) => sortName(row.coach),
		ascendingFirst: true,
	},
];

const RESULT_COLUMNS: Column<Row>[] = [
	{
		key: "tenure",
		label: COLUMN_TEXT.tenure,
		align: "left",
		sortValue: (row) => row.tenureStartSeason,
		ascendingFirst: true,
		cell: (row) => (
			<>
				{row.tenureStartSeason === undefined
					? TEXT.none
					: fill(TEXT.since, { season: row.tenureStartSeason })}
				<Text tone="sub">{tenureText(row.job.seasons)}</Text>
			</>
		),
	},
	{
		key: "record",
		label: COLUMN_TEXT.recordShort,
		tip: COLUMN_TEXT.record,
		cell: (row) => (
			<>
				{recordText(row.job)}
				<Text tone="sub">{winRateText(row.job)}</Text>
			</>
		),
		sortValue: (row) => winRate(row.job),
	},
];

const QUOTE_COLUMN: Column<Row> = {
	key: "quote",
	label: COLUMN_TEXT.statement,
	align: "left",
	fill: true,
	wrap: true,
	cell: (row) => <QuoteCell row={row} />,
	sortValue: (row) => quoteOrder(row.lastQuote),
};

const columnsFor = (props: Props): Column<Row>[] => [
	...PEOPLE_COLUMNS,
	...RESULT_COLUMNS,
	...(props.godMode
		? [
				{
					key: "archetype",
					label: COLUMN_TEXT.archetype,
					align: "left" as const,
					cell: (row: Row) => archetypeOf(props, row.eid),
					sortValue: (row: Row) => archetypeOf(props, row.eid),
					ascendingFirst: true,
				},
			]
		: []),
	QUOTE_COLUMN,
];

const searchText = (row: Row) =>
	[
		fullName(row),
		`${row.region} ${row.name}`,
		...[row.coach, row.oc, row.dc, row.owner].map((p) =>
			p ? fullName(p) : "",
		),
	]
		.join(" ")
		.toLowerCase();

const matchesQuery = (row: Row, query: string) =>
	query
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean)
		.every((term) => searchText(row).includes(term));

const OfficesTable = ({ props, query }: { props: Props; query: string }) => {
	const columns = columnsFor(props);
	const matching = props.rows.filter((row) => matchesQuery(row, query));
	const { sort, rows } = useColumnSort(
		matching,
		columns,
		{ key: "team", dir: "asc" },
		"offices",
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE, query, "offices");
	return (
		<Panel
			title={TEXT.panelTitle}
			sub={fill(TEXT.count, { count: matching.length })}
			flush={matching.length > 0}
		>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(row) => row.eid}
				isSubject={(row) => row.user !== undefined}
				sort={sort}
				empty={TEXT.noMatch}
			/>
			{pager}
		</Panel>
	);
};

const FrontOffices = (props: Props) => {
	const { phase, season } = useLocal(["phase", "season"]);
	const [query, setQuery] = useViewState("query", "");
	return (
		<ExplorerLayout
			header={{ title: TEXT.title, facts: seasonPhaseFacts(season, phase) }}
			filters={
				<FilterBar
					search={
						<SearchField
							value={query}
							onChange={setQuery}
							label={TEXT.search.label}
							placeholder={TEXT.search.placeholder}
						/>
					}
				/>
			}
		>
			{props.rows.length === 0 ? (
				<Panel title={TEXT.panelTitle}>
					<EmptyState>{TEXT.empty}</EmptyState>
				</Panel>
			) : (
				<OfficesTable props={props} query={query} />
			)}
		</ExplorerLayout>
	);
};

export default FrontOffices;
