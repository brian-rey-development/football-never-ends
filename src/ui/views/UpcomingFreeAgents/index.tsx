import { useState } from "react";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { getFirstUpcomingFreeAgentsSeason } from "../../../common/seasons.ts";
import type { View } from "@fne/contract";
import {
	Cluster,
	EntityHeader,
	Grid,
	GridColumn,
	Page,
	Panel,
	Segmented,
	Select,
	StatGrid,
	TeamMark,
	type StatItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { viewingActions } from "../FreeAgents/actions.ts";
import {
	actionsColumn,
	contractColumns,
	playerColumns,
	projectedMoodColumns,
	salaryColumn,
	teamColumn,
	type MarketColumn,
} from "../FreeAgents/columns.tsx";
import { PositionSelect, useMarketTable } from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import { capPath } from "./capPath.ts";
import { CapWaterfall } from "./CapWaterfall.tsx";
import { money } from "../../components/domain/money.ts";

type Props = View<"upcomingFreeAgents">;

type Scope = "all" | "own";

const SCOPES: { id: Scope; label: string }[] = [
	{ id: "all", label: copy.terms.allTeams.label },
	{ id: "own", label: copy.terms.yourTeam.label },
];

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

const ownNote = (own: MarketPlayer[]) => {
	const staying = own.filter((p) => p.currentMood?.willing).length;
	return own.length === 0
		? undefined
		: fill(copy.upcomingFreeAgents.tiles.ownWilling, { count: staying });
};

const summaryItems = (props: Props, userTid: number): StatItem[] => {
	const own = props.footballMarket.players.filter((p) => p.tid === userTid);
	return [
		{
			label: copy.terms.capSpace.label,
			value: money(props.projectedCapSpace),
			note: fill(copy.upcomingFreeAgents.tiles.projectedCap, {
				season: props.season,
			}),
		},
		{
			label: copy.upcomingFreeAgents.tiles.expiring,
			value: String(props.footballMarket.players.length),
		},
		{
			label: copy.upcomingFreeAgents.tiles.ownExpiring,
			value: String(own.length),
			note: ownNote(own),
		},
	];
};

const Header = ({ props }: { props: Props }) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(teamInfoCache[userTid])} size="xl" />}
			context={fill(copy.upcomingFreeAgents.context, {
				season: props.season,
			})}
			title={copy.upcomingFreeAgents.pageTitle}
			actions={<SeasonPicker value={props.season} />}
			summary={<StatGrid items={summaryItems(props, userTid)} size="sm" />}
		/>
	);
};

const useColumns = (props: Props): MarketColumn[] => {
	const { season } = useLocal(["season"]);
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
		actionsColumn(viewingActions(season)),
	];
};

type Filters = { pos: string; scope: Scope };

type PanelProps = {
	props: Props;
	filters: Filters;
	setFilters: (filters: Filters) => void;
};

const useClassTable = ({ props, filters }: PanelProps) => {
	const { userTid } = useLocal(["userTid"]);
	const { table } = useMarketTable({
		players: props.footballMarket.players.filter(
			(p) =>
				(filters.pos === ALL_POSITIONS || p.pos === filters.pos) &&
				(filters.scope === "all" || p.tid === userTid),
		),
		columns: useColumns(props),
		empty: copy.upcomingFreeAgents.empty,
		resetKey: `${filters.pos}-${filters.scope}`,
	});
	return table;
};

const ClassFilters = ({ props, filters, setFilters }: PanelProps) => (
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
);

const ClassPanel = (panel: PanelProps) => {
	const table = useClassTable(panel);
	return (
		<Panel
			title={copy.market.panels.expiringContracts}
			flush
			actions={<ClassFilters {...panel} />}
		>
			{table}
		</Panel>
	);
};

const CapProjection = ({ props }: { props: Props }) => {
	const { userTid, salaryCapType } = useLocal(["userTid", "salaryCapType"]);
	const path = capPath(props, props.footballMarket.players, userTid);
	if (salaryCapType === "none" || (path.expiring === 0 && path.asks === 0)) {
		return null;
	}
	return (
		<Grid>
			<GridColumn span={6}>
				<CapWaterfall path={path} season={props.season} />
			</GridColumn>
		</Grid>
	);
};

// Next year's free agent class, read early: who will hit the market, who is likely to stay, and what each will cost
const UpcomingFreeAgents = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({
		title: copy.upcomingFreeAgents.pageTitle,
		hideBar: true,
	});
	const [filters, setFilters] = useState<Filters>({
		pos: ALL_POSITIONS,
		scope: "all",
	});
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<Header props={props} />
			<CapProjection props={props} />
			<ClassPanel props={props} filters={filters} setFilters={setFilters} />
		</Page>
	);
};

export default UpcomingFreeAgents;
