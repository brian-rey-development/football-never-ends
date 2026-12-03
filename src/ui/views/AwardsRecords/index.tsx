import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName, navigateLeague } from "../../util/links.ts";
import { countText } from "../../../common/countText.ts";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	Select,
	usePages,
	useColumnSort,
	type Column,
} from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import {
	draftText,
	seasonsText,
	statusText,
	type RecordsView,
	type Winner,
	firstSeason,
} from "./model.ts";

const PAGE = 50;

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
	useTitleBar({
		title: copy.awardsRecords.pageTitle,
		dropdown: {
			fields: [
				{
					key: "awardType",
					options: view.awardTypeOptions,
					value: view.awardType,
				},
			],
			view: "awardsRecords",
		},
		hideBar: true,
	});
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const userAbbrev = teamInfoCache[userTid]?.abbrev;
	const { sort, rows } = useColumnSort(view.awardsRecords, columns, {
		key: "count",
		dir: "desc",
	});
	const { shown, pager } = usePages(rows, PAGE);
	return (
		<Page>
			<EntityHeader
				context={copy.awardsRecords.context}
				title={labelOf(view)}
				actions={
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
				}
			/>
			<Panel
				title={copy.awardsRecords.winners}
				meta={countText(
					view.awardsRecords.length,
					copy.league.shared.nouns.player,
				)}
				flush
			>
				<Table
					columns={columns}
					rows={shown}
					rowKey={(a) => a.pid}
					isSubject={(a) => a.years.some((y) => y.team === userAbbrev)}
					sort={sort}
					empty={copy.awardsRecords.none}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default AwardsRecords;
