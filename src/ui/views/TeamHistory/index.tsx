import useLocalStorageState from "use-local-storage-state";
import { copy } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { KeyValues, Panel, ProfileLayout, Segmented, TeamMark } from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import {
	PlayersPanel,
	PlayersTable,
	SeasonsPanel,
	SeasonsTable,
	seasonColumns,
	type PlayerCtx,
} from "./panels.tsx";
import { RetiredNumbers } from "./RetiredNumbers.tsx";
import {
	franchiseDetails,
	franchiseStats,
	retiredRows,
	seasonsFor,
	summaryPairs,
	totalsFor,
	type Franchise,
	type FranchisePlayer,
	type Scope,
	type TeamHistoryView,
} from "./model.ts";
import { WinChart } from "./WinChart.tsx";

export { PlayersPanel, SeasonsPanel, seasonColumns };

const SCOPES: { id: Scope; label: string }[] = [
	{ id: "all", label: copy.terms.allSeasons.label },
	{ id: "gm", label: copy.teamHistory.gmScope },
];

const goTo = (slug: string) => navigateLeague(["team_history", slug]);

const useScope = (view: TeamHistoryView) => {
	const [stored, setStored] = useLocalStorageState<Scope>("teamHistoryScope", {
		defaultValue: "all",
	});
	return [view.userTotals ? stored : "all", setStored] as const;
};

const FranchisePanel = ({
	franchise,
	players,
}: {
	franchise: Franchise;
	players: readonly FranchisePlayer[];
}) => (
	<Panel title={copy.teamHistory.franchise.title}>
		<KeyValues
			items={[
				...franchiseStats(franchise),
				...franchiseDetails(franchise, players),
			]}
		/>
	</Panel>
);

// A franchise's whole story on one page: totals, every season, the players who made it and the numbers it retired
const TeamHistory = (view: TeamHistoryView) => {
	const { teamInfoCache, godMode, season, userTid } = useLocal([
		"teamInfoCache",
		"godMode",
		"season",
		"userTid",
	]);
	const [scope, setScope] = useScope(view);
	const info = teamInfoCache[view.tid];
	const canEdit = godMode || view.tid === userTid;
	const ctx: PlayerCtx = {
		tid: view.tid,
		stats: view.stats,
		canRetire: canEdit,
		season,
	};
	const players =
		scope === "gm" && view.userPlayers ? view.userPlayers : view.players;
	const seasons = seasonsFor(view, scope);
	return (
		<ProfileLayout
			identity={{
				media: <TeamMark team={markOfInfo(info)} size="xl" />,
				context: copy.teamHistory.context,
				name: info ? `${info.region} ${info.name}` : "",
				facts: summaryPairs(totalsFor(view, scope)),
				actions: (
					<>
						<TeamSelect value={view.tid} onChange={(_, slug) => goTo(slug)} />
						{view.userTotals ? (
							<Segmented
								label={copy.terms.seasons.label}
								items={SCOPES}
								value={scope}
								onChange={setScope}
							/>
						) : null}
					</>
				),
			}}
			side={
				<>
					{view.franchise ? (
						<FranchisePanel franchise={view.franchise} players={view.players} />
					) : null}
					<RetiredNumbers
						rows={retiredRows(view)}
						players={view.players}
						tid={view.tid}
						season={season}
						canEdit={canEdit}
					/>
				</>
			}
			main={
				<>
					<WinChart
						history={seasons}
						seriesLabel={info?.region ?? copy.teamHistory.chart.winPct}
					/>
					<Panel title={copy.terms.seasons.label} flush>
						<SeasonsTable
							columns={seasonColumns(
								new Set(scope === "gm" ? [] : view.userSeasons),
								new Set(view.realHistory),
							)}
							rows={seasons}
						/>
					</Panel>
				</>
			}
		>
			<Panel
				title={copy.terms.players.label}
				sub={copy.teamHistory.careerTotalsMeta}
				flush
			>
				<PlayersTable ctx={ctx} players={players} />
			</Panel>
		</ProfileLayout>
	);
};

export default TeamHistory;
