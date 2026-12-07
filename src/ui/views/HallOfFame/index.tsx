import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import { ExplorerLayout, FilterBar, Panel, type Column, Text } from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	bestAv,
	bestLine,
	careerAv,
	careerLine,
	draftText,
	summaryPairs,
	tieTo,
	type HofView,
	type Inductee,
} from "./model.ts";

const columns = (userTid: number): Column<Inductee>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		sortValue: (p) => p.lastName,
		ascendingFirst: true,
		cell: (p) => (
			<PlayerCell
				pid={p.pid}
				name={fullName(p)}
				sub={[p.bestPos, draftText(p), tieTo(p, userTid)]}
			/>
		),
	},
	{
		key: "retired",
		label: copy.hallOfFame.columns.retired,
		sortValue: (p) => p.retiredYear,
		cell: (p) => p.retiredYear,
	},
	{
		key: "career",
		label: copy.terms.career.label,
		align: "left",
		wrap: true,
		cell: careerLine,
	},
	{
		key: "av",
		...copy.terms.av,
		sortValue: (p) => careerAv(p),
		cell: (p) => helpers.roundStat(careerAv(p) ?? 0, "av"),
	},
	{
		key: "mvp",
		label: copy.league.shared.mvps,
		sortValue: (p) => p.countMvp,
		cell: (p) => p.countMvp || "",
	},
	{
		key: "titles",
		label: copy.terms.titles.label,
		sortValue: (p) => p.countTitles,
		cell: (p) => p.countTitles || "",
	},
	{
		key: "best",
		label: copy.terms.bestSeason.label,
		align: "left",
		sortValue: (p) => bestAv(p),
		wrap: true,
		cell: (p) => (
			<>
				{p.bestStats.season}, {p.bestStats.abbrev}
				<Text tone="sub">
					{[
						bestLine(p),
						fill(copy.hallOfFame.bestAv, {
							av: helpers.roundStat(bestAv(p) ?? 0, "av"),
						}),
					]
						.filter(Boolean)
						.join(", ")}
				</Text>
			</>
		),
	},
];

// The inductees with what put them there, career and best season side by side, and the user's own players tinted
const HallOfFame = (view: HofView) => {
	const { userTid } = useLocal(["userTid"]);
	const search = useNameSearch(
		view.players,
		fullName,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: "hall-of-fame",
		columns: columns(userTid),
		rows: search.rows,
		rowKey: (p) => p.pid,
		isSubject: (p) => p.statsTids.includes(userTid),
		initialSort: { key: "av", dir: "desc" },
		resetKey: search.query,
		rank: true,
		empty: copy.hallOfFame.none,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.hallOfFame.title,
				meta: copy.hallOfFame.eligibility,
				facts:
					view.players.length > 0
						? summaryPairs(view.players, userTid)
						: undefined,
			}}
			filters={<FilterBar search={search.search} />}
		>
			<Panel
				title={copy.hallOfFame.inductees}
				sub={countText(search.rows.length, copy.league.shared.nouns.player)}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default HallOfFame;
