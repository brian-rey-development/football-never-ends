import { signed } from "@fne/kernel";
import {
	Table,
	Meter,
	Panel,
	Text,
	WideOnly,
	recordText,
	scoreText,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { ProgramLabel } from "./Parts.tsx";
import { isOver, numberText, type BodyOf, type Ready } from "./model.ts";

const text = copy.college.rankings;
const shared = copy.college.common;
const standings = copy.college.standings;

const metaOf = (view: Ready, week: number) => {
	if (isOver(view)) {
		return shared.final;
	}
	return week > 0 ? fill(text.afterWeek, { week }) : text.preseason;
};

type Rankings = BodyOf<"rankings">;
type Row = Rankings["rows"][number];

const RATING_DIGITS = 1;
const NO_CHANGE = "–";

const MoveCell = ({ move }: { move: Row["move"] }) => {
	if (move.kind === "new") {
		return text.new;
	}
	if (move.kind === "same") {
		return NO_CHANGE;
	}
	const up = move.kind === "up";
	return (
		<Text tone={up ? "better" : "worse"}>
			{signed(up ? move.places : -move.places, 0)}
		</Text>
	);
};

const LastCell = ({ last }: { last: Row["last"] }) => {
	if (!last) {
		return NO_CHANGE;
	}
	const result = last.won ? shared.win : shared.loss;
	return (
		<>
			<Text tone={last.won ? "win" : "loss"}>{result}</Text>{" "}
			{scoreText(last.pts, last.oppPts)} {shared.versus} {last.opponent}
		</>
	);
};

const ratingColumn = (top: number): Column<Row> => ({
	key: "rating",
	...text.rating,
	cell: ({ rating }) =>
		rating === undefined ? null : (
			<>
				<WideOnly>
					<Meter value={rating} domain={[0, top]} tone="accent" />
				</WideOnly>
				{numberText(rating, RATING_DIGITS)}
			</>
		),
});

const columnsFor = (top: number, showRating: boolean): Column<Row>[] => [
	{
		key: "rank",
		label: standings.rank.label,
		align: "left",
		cell: (row) => row.rank,
	},
	{
		key: "move",
		...text.change,
		cell: (row) => <MoveCell move={row.move} />,
	},
	{
		key: "program",
		label: standings.program,
		align: "left",
		cell: (row) => <ProgramLabel program={row} />,
	},
	{
		key: "conference",
		label: <WideOnly>{shared.conference}</WideOnly>,
		align: "left",
		cell: (row) => (
			<Text tone="muted">
				<WideOnly>{row.conference}</WideOnly>
			</Text>
		),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (row) => recordText(row.won, row.lost),
	},
	...(showRating ? [ratingColumn(top)] : []),
	{
		key: "last",
		label: text.lastGame,
		align: "left",
		cell: (row) => <LastCell last={row.last} />,
	},
];

const DROPPED_COLUMNS: Column<Rankings["dropped"][number]>[] = [
	{
		key: "program",
		label: standings.program,
		align: "left",
		cell: (row) => <ProgramLabel program={row} />,
	},
];

const RankingsPanel = ({ view, body }: { view: Ready; body: Rankings }) => {
	const top = Math.max(1, ...body.rows.map((row) => row.rating ?? 0));
	return (
		<Panel
			title={isOver(view) ? text.finalTitle : text.title}
			sub={metaOf(view, body.week)}
			flush
		>
			<Table
				columns={columnsFor(top, body.week > 0)}
				rows={body.rows}
				rowKey={(row) => row.ctid}
				empty={text.empty}
			/>
		</Panel>
	);
};

export const rankingsParts = (view: Ready, body: Rankings) => ({
	main: <RankingsPanel view={view} body={body} />,
	side: (
		<Panel title={text.droppedTitle} flush>
			<Table
				dense
				columns={DROPPED_COLUMNS}
				rows={body.dropped}
				rowKey={(row) => row.ctid}
				empty={text.droppedEmpty}
			/>
		</Panel>
	),
});
