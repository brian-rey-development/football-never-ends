import { PHASE } from "../../../common/constants.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import type { View } from "@fne/contract";
import {
	Cluster,
	ExplorerLayout,
	FilterBar,
	Panel,
	Select,
	Text,
	TextLink,
	teamAccentVars,
	type DetailPair,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { viewingActions } from "./actions.ts";
import { signingColumns } from "./columns.tsx";
import { PositionSelect, useMarketTable } from "./MarketTable.tsx";
import { ALL_POSITIONS, matchesSearch, signingsLabel } from "./model.ts";
import {
	seasonLabel,
	useFreeAgencySeasons,
	type SeasonOption,
} from "./seasons.ts";
import {
	useFreeAgentsState,
	type FreeAgentsState,
} from "./useFreeAgentsState.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import { money } from "../../components/domain/money.ts";

type Props = View<"freeAgents"> & { market: { players: MarketPlayer[] } };

const parseSeason = (value: string): Props["season"] =>
	value === "current" ? "current" : Number(value);

type PickerProps = { value: Props["season"]; options: SeasonOption[] };

const SeasonPicker = ({ value, options }: PickerProps) => (
	<Select
		aria-label={copy.freeAgents.seasonPicker.label}
		value={value}
		onChange={(e) =>
			navigateLeague(["free_agents", "signed", parseSeason(e.target.value)])
		}
	>
		{options.map((option) => (
			<option key={option.key} value={option.key}>
				{option.label}
			</option>
		))}
	</Select>
);

// A free agency runs from the playoffs of one season to the next one's, so before the playoffs the current market is last year's
const useOffseasonLabel = (props: Props) => {
	const { season, phase } = useLocal(["season", "phase"]);
	if (props.season !== "current") {
		return fill(copy.freeAgents.offseason.seasonLabel, {
			label: seasonLabel(props.season),
		});
	}
	const year = phase >= PHASE.PLAYOFFS ? season : season - 1;
	return fill(
		signingsLabel(phase) === copy.freeAgents.offseason.current
			? copy.freeAgents.offseason.currentLabel
			: copy.freeAgents.offseason.sinceLabel,
		{ year },
	);
};

const biggestDeal = (biggest: MarketPlayer | undefined) =>
	biggest ? (
		<>
			{money(biggest.asking)}{" "}
			<Text tone="muted">
				{fill(copy.freeAgents.facts.biggestDeal.note, {
					name: biggest.name,
					pos: biggest.pos,
				})}
			</Text>
		</>
	) : (
		copy.freeAgents.facts.none
	);

const factsOf = (signings: readonly MarketPlayer[]): DetailPair[] => [
	{ label: copy.terms.signings.label, value: signings.length },
	{
		...copy.freeAgents.facts.totalSalary,
		value: money(signings.reduce((sum, p) => sum + p.asking, 0)),
	},
	{
		label: copy.freeAgents.facts.biggestDeal.label,
		value: biggestDeal(signings.toSorted((a, b) => b.asking - a.asking)[0]),
	},
];

const signed = (props: Props) => props.market.players.filter((p) => p.signing);

const useHeader = (props: Props) => {
	const seasons = useFreeAgencySeasons();
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return {
		title: copy.freeAgents.signingsTitle,
		context: useOffseasonLabel(props),
		facts: factsOf(signed(props)),
		accent: teamAccentVars(teamInfoCache[userTid]?.colors ?? []),
		actions: (
			<Cluster gap="md">
				<SeasonPicker value={props.season} options={seasons} />
				<TextLink href={helpers.leagueUrl(["free_agents"])}>
					{copy.freeAgents.links.freeAgents}
				</TextLink>
			</Cluster>
		),
	};
};

type PanelProps = { props: Props; state: FreeAgentsState };

const SigningsFilters = ({ props, state }: PanelProps) => (
	<FilterBar>
		<PositionSelect
			value={state.filters.pos}
			onChange={(pos) => state.setFilters({ ...state.filters, pos })}
			positions={[...new Set(signed(props).map((p) => p.pos))]}
		/>
	</FilterBar>
);

const useSigningsTable = ({ props, state }: PanelProps) => {
	const { season } = useLocal(["season"]);
	const all = state.filters.pos === ALL_POSITIONS;
	return useMarketTable({
		name: "signings",
		players: signed(props).filter((p) => matchesSearch(p, state.filters)),
		columns: signingColumns(viewingActions(season)),
		empty: all ? copy.freeAgents.empty.signings : EMPTY.filtered("players"),
		initialSort: "asking",
		initialDir: "desc",
		resetKey: state.resetKey,
	}).table;
};

const SigningsPanel = (panel: PanelProps) => {
	const table = useSigningsTable(panel);
	return (
		<Panel title={copy.terms.signings.label} flush>
			{table}
		</Panel>
	);
};

// Every contract signed in one free agency, biggest first, the going rate by position and age
export const Signings = ({ props }: { props: Props }) => {
	const state = useFreeAgentsState();
	return (
		<ExplorerLayout
			header={useHeader(props)}
			filters={<SigningsFilters props={props} state={state} />}
		>
			<SigningsPanel props={props} state={state} />
		</ExplorerLayout>
	);
};
