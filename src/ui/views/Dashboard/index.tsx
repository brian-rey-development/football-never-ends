import { useState } from "react";
import type { View } from "@fne/contract";
import {
	ButtonLink,
	Cluster,
	Page,
	Panel,
	Segmented,
	Table,
	usePageTitle,
	usePages,
	VisuallyHidden,
} from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { GAME_NAME } from "../../../common/constants.ts";
import { BrandWordmark } from "../../components/Brand.tsx";
import { copy } from "../../copy.ts";
import { leagueColumns } from "./columns.tsx";
import { sortLeagues, starredFirst, type SortKey } from "./model.ts";

const PAGE_SIZE = 50;

const SORTS: { id: SortKey; label: string }[] = [
	{ id: "lastPlayed", label: copy.dashboard.sorts.lastPlayed },
	{ id: "league", label: copy.dashboard.sorts.name },
	{ id: "created", label: copy.dashboard.sorts.newest },
];

const Masthead = () => (
	<Cluster spread>
		<h1>
			<VisuallyHidden>{GAME_NAME}</VisuallyHidden>
			<BrandWordmark />
		</h1>
		<Cluster gap="xs">
			<ButtonLink href="/exhibition">{copy.dashboard.exhibition}</ButtonLink>
			<ButtonLink variant="primary" href="/new_league">
				{copy.dashboard.newLeague}
			</ButtonLink>
		</Cluster>
	</Cluster>
);

// Every saved league, last played first, so returning to the current one is a single click
const Dashboard = ({ leagues }: View<"dashboard">) => {
	usePageTitle(copy.dashboard.title);
	const [busy, setBusy] = useState<number | undefined>();
	const [sortKey, setSortKey] = useState<SortKey>("lastPlayed");
	const rows = starredFirst(sortLeagues(leagues, sortKey));
	const { shown, pager } = usePages(rows, PAGE_SIZE, sortKey);
	return (
		<Page narrow>
			<Masthead />
			<Panel
				title={copy.dashboard.title}
				meta={countText(leagues.length, copy.gameShared.units.league)}
				actions={
					leagues.length > 1 ? (
						<Segmented
							label={copy.dashboard.sortLabel}
							items={SORTS}
							value={sortKey}
							onChange={setSortKey}
						/>
					) : null
				}
				flush
			>
				<Table
					columns={leagueColumns({ busy, setBusy })}
					rows={shown}
					rowKey={(l) => l.lid}
					empty={copy.dashboard.empty}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default Dashboard;
