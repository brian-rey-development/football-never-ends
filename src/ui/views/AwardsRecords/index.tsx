import { copy } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName, navigateLeague } from "../../util/links.ts";
import { countText } from "../../../common/countText.ts";
import { ExplorerLayout, FilterBar, Panel, Select, type Column } from "@fne/ui";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { useLocal } from "../../util/local.ts";
import {
	draftText,
	seasonsText,
	statusText,
	type RecordsView,
	type Winner,
	firstSeason,
} from "./model.ts";

const columns: Column<Winner>[] = [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		sortValue: (a) => a.lastName,
		ascendingFirst: true,
		cell: (a) => (
			<PlayerCell pid={a.pid} name={fullName(a)} sub={[a.pos, draftText(a)]} />
		),
	},
	{
		key: "count",
		label: copy.awardsRecords.columns.won,
		sortValue: (a) => a.count,
		cell: (a) => <strong>{a.count}</strong>,
	},
	{
		key: "seasons",
		label: copy.terms.seasons.label,
		align: "left",
		wrap: true,
		sortValue: (a) => firstSeason(a),
		ascendingFirst: true,
		cell: seasonsText,
	},
	{
		key: "last",
		label: copy.awardsRecords.columns.last,
		sortValue: (a) => a.lastYear,
		cell: (a) => a.lastYear,
	},
	{
		key: "status",
		label: copy.terms.status.label,
		align: "left",
		sortValue: (a) => statusText(a),
		ascendingFirst: true,
		cell: statusText,
	},
];

const goTo = (awardType: string) =>
	navigateLeague(["awards_records", awardType]);

const labelOf = (view: RecordsView) =>
	String(
		view.awardTypeOptions.find((o) => o.key === view.awardType)?.label ??
			view.awardType,
	);

// The players who won one award most often, so dynasties and one-off seasons are easy to tell apart
const AwardsRecords = (view: RecordsView) => {
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const userAbbrev = teamInfoCache[userTid]?.abbrev;
	const search = useNameSearch(
		view.awardsRecords,
		fullName,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: `awards-records-${view.awardType}`,
		columns,
		rows: search.rows,
		rowKey: (a) => a.pid,
		isSubject: (a) => a.years.some((y) => y.team === userAbbrev),
		initialSort: { key: "count", dir: "desc" },
		resetKey: search.query,
		rank: true,
		empty: copy.awardsRecords.none,
	});
	return (
		<ExplorerLayout
			header={{
				title: labelOf(view),
				context: copy.awardsRecords.context,
				actions: (
					<Select
						aria-label={copy.awardsRecords.awardControl}
						value={view.awardType}
						onChange={(event) => goTo(event.currentTarget.value)}
					>
						{view.awardTypeOptions.map((o) => (
							<option key={o.key} value={o.key}>
								{String(o.label)}
							</option>
						))}
					</Select>
				),
			}}
			filters={<FilterBar search={search.search} />}
		>
			<Panel
				title={copy.awardsRecords.winners}
				sub={countText(search.rows.length, copy.league.shared.nouns.player)}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default AwardsRecords;
