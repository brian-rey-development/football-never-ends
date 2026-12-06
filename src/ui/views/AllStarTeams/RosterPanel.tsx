import { Panel, Table, useColumnSort, type Span } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import {
	allStarColumns,
	allStarRows,
	type AllStarPlayer,
	type AllStarRow,
} from "./columns.tsx";

type Props = {
	title: string;
	players: readonly (AllStarPlayer | undefined)[];
	season: number;
	span: Span;
	numbered: boolean;
};

export const RosterPanel = ({
	title,
	players,
	season,
	span,
	numbered,
}: Props) => {
	const { challengeNoRatings, userTids } = useLocal([
		"challengeNoRatings",
		"userTids",
	]);
	const columns = allStarColumns({
		season,
		numbered,
		showRatings: !challengeNoRatings,
	});
	const { sort, rows } = useColumnSort(allStarRows(players), columns, {
		key: numbered ? "rank" : "player",
		dir: "asc",
	});
	return (
		<Panel title={title} span={span} flush>
			<Table
				dense
				columns={columns}
				rows={rows}
				rowKey={(row: AllStarRow) => row.p.pid}
				sort={sort}
				empty={copy.allStarTeams.none}
				isSubject={(row) => userTids.includes(row.p.tid)}
			/>
		</Panel>
	);
};
