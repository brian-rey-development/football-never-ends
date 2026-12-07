import { copy } from "../../copy.ts";
import { ExplorerLayout, Panel, Table, usePages, useColumnSort } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { frivolityHeader } from "../Frivolities/shared.tsx";
import { columns } from "./columns.tsx";
import type { DeathsView } from "./model.ts";

const PAGE = 50;

// Players who died during their careers, newest first
const TragicDeaths = (view: DeathsView) => {
	const { userTid } = useLocal(["userTid"]);
	const { sort, rows } = useColumnSort(
		view.players,
		columns,
		{ key: "year", dir: "desc" },
		"players",
	);
	const { shown, pager } = usePages(rows, PAGE, "", "players");
	return (
		<ExplorerLayout
			header={frivolityHeader({
				title: copy.tragicDeaths.title,
				meta: copy.tragicDeaths.description,
				facts: [
					{ label: copy.tragicDeaths.deaths, value: view.players.length },
				],
			})}
		>
			<Panel
				title={copy.terms.players.label}
				meta={copy.league.shared.playedForYouTint}
				flush
			>
				<Table
					columns={columns}
					rows={shown}
					rowKey={(p) => p.pid}
					isSubject={(p) => p.statsTids.includes(userTid)}
					sort={sort}
					empty={copy.tragicDeaths.none}
				/>
				{pager}
			</Panel>
		</ExplorerLayout>
	);
};

export default TragicDeaths;
