import {
	Panel,
	Table,
	sortRows,
	useSort,
	type Column,
	type SortState,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import {
	allStarColumns,
	allStarRows,
	type AllStarGroup,
	type AllStarPlayer,
	type AllStarRow,
} from "./columns.tsx";

export type RosterGroup = {
	group: AllStarGroup;
	players: readonly (AllStarPlayer | undefined)[];
};

type Props = {
	groups: RosterGroup[];
	season: number;
	query: string;
};

const INITIAL_SORT: SortState = { key: "rank", dir: "asc" };

const matches = (row: AllStarRow, query: string) =>
	`${row.p.name} ${row.p.bestPos} ${row.p.abbrev}`
		.toLowerCase()
		.includes(query.trim().toLowerCase());

const ascendingKeys = (columns: Column<AllStarRow>[]) =>
	new Set(columns.filter((col) => col.ascendingFirst).map((col) => col.key));

// Each group sorts on its own, so a team's players stay together under its heading
const sortedWithinGroups = (
	groups: RosterGroup[],
	columns: Column<AllStarRow>[],
	sort: SortState,
	query: string,
) => {
	const column = columns.find((col) => col.key === sort.key);
	return groups.flatMap(({ group, players }) => {
		const rows = allStarRows(group, players).filter((row) =>
			matches(row, query),
		);
		return column?.sortValue
			? sortRows(rows, sort, (row) => column.sortValue?.(row))
			: rows;
	});
};

export const AllStarTable = ({ groups, season, query }: Props) => {
	const { challengeNoRatings, userTids } = useLocal([
		"challengeNoRatings",
		"userTids",
	]);
	const columns = allStarColumns({ season, showRatings: !challengeNoRatings });
	const sort = useSort(INITIAL_SORT, ascendingKeys(columns), "allstars");
	const rows = sortedWithinGroups(groups, columns, sort, query);
	return (
		<Panel
			title={copy.allStarTeams.panel}
			sub={fill(copy.allStarTeams.count, { count: rows.length })}
			flush={rows.length > 0}
		>
			<Table
				columns={columns}
				rows={rows}
				rowKey={(row) => row.p.pid}
				groupOf={(row) => row.group}
				sort={sort}
				empty={copy.allStarTeams.none}
				isSubject={(row) => userTids.includes(row.p.tid)}
			/>
		</Panel>
	);
};
