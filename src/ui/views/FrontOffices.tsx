import { Avatar } from "../components/domain/avatar/Avatar.tsx";
import { fullName, teamUrl } from "../util/links.ts";
import { seasonPhaseFacts } from "../util/seasonPhaseFacts.ts";
import type { View } from "@fne/contract";
import {
	Table,
	EmptyState,
	EntityHeader,
	Meter,
	Page,
	Panel,
	StatGrid,
	TeamMark,
	useColumnSort,
	type Column,
	type StatItem,
	Text,
} from "@fne/ui";
import { copy, fill } from "../copy.ts";
import { teamAccentVars } from "@fne/ui";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { markOfInfo } from "../util/teamMark.ts";
import { PersonLabel } from "../components/PersonLabel.tsx";
import {
	ARCHETYPE_LABEL,
	BACKGROUND_LABEL,
	bestRecord,
	hiredIn,
	longestTenure,
	OCCASION_LABEL,
	recordText,
	seasonsText,
	tenureText,
	whenLabel,
	winRate,
	winRateText,
} from "./Gm/labels.ts";

const TEXT = copy.frontOffices;
const COLUMN_TEXT = TEXT.columns;
const EVEN = 0.5;

type Props = View<"frontOffices">;
type Row = Props["rows"][number];

const summary = (rows: Row[], season: number): StatItem[] => {
	const longest = longestTenure(rows);
	const best = bestRecord(rows);
	return [
		{ label: TEXT.summary.managers, value: rows.length },
		{ label: TEXT.summary.hired, value: hiredIn(rows, season) },
		{
			label: TEXT.summary.longest,
			value: longest ? seasonsText(longest.seasons) : TEXT.none,
			note: longest?.name,
		},
		{
			label: TEXT.summary.best,
			value: best ? winRateText(best.job) : TEXT.none,
			note: best ? `${best.name}, ${recordText(best.job)}` : undefined,
		},
	];
};

const RowTeam = ({ row }: { row: Row }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<PersonLabel
			face={<TeamMark team={markOfInfo(teamInfoCache[row.tid])} size="sm" />}
		>
			<a href={teamUrl("roster", row.tid)}>{`${row.region} ${row.name}`}</a>
			{row.coach ? (
				<Text tone="sub" as="div">
					{TEXT.coachLabel}{" "}
					<a href={helpers.leagueUrl(["coach", row.coach.eid])}>
						{fullName(row.coach)}
					</a>
				</Text>
			) : null}
			{row.owner ? (
				<Text tone="sub" as="div">
					{fill(TEXT.ownerLine, { name: fullName(row.owner) })}
				</Text>
			) : null}
		</PersonLabel>
	);
};

const AiGmName = ({ row }: { row: Row }) => (
	<span>
		<a href={helpers.leagueUrl(["gm", row.eid])}>{fullName(row)}</a>
		{row.background ? (
			<Text tone="sub">{BACKGROUND_LABEL[row.background]}</Text>
		) : null}
	</span>
);

// The user's own row links to the GM history, the one record of the user's career the game keeps
const UserGmName = ({ row }: { row: Row }) => (
	<span>
		<a href={helpers.leagueUrl(["gm_history"])}>{fullName(row)}</a>
		<Text tone="sub">{copy.frontOffices.you}</Text>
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
		{row.user ? <UserGmName row={row} /> : <AiGmName row={row} />}
	</PersonLabel>
);

const Quote = ({ quote }: { quote: NonNullable<Row["lastQuote"]> }) => (
	<>
		<Text tone={undefined} as="div" title={quote.text}>
			“{quote.text}”
		</Text>
		<Text tone="sub">
			{OCCASION_LABEL[quote.occasion]}, {whenLabel(quote.season, quote.week)}
		</Text>
	</>
);

// The user's GM speaks through the user's own moves, so that row has no statements to show
const QuoteCell = ({ row }: { row: Row }) => {
	if (row.user) {
		return null;
	}
	return row.lastQuote ? (
		<Quote quote={row.lastQuote} />
	) : (
		<Text tone="sub">{TEXT.noStatements}</Text>
	);
};

const archetypeOf = (props: Props, eid: number) => {
	const found = props.hidden?.byEid[eid];
	return found && ARCHETYPE_LABEL[found.archetype];
};

const WinRate = ({ row }: { row: Row }) => {
	const rate = winRate(row.job);
	if (rate === undefined) {
		return null;
	}
	return (
		<>
			<Meter
				value={rate}
				tone={row.user ? "accent" : "grey"}
				reference={EVEN}
			/>
			{winRateText(row.job)}
		</>
	);
};

const BASE_COLUMNS: Column<Row>[] = [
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
		cell: (row) => <RowTeam row={row} />,
		sortValue: (row) => `${row.region} ${row.name}`,
		ascendingFirst: true,
	},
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
		cell: (row) => recordText(row.job),
		sortValue: (row) => winRate(row.job),
	},
];

const WIN_RATE_COLUMN: Column<Row> = {
	key: "winRate",
	label: COLUMN_TEXT.winRate,
	align: "left",
	cell: (row) => <WinRate row={row} />,
	sortValue: (row) => winRate(row.job),
};

const WEEKS_PER_SEASON_KEY = 100;

// Newest statement first when sorted descending, with season outranking week
const quoteOrder = (quote: Row["lastQuote"]) =>
	quote && quote.season * WEEKS_PER_SEASON_KEY + quote.week;

const QUOTE_COLUMN: Column<Row> = {
	key: "quote",
	label: COLUMN_TEXT.statement,
	align: "left",
	wrap: true,
	cell: (row) => <QuoteCell row={row} />,
	sortValue: (row) => quoteOrder(row.lastQuote),
};

const columnsFor = (props: Props): Column<Row>[] => [
	...BASE_COLUMNS.slice(0, 2),
	...BASE_COLUMNS.slice(2),
	...(props.rows.some((row) => winRate(row.job) !== undefined)
		? [WIN_RATE_COLUMN]
		: []),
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

const OfficesTable = ({ props }: { props: Props }) => {
	const columns = columnsFor(props);
	const { sort, rows } = useColumnSort(props.rows, columns, {
		key: "team",
		dir: "asc",
	});
	return (
		<Table
			columns={columns}
			rows={rows}
			rowKey={(row) => row.eid}
			sort={sort}
		/>
	);
};

const OfficesPanel = ({ props }: { props: Props }) => (
	<Panel title={TEXT.panelTitle} flush={props.rows.length > 0}>
		{props.rows.length === 0 ? (
			<EmptyState>{TEXT.empty}</EmptyState>
		) : (
			<OfficesTable props={props} />
		)}
	</Panel>
);

const FrontOffices = (props: Props) => {
	const local = useLocal(["phase", "season", "teamInfoCache", "userTid"]);
	const colors = local.teamInfoCache[local.userTid]?.colors ?? [];
	return (
		<Page accent={teamAccentVars(colors)}>
			<EntityHeader
				title={TEXT.title}
				facts={seasonPhaseFacts(local.season, local.phase)}
				summary={<StatGrid items={summary(props.rows, local.season)} />}
			/>
			<OfficesPanel props={props} />
		</Page>
	);
};

export default FrontOffices;
