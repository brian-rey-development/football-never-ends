import {
	Table,
	LeaderCell,
	Metric,
	Panel,
	ProspectBoard,
	ScoreboardRow,
	Scoreboard,
	StatLine,
	TextLink,
	recordText,
	type BoardGame,
	type BoardSide,
	type Column,
	type RowGame,
	type StatLinePart,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { BOARD_COLUMNS } from "../CollegeProgram/boardColumns.tsx";
import {
	draftClassUrl,
	PlayerLink,
	ProgramMark,
} from "../CollegeProgram/parts.tsx";
import { ProgramLabel } from "./Parts.tsx";
import {
	isOver,
	markOf,
	nicknameOf,
	stageText,
	numberText,
	programHref,
	sentenceCase,
	tabHref,
	type BodyOf,
	type Ready,
} from "./model.ts";

type Overview = BodyOf<"overview">;
type Headline = NonNullable<Overview["headline"]>;
type Award = NonNullable<Overview["awards"]>[number];
type Board = Overview["leaders"][number];
type StatPart = Award["line"][number];
type DraftClass = NonNullable<Overview["draftClass"]>;

const text = copy.college.overview;
const shared = copy.college.common;
const league = copy.college.league;
const rankings = copy.college.rankings;
const standings = copy.college.standings;
const BEST_PREFIX = /^Best /;

const boardSide = (side: Headline["away"]): BoardSide => ({
	...markOf(side.abbrev),
	region: side.name,
	name: nicknameOf(side),
	record: [
		recordText(side.won, side.lost),
		...(side.seed === undefined ? [] : [fill(text.seed, { seed: side.seed })]),
	].join(", "),
	score: side.pts,
	href: programHref(side.abbrev),
});

const headlineGame = (headline: Headline): BoardGame => ({
	status: "final",
	sides: [boardSide(headline.away), boardSide(headline.home)],
	detail: (
		<>
			{shared.final}
			<Text tone="sub">
				{headline.championship
					? text.championship
					: (headline.label ?? fill(shared.week, { week: headline.week }))}
			</Text>
		</>
	),
});

const stripSide = (side: Headline["away"]): BoardSide => ({
	...boardSide(side),
	short: side.abbrev,
	note: [
		...(side.rank === undefined
			? []
			: [fill(copy.college.games.rankShort, { rank: side.rank })]),
		recordText(side.won, side.lost),
	].join(", "),
});

const stripGame = (game: Headline, i: number): RowGame => ({
	key: i,
	status: "final",
	detail: game.label ?? shared.final,
	sides: [stripSide(game.away), stripSide(game.home)],
});

// The latest week's best games, so the page opens on what just happened across the top of the sport
const TopGames = ({ view, games }: { view: Ready; games: Headline[] }) => (
	<ScoreboardRow
		title={fill(text.topGamesTitle, { week: games[0]!.week })}
		link={
			<TextLink href={tabHref(view.season, "scores")}>
				{text.allScores}
			</TextLink>
		}
		games={games.map(stripGame)}
	/>
);

const TOP_COLUMNS: Column<Overview["top"][number]>[] = [
	{
		key: "rank",
		label: standings.rank.label,
		align: "left",
		cell: (row) => row.rank,
	},
	{
		key: "program",
		label: standings.program,
		align: "left",
		cell: (row) => <ProgramLabel program={row} />,
	},
	{
		key: "conference",
		label: shared.conference,
		align: "left",
		cell: (row) => <Text tone="muted">{row.conference}</Text>,
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (row) => recordText(row.won, row.lost),
	},
];

const TopPanel = ({ view, body }: { view: Ready; body: Overview }) => (
	<Panel
		title={isOver(view) ? rankings.finalTitle : rankings.title}
		flush
		actions={
			<TextLink href={tabHref(view.season, "rankings")}>
				{text.allRanked}
			</TextLink>
		}
	>
		<Table
			dense
			columns={TOP_COLUMNS}
			rows={body.top}
			rowKey={(row) => row.ctid}
			empty={rankings.empty}
		/>
	</Panel>
);

const partOf = ({ value, digits, unit }: StatPart): StatLinePart => ({
	value: numberText(value, digits),
	unit,
});

const SEASON_COLUMN = "season";

const AWARD_COLUMNS: Column<Award>[] = [
	{
		key: "award",
		label: text.award,
		align: "left",
		cell: (row) => sentenceCase(row.type.replace(BEST_PREFIX, "")),
	},
	{
		key: "winner",
		label: text.winner,
		align: "left",
		cell: (row) => <strong>{row.name}</strong>,
	},
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (row) => row.pos,
	},
	{
		key: "program",
		label: standings.program,
		align: "left",
		cell: (row) => (
			<ProgramLabel program={{ ...row.program, name: row.program.abbrev }} />
		),
	},
	{
		key: SEASON_COLUMN,
		label: copy.terms.season.label,
		align: "left",
		cell: (row) => <StatLine line={row.line.map(partOf)} />,
	},
];

// A season whose player totals were not kept has no line to print beside a winner
const awardColumns = (awards: Award[]) =>
	awards.some((award) => award.line.length > 0)
		? AWARD_COLUMNS
		: AWARD_COLUMNS.filter((column) => column.key !== SEASON_COLUMN);

const AwardsPanel = ({ awards }: { awards: Award[] }) => (
	<Panel title={text.awardsTitle} flush>
		<Table
			dense
			columns={awardColumns(awards)}
			rows={awards}
			rowKey={(row) => row.type}
		/>
	</Panel>
);

type LeaderRow = Board["rows"][number];

const LeaderName = ({ row }: { row: LeaderRow }) => (
	<LeaderCell
		mark={<ProgramMark abbrev={row.program.abbrev} name={row.program.name} />}
	>
		<PlayerLink pid={row.pid} name={row.name} />
		{row.classLabel ? <Text tone="sub">{row.classLabel}</Text> : null}
	</LeaderCell>
);

const leaderColumns = (board: Board): Column<LeaderRow>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: (row) => <LeaderName row={row} />,
	},
	...board.columns.map((column, i) => ({
		key: column.label,
		label: column.label,
		tip: column.tip,
		cell: (row: LeaderRow) => {
			const value = row.values[i];
			return value === undefined ? "" : numberText(value, column.digits);
		},
	})),
];

const LeaderPanel = ({ board }: { board: Board }) => (
	<Panel title={board.title} flush>
		<Table
			dense
			columns={leaderColumns(board)}
			rows={board.rows}
			rowKey={(row) => row.pid}
			empty={text.leadersEmpty}
		/>
	</Panel>
);

// The page of the class has the sorting, so the preview is a plain list
const PREVIEW_COLUMNS = BOARD_COLUMNS.map((column) => ({
	...column,
	sortable: false,
}));

const POTENTIAL_KEY = "potentialRole";

// A potential nobody on the list has been scouted for is a column of question marks, which the full board keeps and a dashboard does not need
const previewColumns = (rows: DraftClass["rows"]) =>
	rows.some((row) => row.potentialRole)
		? PREVIEW_COLUMNS
		: PREVIEW_COLUMNS.filter((column) => column.key !== POTENTIAL_KEY);

const DraftClassPanel = ({ draftClass }: { draftClass: DraftClass }) => (
	<Panel
		title={fill(shared.draftClass, { year: draftClass.draftYear })}
		sub={text.boardMeta}
		flush
		actions={<TextLink href={draftClassUrl()}>{text.fullBoard}</TextLink>}
	>
		<ProspectBoard>
			<Table
				dense
				columns={previewColumns(draftClass.rows)}
				rows={draftClass.rows}
				rowKey={(row) => row.pid}
			/>
		</ProspectBoard>
	</Panel>
);

const figuresOf = (view: Ready, body: Overview) => {
	const [top] = body.top;
	return [
		<Metric
			key="stage"
			label={league.header.labels.stage}
			value={stageText(view)}
		/>,
		<Metric
			key="played"
			label={league.header.labels.played}
			value={numberText(view.gamesPlayed)}
		/>,
		...(top
			? [
					<Metric
						key="top"
						label={league.figures.top}
						tip={league.figures.topTip}
						value={top.name}
						rank={{
							rank: 1,
							count: view.programs,
							group: shared.units.program.many,
						}}
					/>,
				]
			: []),
	];
};

const leadOf = (view: Ready, body: Overview) => (
	<>
		{body.headline ? <Scoreboard game={headlineGame(body.headline)} /> : null}
		{body.games.length > 0 ? <TopGames view={view} games={body.games} /> : null}
	</>
);

// The ranking and the class to follow come first, and the awards and leaders beside them are what the season has produced
export const overviewParts = (view: Ready, body: Overview) => ({
	figures: figuresOf(view, body),
	lead: leadOf(view, body),
	main: (
		<>
			<TopPanel view={view} body={body} />
			{body.draftClass ? (
				<DraftClassPanel draftClass={body.draftClass} />
			) : null}
		</>
	),
	side: (
		<>
			{body.awards ? <AwardsPanel awards={body.awards} /> : null}
			{body.leaders.map((board) => (
				<LeaderPanel key={board.key} board={board} />
			))}
		</>
	),
});
