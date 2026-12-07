import { copy, fill } from "../../copy.ts";
import PastSeasonRoster from "./PastSeasonRoster.tsx";
import { NoteButton } from "../../components/NoteDialog.tsx";
import { markOfInfo } from "../../util/teamMark.ts";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import type { ReactNode } from "react";
import type { FootballRoster as RosterModel } from "@fne/football";
import type { View } from "@fne/contract";
import { ExplorerLayout, Grid, GridColumn, TeamMark, Tabs } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { useLocal } from "../../util/local.ts";
import { playerActions } from "./actions.ts";
import {
	AgeProfile,
	AvailableDepth,
	PositionalSpending,
	TalentAllocation,
} from "./Charts.tsx";
import { DEFAULT_COLUMNS, columnCatalog, pickColumns } from "./columns.tsx";
import { rosterFacts, type TeamRecord } from "./Header.tsx";
import { InjuryReport } from "./InjuryReport.tsx";
import { MedicalPolicy } from "./MedicalPolicy.tsx";
import { ALL_POSITIONS, TABS, type RosterTab } from "./model.ts";
import { PlayerSheet } from "./PlayerSheet.tsx";
import { PositionTables } from "./Performance.tsx";
import { RosterFilters, RosterTable } from "./RosterTable.tsx";
import { useRosterState, type RosterState } from "./useRosterState.ts";

type Props = View<"roster"> & { roster: RosterModel };

type TabProps = { props: Props; state: RosterState };

const activePos = (state: RosterState) =>
	state.filters.pos === ALL_POSITIONS ? undefined : state.filters.pos;

const useTable = ({ props, state }: TabProps) => {
	const { roster, season } = props;
	const catalog = columnCatalog(roster, season);
	const actions = playerActions(roster, season);
	const table = (keys: string[], hidden?: string[]) => (
		<RosterTable
			key={state.tab}
			roster={roster}
			state={state}
			columns={pickColumns(catalog, keys)}
			hidden={hidden}
			actions={actions}
		/>
	);
	return { catalog, table };
};

const Contracts = ({ props, state }: TabProps) => (
	<Grid>
		<PositionalSpending
			roster={props.roster}
			active={activePos(state)}
			span={5}
		/>
		<TalentAllocation
			players={props.roster.players}
			selected={state.open}
			onSelect={state.setOpen}
			span={7}
		/>
	</Grid>
);

const Health = ({ props }: TabProps) => (
	<Grid>
		<AvailableDepth roster={props.roster} span={7} />
		<GridColumn span={5}>
			<MedicalPolicy
				tid={props.tid}
				policy={props.roster.medical}
				editable={props.roster.own}
			/>
			<InjuryReport players={props.roster.players} />
		</GridColumn>
	</Grid>
);

const TabBody = (tabProps: TabProps) => {
	const { props, state } = tabProps;
	const { catalog, table } = useTable(tabProps);
	const allKeys = catalog.map((c) => c.key);
	const body: Record<RosterTab, ReactNode> = {
		overview: table(DEFAULT_COLUMNS.overview),
		performance: (
			<PositionTables roster={props.roster} catalog={catalog} state={state} />
		),
		contracts: (
			<>
				{table(DEFAULT_COLUMNS.contracts)}
				<Contracts {...tabProps} />
			</>
		),
		development: (
			<>
				{table(DEFAULT_COLUMNS.development)}
				<Grid>
					<AgeProfile players={props.roster.players} span={12} />
				</Grid>
			</>
		),
		health: (
			<>
				{table(DEFAULT_COLUMNS.health)}
				<Health {...tabProps} />
			</>
		),
		custom: table(
			allKeys,
			allKeys.filter((key) => !DEFAULT_COLUMNS.custom.includes(key)),
		),
	};
	return body[state.tab];
};

const recordOf = ({ t, playoffsByConf }: Props): TeamRecord => ({
	won: t.seasonAttrs.won,
	lost: t.seasonAttrs.lost,
	tied: t.seasonAttrs.tied,
	rank: t.rank,
	byConf: Boolean(playoffsByConf),
});

const RosterPickers = ({ props }: { props: Props }) => (
	<>
		<NoteButton
			info={{ type: "teamSeason", tid: props.tid, season: props.season }}
			note={props.t.seasonAttrs.note}
			title={fill(copy.roster.noteTitle, { season: props.season })}
		/>
		<TeamSelect
			value={props.tid}
			onChange={(_, slug) => navigateLeague(["roster", slug, props.season])}
		/>
		<SeasonSelect
			value={props.season}
			onChange={(next) => navigateLeague(["roster", teamSlug(props.tid), next])}
		/>
	</>
);

// Explorer: the roster as one dense table with a tab per question the GM asks of it. The player opens in a side sheet, so the table keeps its place
const CurrentRoster = (props: Props) => {
	const state = useRosterState();
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[props.tid];
	const { roster } = props;
	return (
		<ExplorerLayout
			header={{
				title: copy.roster.title,
				context: fill(copy.roster.context, {
					team: `${props.t.region} ${props.t.name}`,
					season: props.season,
				}),
				media: <TeamMark team={markOfInfo(info)} size="lg" />,
				facts: rosterFacts(roster, recordOf(props)),
				actions: <RosterPickers props={props} />,
				accent: teamAccentVars(info?.colors ?? []),
				tabs: (
					<Tabs
						label={copy.roster.tabs.label}
						items={TABS}
						value={state.tab}
						onChange={state.setTab}
					/>
				),
			}}
			filters={<RosterFilters roster={roster} state={state} />}
		>
			<TabBody props={props} state={state} />
			<PlayerSheet
				player={roster.players.find((p) => p.pid === state.open)}
				roster={roster}
				actions={playerActions(roster, props.season)}
				colors={info?.colors}
				onClose={() => state.setOpen(undefined)}
			/>
		</ExplorerLayout>
	);
};

// The current season has its own screen, past seasons keep the shared table
const Roster = (props: View<"roster">) =>
	props.footballRoster ? (
		<CurrentRoster {...props} roster={props.footballRoster} />
	) : (
		<PastSeasonRoster {...props} />
	);

export default Roster;
