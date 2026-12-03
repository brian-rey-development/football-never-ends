import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import {
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	StatGrid,
	useColumnSort,
	usePages,
	type Column,
	Text,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	bestAv,
	bestLine,
	careerAv,
	careerLine,
	draftText,
	summaryItems,
	tieTo,
	type HofView,
	type Inductee,
} from "./model.ts";

const PAGE_SIZE = 50;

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
	useTitleBar({ title: copy.hallOfFame.title, hideBar: true });
	const { userTid } = useLocal(["userTid"]);
	const cols = columns(userTid);
	const { sort, rows } = useColumnSort(view.players, cols, {
		key: "av",
		dir: "desc",
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<Page>
			<EntityHeader
				title={copy.hallOfFame.title}
				details={[copy.hallOfFame.eligibility]}
				summary={
					view.players.length > 0 ? (
						<StatGrid items={summaryItems(view.players, userTid)} size="sm" />
					) : null
				}
			/>
			<Panel title={copy.hallOfFame.inductees} flush>
				{view.players.length === 0 ? (
					<EmptyState>{copy.hallOfFame.none}</EmptyState>
				) : (
					<Table
						columns={cols}
						rows={shown}
						rowKey={(p) => p.pid}
						isSubject={(p) => p.statsTids.includes(userTid)}
						sort={sort}
						dense
					/>
				)}
				{pager}
			</Panel>
		</Page>
	);
};

export default HallOfFame;
