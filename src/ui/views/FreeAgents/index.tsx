import type { View } from "@fne/contract";
import type { FootballMarket } from "../../../common/footballMarket.ts";
import {
	CheckboxGroup,
	FilterBar,
	Grid,
	GridColumn,
	Page,
	PageHeader,
	Panel,
	SearchField,
	teamAccentVars,
	type DetailPair,
} from "@fne/ui";
import {
	NegotiationModal,
	useNegotiationModal,
} from "../../components/NegotiationModal.tsx";
import { EMPTY } from "../../components/domain/empty.ts";
import { money, moneyMillions } from "../../components/domain/money.ts";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { signingActions, viewingActions } from "./actions.ts";
import { marketColumns } from "./columns.tsx";
import { PositionSelect, useMarketTable } from "./MarketTable.tsx";
import {
	ALL_POSITIONS,
	matchesFilters,
	rosterNeeds,
	type CapRules,
} from "./model.ts";
import { Positions } from "./Positions.tsx";
import { RecentSignings } from "./RecentSignings.tsx";
import { Signings } from "./Signings.tsx";
import {
	useCapRules,
	useFreeAgentsState,
	type FreeAgentsState,
} from "./useFreeAgentsState.ts";

type Props = View<"freeAgents"> & { market: FootballMarket };

type ScreenProps = { props: Props; state: FreeAgentsState };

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

const MAX_NEEDS_SHOWN = 3;

const needsText = (slots: Props["market"]["positions"]) => {
	const needs = rosterNeeds(slots);
	const hidden = needs.length - MAX_NEEDS_SHOWN;
	if (needs.length === 0) {
		return copy.freeAgents.facts.none;
	}
	const shown = needs.slice(0, MAX_NEEDS_SHOWN).join(", ");
	return hidden > 0
		? `${shown} ${fill(copy.freeAgents.facts.moreNeeds, { count: hidden })}`
		: shown;
};

const factsOf = (props: Props, rules: CapRules): DetailPair[] => [
	{
		label: copy.terms.capSpace.label,
		value: rules.noCap ? copy.freeAgents.facts.noCap : money(rules.space),
	},
	{ label: copy.terms.payroll.label, value: moneyMillions(props.payroll) },
	{ label: copy.market.tiles.openSpots, value: props.numRosterSpots },
	{ ...copy.terms.rosterNeeds, value: needsText(props.market.positions) },
];

const Header = ({ props, state }: ScreenProps) => {
	const restrictions = useRestrictions(props, state.open);
	return (
		<PageHeader
			title={copy.freeAgents.title}
			meta={restrictions.length > 0 ? restrictions.join(". ") : undefined}
			facts={factsOf(props, useCapRules(props))}
		/>
	);
};

type Negotiate = (pid: number) => Promise<void>;

const useItemsFor = (props: Props, open: boolean, negotiate: Negotiate) => {
	const { gameSimInProgress, spectator, season } = useLocal([
		"gameSimInProgress",
		"spectator",
		"season",
	]);
	const rules = useCapRules(props);
	return open && !spectator
		? signingActions({ rules, busy: gameSimInProgress, season, negotiate })
		: viewingActions(season);
};

const AFFORDABLE = "affordable";

const NameSearch = ({ state }: { state: FreeAgentsState }) => (
	<SearchField
		label={copy.freeAgents.filters.search}
		placeholder={copy.freeAgents.filters.search}
		value={state.filters.query}
		onChange={(query) => state.setFilters({ ...state.filters, query })}
	/>
);

const AffordableFilter = ({ state }: { state: FreeAgentsState }) => (
	<CheckboxGroup
		label={copy.freeAgents.filters.label}
		options={[{ id: AFFORDABLE, label: copy.freeAgents.filters.affordable }]}
		value={state.filters.affordable ? [AFFORDABLE] : []}
		onChange={(next) =>
			state.setFilters({
				...state.filters,
				affordable: next.includes(AFFORDABLE),
			})
		}
	/>
);

const MarketFilters = ({ props, state }: ScreenProps) => (
	<FilterBar search={<NameSearch state={state} />}>
		<AffordableFilter state={state} />
		<PositionSelect
			value={state.filters.pos}
			onChange={(pos) => state.setFilters({ ...state.filters, pos })}
			positions={props.market.positions.map((slot) => slot.pos)}
		/>
	</FilterBar>
);

const isFiltered = ({ filters }: FreeAgentsState) =>
	filters.pos !== ALL_POSITIONS || filters.affordable || filters.query !== "";

const references = (props: Props) =>
	Object.fromEntries(
		props.market.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);

type MarketProps = ScreenProps & { negotiate: Negotiate };

const useMarket = ({ props, state, negotiate }: MarketProps) => {
	const rules = useCapRules(props);
	const available = props.market.players.filter((p) => !p.signing);
	const shown = available.filter((p) =>
		matchesFilters(p, state.filters, rules),
	);
	const { table } = useMarketTable({
		players: shown,
		columns: marketColumns(
			references(props),
			useItemsFor(props, state.open, negotiate),
		),
		empty: isFiltered(state) ? EMPTY.filtered("players") : EMPTY.players,
		resetKey: state.resetKey,
	});
	return { table, shown: shown.length, total: available.length };
};

const MarketPanel = (market: MarketProps) => {
	const { table, shown, total } = useMarket(market);
	return (
		<Panel
			title={copy.freeAgents.panels.available}
			meta={fill(copy.freeAgents.panels.shownOfTotal, { shown, total })}
			flush
		>
			<MarketFilters props={market.props} state={market.state} />
			{table}
		</Panel>
	);
};

const RosterPanel = ({ props, state }: ScreenProps) => (
	<Positions
		slots={props.market.positions}
		active={state.filters.pos}
		onSelect={(pos) =>
			state.setFilters({
				...state.filters,
				pos: pos === state.filters.pos ? ALL_POSITIONS : pos,
			})
		}
	/>
);

const MarketGrid = ({ props, state, negotiate }: MarketProps) => (
	<Grid>
		<GridColumn span={9}>
			<MarketPanel props={props} state={state} negotiate={negotiate} />
		</GridColumn>
		<GridColumn span={3}>
			<RosterPanel props={props} state={state} />
			<RecentSignings players={props.market.players} />
		</GridColumn>
	</Grid>
);

// The free agent market as a general manager shops it: who is worth signing, who will talk, and what fits under the cap
const MarketPage = ({ props }: { props: Props }) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const state = useFreeAgentsState();
	const modal = useNegotiationModal();
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<Header props={props} state={state} />
			<MarketGrid props={props} state={state} negotiate={modal.negotiate} />
			<NegotiationModal {...modal.props} />
		</Page>
	);
};

// Past free agencies and the full list of this one's deals live on their own page, so the market only shows who can still be signed
const FreeAgents = (view: View<"freeAgents">) => {
	const props = { ...view, market: view.footballMarket };
	return props.type === "signed" || props.season !== "current" ? (
		<Signings props={props} />
	) : (
		<MarketPage props={props} />
	);
};

export default FreeAgents;
