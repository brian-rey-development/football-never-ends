import { teamUrl } from "../../util/links.ts";
import type { ReactNode } from "react";
import { isGame, type ScheduleEvent, type ScheduleRow } from "@fne/football";
import {
	Table,
	EmptyState,
	Meter,
	Panel,
	Segmented,
	TeamLabel,
	Text,
	TextButton,
	useViewState,
	type Column,
	type RowGroup,
} from "@fne/ui";
import {
	boxScoreUrl,
	lineText,
	percentText,
	recordText,
	scoreText,
} from "./format.ts";
import { OutcomeLetter } from "./Outcome.tsx";
import type { TeamInfo } from "../../util/teamMark.ts";
import { copy, fill } from "../../copy.ts";

type Filter = "all" | "upcoming" | "completed";

const FILTERS: { id: Filter; label: string }[] = [
	{ id: "all", label: copy.schedule.table.filters.all },
	{ id: "upcoming", label: copy.schedule.table.filters.upcoming },
	{ id: "completed", label: copy.schedule.table.filters.completed },
];

const EVENT_NAME: Record<ScheduleEvent["kind"], string> = {
	tradeDeadline: copy.schedule.table.events.tradeDeadline,
	allStar: copy.schedule.table.events.allStar,
};

const REGULAR: RowGroup = {
	key: "regular",
	label: copy.terms.regularSeason.label,
};
const PLAYOFFS: RowGroup = {
	key: "playoffs",
	label: copy.terms.playoffs.label,
};

type Context = {
	tid: number;
	teams: readonly TeamInfo[];
	onSimTo?: (gid: number) => void;
};

const isDone = (row: ScheduleRow) =>
	isGame(row) ? row.result !== undefined : row.completed;

const keep = (row: ScheduleRow, filter: Filter) =>
	filter === "all" || (filter === "completed") === isDone(row);

const Opponent = ({ row, ctx }: { row: ScheduleRow; ctx: Context }) => {
	if (!isGame(row)) {
		return <Text tone="muted">{EVENT_NAME[row.kind]}</Text>;
	}
	const opp = ctx.teams[row.oppTid];
	return opp ? (
		<TeamLabel
			team={{ ...opp, color: opp.colors?.[0] }}
			name={`${opp.region} ${opp.name}`}
			href={teamUrl("roster", row.oppTid)}
		/>
	) : (
		copy.schedule.matchup.tbd
	);
};

const Result = ({
	row,
	ctx,
}: {
	row: ScheduleRow;
	ctx: Context;
}): ReactNode => {
	if (!isGame(row)) {
		return !row.completed && ctx.onSimTo ? (
			<TextButton onClick={() => ctx.onSimTo?.(row.gid)}>
				{copy.schedule.table.simToDeadline}
			</TextButton>
		) : null;
	}
	return row.result ? (
		<a href={boxScoreUrl(ctx.tid, row)}>
			<OutcomeLetter outcome={row.result.outcome} />{" "}
			{scoreText(row.result.pts, row.result.oppPts)}
		</a>
	) : null;
};

const WinProbability = ({ row }: { row: ScheduleRow }) =>
	isGame(row) && !row.result && row.winProb !== undefined ? (
		<>
			<Meter value={row.winProb} tone="accent" />
			{percentText(row.winProb)}
		</>
	) : null;

const columns = (ctx: Context): Column<ScheduleRow>[] => [
	{
		key: "week",
		label: copy.schedule.table.week,
		align: "left",
		cell: (row) => (isGame(row) ? row.week : null),
	},
	{
		key: "site",
		label: copy.schedule.table.site,
		align: "left",
		cell: (row) =>
			isGame(row) ? (
				<Text tone="muted">
					{row.home ? copy.gameShared.vs : copy.gameShared.at}
				</Text>
			) : null,
	},
	{
		key: "opp",
		label: copy.terms.opponent.label,
		align: "left",
		cell: (row) => <Opponent row={row} ctx={ctx} />,
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (row) =>
			isGame(row) && row.oppRecord ? recordText(row.oppRecord) : null,
	},
	{
		key: "line",
		label: copy.schedule.table.line,
		tip: copy.schedule.table.lineTip,
		cell: (row) =>
			isGame(row) && row.line !== undefined ? lineText(row.line) : null,
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		cell: (row) => <Result row={row} ctx={ctx} />,
	},
	{
		key: "winProbability",
		label: copy.schedule.table.winProbability,
		tip: copy.schedule.matchup.oddsTip,
		align: "left",
		cell: (row) => <WinProbability row={row} />,
	},
];

const groupOf = (row: ScheduleRow) =>
	isGame(row) && row.playoffs ? PLAYOFFS : REGULAR;

const isUpcoming = (row: ScheduleRow) =>
	isGame(row) && row.result === undefined;

export const ScheduleTable = ({
	rows,
	selectedGid,
	onSelect,
	...ctx
}: Context & {
	rows: readonly ScheduleRow[];
	selectedGid: number | undefined;
	onSelect: (gid: number) => void;
}) => {
	const [filter, setFilter] = useViewState<Filter>("filter", "all");
	if (rows.length === 0) {
		return (
			<Panel title={copy.schedule.table.title}>
				<EmptyState>{copy.schedule.table.empty}</EmptyState>
			</Panel>
		);
	}
	return (
		<Panel
			title={copy.schedule.table.title}
			sub={fill(copy.schedule.table.count, { count: rows.length })}
			flush
			actions={
				<Segmented
					label={copy.schedule.table.gamesShown}
					items={FILTERS}
					value={filter}
					onChange={setFilter}
				/>
			}
		>
			<Table
				columns={columns(ctx)}
				rows={rows.filter((row) => keep(row, filter))}
				rowKey={(row) => `${row.kind}-${row.gid}`}
				groupOf={groupOf}
				selection={{
					isSelected: (row) => row.gid === selectedGid,
					onSelect: (row) => onSelect(row.gid),
					canSelect: isUpcoming,
				}}
				empty={copy.schedule.table.noMatch}
			/>
		</Panel>
	);
};
