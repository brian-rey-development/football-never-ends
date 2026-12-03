import { useState } from "react";
import { PHASE } from "../../../common/constants.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import type { View } from "@fne/contract";
import {
	Cluster,
	EntityHeader,
	Page,
	Panel,
	Select,
	StatGrid,
	TeamMark,
	TextLink,
	type StatItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { viewingActions } from "./actions.ts";
import {
	actionsColumn,
	contractColumns,
	playerColumns,
	signedColumn,
	type MarketColumn,
} from "./columns.tsx";
import { PositionSelect, useMarketTable } from "./MarketTable.tsx";
import { ALL_POSITIONS, signingsLabel } from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import { money } from "../../components/domain/money.ts";

type Props = View<"freeAgents"> & { market: { players: MarketPlayer[] } };

type SeasonOption = { key: Props["season"]; label: string };

const parseSeason = (value: string): Props["season"] =>
	value === "current" ? "current" : Number(value);

type PickerProps = { value: Props["season"]; options: SeasonOption[] };

const SeasonPicker = ({ value, options }: PickerProps) => {
	const { phase } = useLocal(["phase"]);
	return (
		<Select
			aria-label={copy.freeAgents.seasonPicker.label}
			value={value}
			onChange={(e) =>
				navigateLeague(["free_agents", "signed", parseSeason(e.target.value)])
			}
		>
			{options.map((option) => (
				<option key={option.key} value={option.key}>
					{option.key === "current" ? signingsLabel(phase) : option.label}
				</option>
			))}
		</Select>
	);
};

// A free agency runs from the playoffs of one season to the next one's, so before the playoffs the current market is last year's
const useOffseasonLabel = (props: Props, options: SeasonOption[]) => {
	const { season, phase } = useLocal(["season", "phase"]);
	if (props.season !== "current") {
		return fill(copy.freeAgents.offseason.seasonLabel, {
			label: options.find((o) => o.key === props.season)?.label ?? "",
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

const summaryItems = (signings: readonly MarketPlayer[]): StatItem[] => {
	const biggest = signings.toSorted((a, b) => b.asking - a.asking)[0];
	const total = signings.reduce((sum, p) => sum + p.asking, 0);
	return [
		{ label: copy.terms.signings.label, value: String(signings.length) },
		{
			...copy.freeAgents.tiles.totalSalary,
			value: money(total),
		},
		{
			label: copy.freeAgents.tiles.biggestDeal.label,
			value: biggest ? money(biggest.asking) : copy.freeAgents.tiles.none,
			note: biggest
				? fill(copy.freeAgents.tiles.biggestDeal.note, {
						name: biggest.name,
						pos: biggest.pos,
					})
				: undefined,
		},
	];
};

type PageProps = { props: Props; seasons: SeasonOption[] };

const HeaderActions = ({ props, seasons }: PageProps) => (
	<Cluster gap="md">
		<TextLink href={helpers.leagueUrl(["free_agents"])}>
			{copy.freeAgents.links.freeAgents}
		</TextLink>
		<SeasonPicker value={props.season} options={seasons} />
	</Cluster>
);

const Header = ({ props, seasons }: PageProps) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(teamInfoCache[userTid])} size="xl" />}
			context={useOffseasonLabel(props, seasons)}
			title={copy.freeAgents.header.signingsTitle}
			actions={<HeaderActions props={props} seasons={seasons} />}
			summary={<StatGrid items={summaryItems(signed(props))} size="sm" />}
		/>
	);
};

const signed = (props: Props) => props.market.players.filter((p) => p.signing);

const useColumns = (): MarketColumn[] => {
	const { season } = useLocal(["season"]);
	return [
		...playerColumns({}),
		...contractColumns(copy.terms.salary.label, copy.freeAgents.contractTip),
		signedColumn,
		actionsColumn(viewingActions(season)),
	];
};

const useSigningsTable = (players: MarketPlayer[], pos: string) =>
	useMarketTable({
		players: players.filter((p) => pos === ALL_POSITIONS || p.pos === pos),
		columns: useColumns(),
		empty:
			pos === ALL_POSITIONS
				? copy.freeAgents.empty.signings
				: EMPTY.filtered("players"),
		initialSort: "asking",
		initialDir: "desc",
		resetKey: pos,
	}).table;

const SigningsPanel = ({ props }: { props: Props }) => {
	const [pos, setPos] = useState(ALL_POSITIONS);
	const players = signed(props);
	const table = useSigningsTable(players, pos);
	const positions = [...new Set(players.map((p) => p.pos))];
	return (
		<Panel
			title={copy.terms.signings.label}
			flush
			actions={
				<PositionSelect value={pos} onChange={setPos} positions={positions} />
			}
		>
			{table}
		</Panel>
	);
};

// Every contract signed in one free agency, biggest first, the going rate by position and age
export const Signings = ({ props, seasons }: PageProps) => {
	useTitleBar({
		title: copy.freeAgents.signingsPageTitle,
		hideBar: true,
	});
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<Header props={props} seasons={seasons} />
			<SigningsPanel props={props} />
		</Page>
	);
};
