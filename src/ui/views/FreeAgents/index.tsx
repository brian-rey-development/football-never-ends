import { PHASE } from "../../../common/constants.ts";
import { useLocal } from "../../util/local.ts";
import type { View } from "@fne/contract";
import { range } from "../../../common/utils.ts";
import type { DropdownOption } from "../../../common/dropdownTypes.ts";
import { useState, type ReactNode } from "react";
import type { FootballMarket } from "../../../common/footballMarket.ts";
import { canSignFreeAgentsInPhase } from "../../../common/transactionPhases.ts";
import {
	CheckboxGroup,
	Cluster,
	EntityHeader,
	Grid,
	GridColumn,
	Page,
	Panel,
	StatGrid,
	TeamMark,
	type StatItem,
} from "@fne/ui";
import {
	NegotiationModal,
	useNegotiationModal,
} from "../../components/NegotiationModal.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { signingActions, viewingActions } from "./actions.ts";
import {
	actionsColumn,
	contractColumns,
	moodColumn,
	playerColumns,
	type MarketColumn,
} from "./columns.tsx";
import {
	ALL_POSITIONS,
	matchesFilters,
	rosterNeeds,
	type CapRules,
	type MarketFilters,
} from "./model.ts";
import { PositionSelect, useMarketTable } from "./MarketTable.tsx";
import { Positions } from "./Positions.tsx";
import { RecentSignings } from "./RecentSignings.tsx";
import { Signings } from "./Signings.tsx";
import { EMPTY } from "../../components/domain/empty.ts";
import {
	money,
	moneyMillions,
	THOUSANDS_PER_MILLION,
} from "../../components/domain/money.ts";

const useSeasonsFreeAgents = () => {
	const { phase, season, startingSeason } = useLocal([
		"phase",
		"season",
		"startingSeason",
	]);

	// Decrease season by 1, since "free agent season" starts in the previous calendar year
	const minFreeAgencySeason = startingSeason - 1;

	// These are 1 lower than you'd expect, because there's also a "current" entry added below
	const maxFreeAgencySeason = phase >= PHASE.PLAYOFFS ? season - 1 : season - 2;

	const options: DropdownOption[] = range(
		minFreeAgencySeason,
		maxFreeAgencySeason + 1,
	).map((freeAgencySeason) => {
		let label;
		if (freeAgencySeason >= -10 && freeAgencySeason < 10) {
			label = `${freeAgencySeason}-${freeAgencySeason + 1}`;
		} else {
			label = `${freeAgencySeason}-${String((freeAgencySeason + 1) % 100).padStart(2, "0")}`;
		}

		return {
			key: freeAgencySeason,
			label,
		};
	});

	options.push({
		key: "current",
		label: copy.freeAgents.current,
	});

	options.reverse();

	return options;
};

type Props = View<"freeAgents"> & { market: FootballMarket };

const AFFORDABLE = "affordable";

const useCapRules = (props: Props): CapRules => {
	const { minContract, salaryCapType } = useLocal([
		"minContract",
		"salaryCapType",
	]);
	return {
		space: props.capSpace * THOUSANDS_PER_MILLION,
		minContract,
		noCap: salaryCapType === "none",
		minimumOnly: props.challengeNoFreeAgents,
	};
};

const useRestrictions = (props: Props, open: boolean) => {
	const { spectator, gameSimInProgress } = useLocal([
		"spectator",
		"gameSimInProgress",
	]);
	if (spectator) {
		return [copy.freeAgents.restrictions.spectator];
	}
	if (!open) {
		return [copy.freeAgents.restrictions.closed];
	}
	return [
		...(props.challengeNoFreeAgents
			? [copy.freeAgents.restrictions.challenge]
			: []),
		...(gameSimInProgress ? [copy.market.blocked.simRunning] : []),
	];
};

const availableItems = (props: Props): StatItem[] => {
	const available = props.market.players.filter((p) => p.mood);
	return [
		{
			label: copy.freeAgents.tiles.available.label,
			value: String(available.length),
		},
	];
};

const MAX_NEEDS_SHOWN = 3;

const needsItem = (slots: Props["market"]["positions"]): StatItem => {
	const needs = rosterNeeds(slots);
	const hidden = needs.length - MAX_NEEDS_SHOWN;
	return {
		...copy.terms.rosterNeeds,
		value:
			needs.length === 0
				? copy.freeAgents.tiles.none
				: needs.slice(0, MAX_NEEDS_SHOWN).join(", "),
		note:
			hidden > 0
				? fill(copy.freeAgents.tiles.moreNeeds, { count: hidden })
				: undefined,
	};
};

const summaryItems = (props: Props, rules: CapRules): StatItem[] => [
	{
		label: copy.terms.capSpace.label,
		value: rules.noCap ? copy.freeAgents.tiles.noCap : money(rules.space),
		note: fill(copy.market.tiles.payroll, {
			amount: moneyMillions(props.payroll),
		}),
	},
	{
		label: copy.market.tiles.openSpots,
		value: String(props.numRosterSpots),
	},
	needsItem(props.market.positions),
	...availableItems(props),
];

type HeaderProps = { props: Props; rules: CapRules; open: boolean };

const Header = ({ props, rules, open }: HeaderProps) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(teamInfoCache[userTid])} size="xl" />}
			title={copy.freeAgents.header.title}
			details={useRestrictions(props, open)}
			summary={<StatGrid items={summaryItems(props, rules)} size="sm" />}
		/>
	);
};

type Negotiate = (pid: number) => Promise<void>;

const useActionItems = (props: Props, open: boolean, negotiate: Negotiate) => {
	const { gameSimInProgress, spectator, season } = useLocal([
		"gameSimInProgress",
		"spectator",
		"season",
	]);
	const rules = useCapRules(props);
	const canSign = open && !spectator;
	return canSign
		? signingActions({ rules, busy: gameSimInProgress, season, negotiate })
		: viewingActions(season);
};

const useColumns = (
	props: Props,
	open: boolean,
	negotiate: Negotiate,
): MarketColumn[] => {
	const references = Object.fromEntries(
		props.market.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);
	const items = useActionItems(props, open, negotiate);
	return [
		...playerColumns(references),
		moodColumn,
		...contractColumns(copy.market.columns.asking.label),
		actionsColumn(items),
	];
};

type FilterProps = {
	filters: MarketFilters;
	setFilters: (filters: MarketFilters) => void;
};

const AffordableFilter = ({ filters, setFilters }: FilterProps) => (
	<CheckboxGroup
		label={copy.freeAgents.filters.label}
		options={[{ id: AFFORDABLE, label: copy.freeAgents.filters.affordable }]}
		value={filters.affordable ? [AFFORDABLE] : []}
		onChange={(next) =>
			setFilters({ ...filters, affordable: next.includes(AFFORDABLE) })
		}
	/>
);

const FilterBar = ({
	props,
	filters,
	setFilters,
}: FilterProps & { props: Props }) => (
	<Cluster gap="sm">
		<AffordableFilter filters={filters} setFilters={setFilters} />
		<PositionSelect
			value={filters.pos}
			onChange={(pos) => setFilters({ ...filters, pos })}
			positions={props.market.positions.map((slot) => slot.pos)}
		/>
	</Cluster>
);

type MarketPanelProps = FilterProps & {
	props: Props;
	open: boolean;
	negotiate: Negotiate;
};

const useMarketPanelTable = (panel: MarketPanelProps) => {
	const { props, filters } = panel;
	const rules = useCapRules(props);
	const { table } = useMarketTable({
		players: props.market.players.filter(
			(p) => !p.signing && matchesFilters(p, filters, rules),
		),
		columns: useColumns(props, panel.open, panel.negotiate),
		empty:
			filters.pos === ALL_POSITIONS && !filters.affordable
				? EMPTY.players
				: EMPTY.filtered("players"),
		resetKey: JSON.stringify(filters),
	});
	return table;
};

const MarketPanel = (panel: MarketPanelProps) => {
	const { props, filters, setFilters } = panel;
	const table = useMarketPanelTable(panel);
	const actions = (
		<FilterBar props={props} filters={filters} setFilters={setFilters} />
	);
	return (
		<Panel title={copy.freeAgents.panels.available} flush actions={actions}>
			{table}
		</Panel>
	);
};

const PositionRail = ({
	props,
	filters,
	setFilters,
}: FilterProps & { props: Props }) => (
	<Positions
		slots={props.market.positions}
		active={filters.pos}
		onSelect={(pos) =>
			setFilters({
				...filters,
				pos: pos === filters.pos ? ALL_POSITIONS : pos,
			})
		}
	/>
);

type LayoutProps = FilterProps & { props: Props; children: ReactNode };

const MarketLayout = ({
	props,
	filters,
	setFilters,
	children,
}: LayoutProps) => (
	<Grid>
		<GridColumn span={9}>{children}</GridColumn>
		<GridColumn span={3}>
			<PositionRail props={props} filters={filters} setFilters={setFilters} />
			<RecentSignings players={props.market.players} />
		</GridColumn>
	</Grid>
);

const INITIAL_FILTERS: MarketFilters = {
	pos: ALL_POSITIONS,
	affordable: false,
};

const useDesk = () => {
	const { teamInfoCache, userTid, phase } = useLocal([
		"teamInfoCache",
		"userTid",
		"phase",
	]);
	const [filters, setFilters] = useState(INITIAL_FILTERS);
	const colors = teamInfoCache[userTid]?.colors ?? [];
	const open = canSignFreeAgentsInPhase(phase);
	return { filters, setFilters, accent: teamAccentVars(colors), open };
};

// The free agent market as a general manager shops it: who is worth signing, who will talk, and what fits under the cap
const MarketPage = ({ props }: { props: Props }) => {
	useTitleBar({ title: copy.freeAgents.pageTitle, hideBar: true });
	const { filters, setFilters, accent, open } = useDesk();
	const modal = useNegotiationModal();
	const rules = useCapRules(props);
	return (
		<Page accent={accent}>
			<Header props={props} rules={rules} open={open} />
			<MarketLayout props={props} filters={filters} setFilters={setFilters}>
				<MarketPanel
					{...{ props, open, filters, setFilters }}
					negotiate={modal.negotiate}
				/>
			</MarketLayout>
			<NegotiationModal {...modal.props} />
		</Page>
	);
};

// Past free agencies and the full list of this one's deals live on their own page, so the market only shows who can still be signed
const FreeAgents = (view: View<"freeAgents">) => {
	const seasons = useSeasonsFreeAgents().map((option) => ({
		key: option.key === "current" ? ("current" as const) : Number(option.key),
		label: typeof option.label === "string" ? option.label : "",
	}));
	const props = { ...view, market: view.footballMarket };
	return props.type === "signed" || props.season !== "current" ? (
		<Signings props={props} seasons={seasons} />
	) : (
		<MarketPage props={props} />
	);
};

export default FreeAgents;
