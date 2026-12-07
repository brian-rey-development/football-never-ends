import { useState } from "react";
import type { View } from "@fne/contract";
import {
	ButtonLink,
	ExplorerLayout,
	FilterBar,
	Panel,
	Segmented,
	Table,
	useViewState,
	usePageTitle,
	usePages,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { leagueColumns } from "./columns.tsx";
import { sortLeagues, starredFirst, type SortKey } from "./model.ts";

const PAGE_SIZE = 50;

const SORTS: { id: SortKey; label: string }[] = [
	{ id: "lastPlayed", label: copy.dashboard.sorts.lastPlayed },
	{ id: "league", label: copy.dashboard.sorts.name },
	{ id: "created", label: copy.dashboard.sorts.newest },
];

const HeaderActions = () => (
	<>
		<ButtonLink href="/exhibition">{copy.dashboard.exhibition}</ButtonLink>
		<ButtonLink variant="primary" href="/new_league">
			{copy.dashboard.newLeague}
		</ButtonLink>
	</>
);

// Every saved league, last played first, so returning to the current one is a single click
const Dashboard = ({ leagues }: View<"dashboard">) => {
	usePageTitle(copy.dashboard.title);
	const [busy, setBusy] = useState<number | undefined>();
	const [sortKey, setSortKey] = useViewState<SortKey>("sort", "lastPlayed");
	const rows = starredFirst(sortLeagues(leagues, sortKey));
	const { shown, pager } = usePages(rows, PAGE_SIZE, sortKey, "leagues");
	return (
		<ExplorerLayout
			header={{
				title: copy.dashboard.title,
				facts: [
					{
						label: copy.dashboard.leagues,
						value: leagues.length,
					},
				],
				actions: <HeaderActions />,
			}}
			filters={
				leagues.length > 1 ? (
					<FilterBar>
						<Segmented
							label={copy.dashboard.sortLabel}
							items={SORTS}
							value={sortKey}
							onChange={setSortKey}
						/>
					</FilterBar>
				) : undefined
			}
		>
			<Panel flush>
				<Table
					columns={leagueColumns({ busy, setBusy })}
					rows={shown}
					rowKey={(l) => l.lid}
					empty={copy.dashboard.empty}
				/>
				{pager}
			</Panel>
		</ExplorerLayout>
	);
};

export default Dashboard;
