import { copy } from "../../copy.ts";
import { ExplorerLayout, Panel, Table, usePages, useColumnSort } from "@fne/ui";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { useLocal } from "../../util/local.ts";
import { frivolityHeader } from "../Frivolities/shared.tsx";
import { columns, extraInfo } from "./columns.tsx";
import GOATFormula from "./GOATFormula.tsx";
import type { MostView } from "./model.ts";

const PAGE = 50;

const Formula = ({ view }: { view: MostView }) =>
	(view.type === "goat" || view.type === "goat_season") && view.extraProps ? (
		<Panel title={copy.most.formula}>
			<GOATFormula
				key={view.type}
				customAwards={view.extraProps.customAwards}
				formula={view.extraProps.formula}
				oldAwards={view.extraProps.oldAwards}
				simpleAwards={view.extraProps.simpleAwards}
				stats={view.extraProps.stats}
				type={view.type === "goat_season" ? "season" : "career"}
			/>
		</Panel>
	) : null;

// The first extra column holds the figure that ranks the list, when the list has one
const rankedBy = (view: MostView) => {
	const [first] = view.extraCols;
	if (!first) {
		return [];
	}
	const { label, tip } = extraInfo(first);
	return [{ label: copy.most.rankedBy, value: label, tip }];
};

// One ranked list of players from the league's history, with the figure that ranks them first
const Most = (view: MostView) => {
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	const input = { view, challengeNoRatings };
	const cols = columns(input);
	const { sort, rows } = useColumnSort(
		view.players,
		cols,
		{ key: "rank", dir: "asc" },
		"players",
	);
	const { shown, pager } = usePages(rows, PAGE, view.type, "players");
	return (
		<ExplorerLayout
			header={frivolityHeader({
				title: view.title,
				meta: view.description ? <SafeHtml dirty={view.description} /> : null,
				facts: rankedBy(view),
			})}
		>
			<Formula view={view} />
			<Panel
				title={copy.terms.players.label}
				meta={copy.league.shared.playedForYouTint}
				flush
			>
				<Table
					columns={cols}
					rows={shown}
					rowKey={(p) => `${p.pid}-${p.rank}`}
					isSubject={(p) => p.statsTids.includes(userTid)}
					sort={sort}
					dense
					empty={copy.most.none}
				/>
				{pager}
			</Panel>
		</ExplorerLayout>
	);
};

export default Most;
