import type { View } from "@fne/contract";
import type {
	FootballMarket,
	MarketPlayer,
} from "../../../common/footballMarket.ts";
import {
	Button,
	CheckboxGroup,
	ExplorerLayout,
	FilterBar,
	Grid,
	GridColumn,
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
import {
	availability,
	sign,
	signBlock,
	type MarketActionContext,
} from "./actions.ts";
import {
	contractColumns,
	moodColumn,
	playerColumns,
	type MarketColumn,
} from "./columns.tsx";
import { MarketSheet } from "./MarketSheet.tsx";
import {
	PositionSelect,
	useMarketTable,
	useOpenPlayer,
} from "./MarketTable.tsx";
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

// The cap context comes first, because every signing is judged against it
const factsOf = (props: Props, rules: CapRules): DetailPair[] => [
	{
		label: copy.terms.capSpace.label,
		value: rules.noCap ? copy.freeAgents.facts.noCap : money(rules.space),
	},
	{ label: copy.market.tiles.openSpots, value: props.numRosterSpots },
	{ label: copy.terms.payroll.label, value: moneyMillions(props.payroll) },
	{ ...copy.terms.rosterNeeds, value: needsText(props.market.positions) },
];

const useActionContext = (
	props: Props,
	state: FreeAgentsState,
	negotiate: (pid: number) => Promise<void>,
): MarketActionContext => {
	const { gameSimInProgress, spectator, season } = useLocal([
		"gameSimInProgress",
		"spectator",
		"season",
	]);
	const closed = spectator
		? copy.freeAgents.restrictions.spectator
		: state.open
			? undefined
			: copy.freeAgents.restrictions.closed;
	return {
		rules: useCapRules(props),
		busy: gameSimInProgress,
		season,
		negotiate,
		lock: closed,
	};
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

const columnsOf = (props: Props): MarketColumn[] => [
	...playerColumns(references(props)),
	moodColumn,
	...contractColumns(copy.market.columns.asking.label),
];

// One quiet Sign beside each row, which says why it is unavailable instead of hiding. A closed market says it once in the header and the sheet, so its rows carry no button
const signAction = (ctx: MarketActionContext) => (p: MarketPlayer) =>
	ctx.lock ? null : (
		<Button
			variant="quiet"
			{...availability(signBlock(p, ctx))}
			onClick={() => void sign(p)}
		>
			{copy.market.actions.sign}
		</Button>
	);

type MarketProps = ScreenProps & { ctx: MarketActionContext };

const useMarket = ({ props, state, ctx }: MarketProps) => {
	const [open, setOpen] = useOpenPlayer();
	const available = props.market.players.filter((p) => !p.signing);
	const shown = available.filter((p) =>
		matchesFilters(p, state.filters, ctx.rules),
	);
	const { table } = useMarketTable({
		players: shown,
		columns: columnsOf(props),
		empty: isFiltered(state) ? EMPTY.filtered("players") : EMPTY.players,
		resetKey: state.resetKey,
		name: "available",
		inspect: { open, onOpen: setOpen, name: (p) => p.name },
		rowActions: signAction(ctx),
	});
	return {
		table,
		shown: shown.length,
		total: available.length,
		open: available.find((p) => p.pid === open),
		close: () => setOpen(undefined),
	};
};

type Listing = ReturnType<typeof useMarket>;

const MarketPanel = ({ listing }: { listing: Listing }) => (
	<Panel
		title={copy.freeAgents.panels.available}
		sub={fill(copy.freeAgents.panels.shownOfTotal, {
			shown: listing.shown,
			total: listing.total,
		})}
		flush
	>
		{listing.table}
	</Panel>
);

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

// The roster by position and the going rate sit under the list, where a thin position and a price are checked after a candidate is found
const Context = ({ props, state }: ScreenProps) => (
	<Grid>
		<GridColumn span={6}>
			<RosterPanel props={props} state={state} />
		</GridColumn>
		<GridColumn span={6}>
			<RecentSignings players={props.market.players} />
		</GridColumn>
	</Grid>
);

// The free agent market as a general manager shops it: what the cap and the roster allow first, then who is worth signing and who will talk
const MarketScreen = ({ props }: { props: Props }) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const state = useFreeAgentsState();
	const modal = useNegotiationModal();
	const ctx = useActionContext(props, state, modal.negotiate);
	const listing = useMarket({ props, state, ctx });
	const restrictions = useRestrictions(props, state.open);
	return (
		<ExplorerLayout
			header={{
				title: copy.freeAgents.title,
				context: restrictions.length > 0 ? restrictions.join(". ") : undefined,
				facts: factsOf(props, ctx.rules),
				accent: teamAccentVars(teamInfoCache[userTid]?.colors ?? []),
			}}
			filters={<MarketFilters props={props} state={state} />}
		>
			<MarketPanel listing={listing} />
			<Context props={props} state={state} />
			<MarketSheet
				player={listing.open}
				positions={props.market.positions}
				cap={{
					space: ctx.rules.space,
					noCap: ctx.rules.noCap,
					spots: props.numRosterSpots,
				}}
				mode="sign"
				ctx={ctx}
				onClose={listing.close}
			/>
			<NegotiationModal {...modal.props} />
		</ExplorerLayout>
	);
};

// Past free agencies and the full list of this one's deals live on their own page, so the market only shows who can still be signed
const FreeAgents = (view: View<"freeAgents">) => {
	const props = { ...view, market: view.footballMarket };
	return props.type === "signed" || props.season !== "current" ? (
		<Signings props={props} />
	) : (
		<MarketScreen props={props} />
	);
};

export default FreeAgents;
