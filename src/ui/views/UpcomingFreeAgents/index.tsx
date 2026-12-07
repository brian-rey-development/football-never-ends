import { getFirstUpcomingFreeAgentsSeason } from "../../../common/seasons.ts";
import type { View } from "@fne/contract";
import {
	Cluster,
	ExplorerLayout,
	FilterBar,
	Panel,
	Segmented,
	Select,
	teamAccentVars,
	type DetailPair,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import {
	contractColumns,
	playerColumns,
	projectedMoodColumns,
	salaryColumn,
	teamColumn,
	type MarketColumn,
} from "../FreeAgents/columns.tsx";
import { MarketSheet } from "../FreeAgents/MarketSheet.tsx";
import {
	PositionSelect,
	useMarketTable,
	useOpenPlayer,
} from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import { SCOPES, useUpcomingState, type Filters } from "./useUpcomingState.ts";
import {
	capPath,
	spaceAfterExpiry,
	spaceAfterResigning,
	type CapPath,
} from "./capPath.ts";
import { money, moneySigned } from "../../components/domain/money.ts";

type Props = View<"upcomingFreeAgents">;

const SEASONS_AHEAD = 5;

const useSeasons = () => {
	const { season, phase, nextPhase } = useLocal([
		"season",
		"phase",
		"nextPhase",
	]);
	const first = getFirstUpcomingFreeAgentsSeason({ season, phase, nextPhase });
	return Array.from({ length: SEASONS_AHEAD }, (_, i) => first + i);
};

const SeasonPicker = ({ value }: { value: number }) => {
	const seasons = useSeasons();
	return (
		<Select
			aria-label={copy.upcomingFreeAgents.picker}
			value={value}
			onChange={(e) => navigateLeague(["upcoming_free_agents", e.target.value])}
		>
			{seasons.map((season) => (
				<option key={season} value={season}>
					{season}
				</option>
			))}
		</Select>
	);
};

const F = copy.upcomingFreeAgents.facts;

// What next season's cap looks like once the contracts end and the willing players re-sign, as named figures in the order the cap moves
const capFacts = (path: CapPath): DetailPair[] => [
	{ label: F.projected, value: money(path.space) },
	{ label: F.ending, value: money(path.expiring) },
	{ label: F.afterEnding, value: money(spaceAfterExpiry(path)) },
	{ label: F.asks, value: money(path.asks) },
	{ label: F.afterResigning, value: moneySigned(spaceAfterResigning(path)) },
];

const useColumns = (props: Props): MarketColumn[] => {
	const references = Object.fromEntries(
		props.footballMarket.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);
	return [
		...playerColumns(references),
		teamColumn,
		...projectedMoodColumns,
		salaryColumn,
		...contractColumns(
			copy.upcomingFreeAgents.askLabel,
			copy.upcomingFreeAgents.askTip,
		).filter((col) => col.key !== "exp"),
	];
};

type PanelProps = {
	props: Props;
	filters: Filters;
	setFilters: (filters: Filters) => void;
};

const useClassTable = ({ props, filters }: PanelProps) => {
	const { userTid } = useLocal(["userTid"]);
	const [open, setOpen] = useOpenPlayer();
	const players = props.footballMarket.players.filter(
		(p) =>
			(filters.pos === ALL_POSITIONS || p.pos === filters.pos) &&
			(filters.scope === "all" || p.tid === userTid),
	);
	const { table } = useMarketTable({
		players,
		columns: useColumns(props),
		empty: copy.upcomingFreeAgents.empty,
		resetKey: `${filters.pos}-${filters.scope}`,
		name: "class",
		inspect: { open, onOpen: setOpen, name: (p) => p.name },
	});
	return {
		table,
		shown: players.length,
		open: props.footballMarket.players.find((p) => p.pid === open),
		close: () => setOpen(undefined),
	};
};

const ClassFilters = ({ props, filters, setFilters }: PanelProps) => (
	<FilterBar>
		<Cluster gap="sm">
			<Segmented
				label={copy.terms.teams.label}
				items={SCOPES}
				value={filters.scope}
				onChange={(scope) => setFilters({ ...filters, scope })}
			/>
			<PositionSelect
				value={filters.pos}
				onChange={(pos) => setFilters({ ...filters, pos })}
				positions={props.footballMarket.positions.map((slot) => slot.pos)}
			/>
		</Cluster>
	</FilterBar>
);

// Next year's free agent class, read early: what the cap will be, then who will hit the market, who is likely to stay, and what each will cost
// The sheet here only shows a player, since his team still holds his rights
const viewOnly = (space: number, noCap: boolean, season: number) => ({
	rules: { space, minContract: 0, noCap, minimumOnly: false },
	busy: false,
	season,
	negotiate: async () => {},
	lock: copy.upcomingFreeAgents.negotiateLocked,
});

const UpcomingFreeAgents = (props: Props) => {
	const { teamInfoCache, userTid, salaryCapType, season } = useLocal([
		"teamInfoCache",
		"userTid",
		"salaryCapType",
		"season",
	]);
	const { filters, setFilters } = useUpcomingState();
	const panel = { props, filters, setFilters };
	const listing = useClassTable(panel);
	const path = capPath(props, props.footballMarket.players, userTid);
	const noCap = salaryCapType === "none";
	const space = spaceAfterExpiry(path);
	return (
		<ExplorerLayout
			header={{
				title: copy.upcomingFreeAgents.pageTitle,
				context: fill(copy.upcomingFreeAgents.context, {
					season: props.season,
				}),
				facts: noCap ? undefined : capFacts(path),
				accent: teamAccentVars(teamInfoCache[userTid]?.colors ?? []),
				actions: <SeasonPicker value={props.season} />,
			}}
			filters={<ClassFilters {...panel} />}
		>
			<Panel
				title={copy.upcomingFreeAgents.panel}
				sub={fill(copy.upcomingFreeAgents.count, {
					shown: listing.shown,
					total: props.footballMarket.players.length,
				})}
				flush
			>
				{listing.table}
			</Panel>
			<MarketSheet
				player={listing.open}
				positions={props.footballMarket.positions}
				cap={{ space, noCap, projected: true }}
				mode="view"
				ctx={viewOnly(space, noCap, season)}
				onClose={listing.close}
			/>
		</ExplorerLayout>
	);
};

export default UpcomingFreeAgents;
