import type { View } from "@fne/contract";
import { copy, fill } from "../../copy.ts";
import {
	Table,
	OUTCOME_CLASS,
	Panel,
	recordText,
	scoreText,
	type Column,
	Text,
} from "@fne/ui";
import { noGamesText, ProgramLabel } from "./parts.tsx";

type Page = NonNullable<
	Extract<View<"collegeProgram">, { building: false }>["page"]
>;
type Played = Page["schedule"]["games"][number];
type Upcoming = Page["schedule"]["upcoming"][number];
type Where = Played["where"];

const SCHEDULE = copy.college.program.schedule;

const WHERE_TEXT: Record<Where, string> = {
	vs: SCHEDULE.vs,
	at: SCHEDULE.at,
	neutral: SCHEDULE.neutral,
};

const siteColumn = <Row extends { where: Where }>(): Column<Row> => ({
	key: "site",
	label: SCHEDULE.site,
	align: "left",
	cell: (row) => <Text tone="muted">{WHERE_TEXT[row.where]}</Text>,
});

const opponentColumn = <
	Row extends {
		opponent: { abbrev: string; name: string; rank?: number | undefined };
	},
>(): Column<Row> => ({
	key: "opponent",
	label: copy.terms.opponent.label,
	align: "left",
	cell: ({ opponent }) => (
		<>
			{opponent.rank === undefined ? null : (
				<Text tone="muted">#{opponent.rank} </Text>
			)}
			<ProgramLabel abbrev={opponent.abbrev} name={opponent.name} />
		</>
	),
});

const weekColumn = <Row extends { week: number }>(): Column<Row> => ({
	key: "week",
	label: copy.terms.week.label,
	align: "left",
	cell: (row) => row.week,
});

const PLAYED_COLUMNS: Column<Played>[] = [
	weekColumn<Played>(),
	siteColumn(),
	opponentColumn(),
	{
		key: "result",
		...SCHEDULE.result,
		align: "left",
		cell: (row) => (
			<span className={OUTCOME_CLASS[row.won ? "win" : "loss"]}>
				{row.won ? SCHEDULE.won : SCHEDULE.lost}{" "}
				{scoreText(row.pts, row.oppPts)}
			</span>
		),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (row) => recordText(row.after.won, row.after.lost),
	},
	{ key: "kind", label: SCHEDULE.game, align: "left", cell: (row) => row.kind },
];

const UPCOMING_COLUMNS: Column<Upcoming>[] = [
	weekColumn<Upcoming>(),
	siteColumn(),
	opponentColumn(),
	{ key: "kind", label: SCHEDULE.game, align: "left", cell: (row) => row.kind },
];

const overall = (games: Played[]) => {
	const last = games.at(-1);
	return last
		? fill(SCHEDULE.overall, {
				record: recordText(last.after.won, last.after.lost),
			})
		: "";
};

export const ScheduleTab = ({
	schedule,
	season,
	kept,
}: {
	schedule: Page["schedule"];
	season: number;
	kept: boolean;
}) => (
	<>
		<Panel
			title={fill(SCHEDULE.title, { season })}
			meta={overall(schedule.games)}
			span={12}
			flush
		>
			<Table
				columns={PLAYED_COLUMNS}
				rows={schedule.games}
				rowKey={(row) => `${row.week}-${row.opponent.abbrev}`}
				empty={noGamesText(kept)}
			/>
		</Panel>
		{schedule.upcoming.length === 0 ? null : (
			<Panel
				title={SCHEDULE.upcoming.title}
				meta={fill(SCHEDULE.upcoming.meta, { count: schedule.upcoming.length })}
				span={12}
				flush
			>
				<Table
					columns={UPCOMING_COLUMNS}
					rows={schedule.upcoming}
					rowKey={(row) => `${row.week}-${row.opponent.abbrev}`}
				/>
			</Panel>
		)}
	</>
);
