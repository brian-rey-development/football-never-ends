import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Table,
	FilterBar,
	Grid,
	Page,
	PageHeader,
	Panel,
	Select,
	Tip,
	usePages,
	type Sort,
} from "@fne/ui";
import { copy, fill } from "../copy.ts";
import useTitleBar from "../hooks/useTitleBar.tsx";
import {
	BOARD_COLUMNS,
	BOARD_KEYS,
	type BoardRow,
} from "./CollegeProgram/boardColumns.tsx";
import { Notice } from "./CollegeProgram/parts.tsx";
import { useTableSort } from "./CollegeProgram/useTableSort.ts";

type Ready = Extract<View<"collegeDraftClass">, { building: false }>;
type Row = BoardRow;

const ALL = "all";
const text = copy.college.draftClass;
const shared = copy.college.common;
const TITLE = text.title;
const PAGE_SIZE = 50;

type Filter = { value: string; set: (value: string) => void };

type ChoiceProps = {
	label: string;
	all: string;
	options: string[];
	filter: Filter;
};

const Choice = ({ label, all, options, filter }: ChoiceProps) => (
	<Select
		aria-label={label}
		value={filter.value}
		onChange={(e) => filter.set(e.target.value)}
	>
		<option value={ALL}>{all}</option>
		{options.map((name) => (
			<option key={name} value={name}>
				{name}
			</option>
		))}
	</Select>
);

const matches = (chosen: string, value: string) =>
	chosen === ALL || chosen === value;

const earlyCount = (rows: Row[]) =>
	rows.filter((row) => row.standing !== "final").length;

const metaOf = (view: Ready) =>
	fill(text.meta, {
		players: view.rows.length,
		early: earlyCount(view.rows),
	});

type BoardProps = { rows: Row[]; sort: Sort; resetKey: string };

const Shown = ({ count }: { count: number }) => (
	<Tip tip={text.shownTip}>{fill(text.shown, { count })}</Tip>
);

const BoardTable = ({ rows, sort }: Omit<BoardProps, "resetKey">) => (
	<div className="cp-board">
		<Table
			dense
			columns={BOARD_COLUMNS}
			rows={rows}
			rowKey={(row) => row.pid}
			sort={sort}
			empty={text.empty}
		/>
	</div>
);

// One page of the class at a time, cut after the whole class is filtered and sorted, back to the first page when either changes
const Board = ({ rows, sort, resetKey }: BoardProps) => {
	const key = `${resetKey}|${sort.key}|${sort.dir}`;
	const { shown, pager } = usePages(rows, PAGE_SIZE, key);
	return (
		<Panel
			title={text.boardTitle}
			meta={<Shown count={rows.length} />}
			span={12}
			flush
		>
			<BoardTable rows={shown} sort={sort} />
			{pager}
		</Panel>
	);
};

type FiltersProps = { view: Ready; pos: Filter; conference: Filter };

const Filters = ({ view, pos, conference }: FiltersProps) => (
	<FilterBar>
		<Choice
			label={copy.terms.position.label}
			all={text.allPositions}
			options={view.positions}
			filter={pos}
		/>
		<Choice
			label={shared.conference}
			all={shared.allConferences}
			options={view.conferences}
			filter={conference}
		/>
	</FilterBar>
);

const useFiltered = (view: Ready) => {
	const [pos, setPos] = useState(ALL);
	const [conference, setConference] = useState(ALL);
	const shown = view.rows.filter(
		(row) =>
			matches(pos, row.pos) && matches(conference, row.program.conference),
	);
	const { rows, sort } = useTableSort(shown, BOARD_KEYS, {
		key: "rank",
		dir: "asc",
	});
	return {
		rows,
		sort,
		pos: { value: pos, set: setPos },
		conference: { value: conference, set: setConference },
	};
};

const BoardBody = (view: Ready) => {
	const { rows, sort, pos, conference } = useFiltered(view);
	return (
		<Page>
			<PageHeader
				title={fill(shared.draftClass, { year: view.draftYear })}
				meta={metaOf(view)}
			/>
			<Grid>
				<Filters view={view} pos={pos} conference={conference} />
				<Board
					rows={rows}
					sort={sort}
					resetKey={`${pos.value}|${conference.value}`}
				/>
			</Grid>
		</Page>
	);
};

const CollegeDraftClass = (props: View<"collegeDraftClass">) => {
	useTitleBar({ title: TITLE, hideBar: true });
	if (!props.enabled) {
		return <Notice title={TITLE}>{shared.off}</Notice>;
	}
	if (props.building) {
		return (
			<Notice title={TITLE}>
				{fill(text.building, { season: props.season })}
			</Notice>
		);
	}
	return <BoardBody {...props} />;
};

export default CollegeDraftClass;
