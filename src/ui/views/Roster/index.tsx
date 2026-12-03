import { copy, fill } from "../../copy.ts";
import PastSeasonRoster from "./PastSeasonRoster.tsx";
import { NoteButton } from "../../components/NoteDialog.tsx";
import { markOfInfo } from "../../util/teamMark.ts";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import { useState, type ReactNode } from "react";
import type {
	FootballRoster as RosterModel,
	RosterPlayer,
} from "@fne/football";
import type { View } from "@fne/contract";
import { CheckboxGroup, Grid, GridColumn, Page, Tabs } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { useLocal } from "../../util/local.ts";
import { useRosterTitleBar } from "./useRosterTitleBar.ts";
import { playerActions } from "./actions.ts";
import {
	AgeProfile,
	AvailableDepth,
	PositionalSpending,
	TalentAllocation,
} from "./Charts.tsx";
import {
	DEFAULT_COLUMNS,
	columnCatalog,
	pickColumns,
	type RosterColumn,
} from "./columns.tsx";
import { RosterHeader } from "./Header.tsx";
import { InjuryReport } from "./InjuryReport.tsx";
import { PlayerSheet } from "./PlayerSheet.tsx";
import { MedicalPolicy } from "./MedicalPolicy.tsx";
import {
	ALL_POSITIONS,
	TABS,
	visibleRows,
	type RosterTab,
	type SortValue,
} from "./model.ts";
import { PositionTables } from "./Performance.tsx";
import { useCustomColumns, useWorkspaceState } from "./useRosterState.ts";
import { Workspace, type WorkspaceState } from "./Workspace.tsx";

type Props = View<"roster"> & { roster: RosterModel };

type Context = {
	props: Props;
	colors: [string, string, string] | undefined;
	roster: RosterModel;
	rows: RosterPlayer[];
	catalog: RosterColumn[];
	state: WorkspaceState;
};

const LOCKED = new Set(["player"]);

// Any stat column of any position sorts by its key, so the catalog only has to know the shared columns
const sortValueFor = (catalog: RosterColumn[], key: string) =>
	catalog.find((column) => column.key === key)?.sortValue ??
	((p: RosterPlayer): SortValue => p.stats[key]);

const CustomColumns = ({
	catalog,
	value,
	onChange,
}: {
	catalog: RosterColumn[];
	value: string[];
	onChange: (value: string[]) => void;
}) => (
	<CheckboxGroup
		label={copy.roster.columnsLabel}
		options={catalog.map((column) => ({
			id: column.key,
			label: column.name,
			locked: LOCKED.has(column.key),
		}))}
		value={value}
		onChange={(next) =>
			onChange(
				catalog
					.map((column) => column.key)
					.filter((key) => next.includes(key) || LOCKED.has(key)),
			)
		}
	/>
);

const WithPlayerSheet = ({ ctx, main }: { ctx: Context; main: ReactNode }) => (
	<>
		{main}
		<PlayerSheet
			player={ctx.roster.players.find((p) => p.pid === ctx.state.selected)}
			roster={ctx.roster}
			actions={playerActions(ctx.roster, ctx.props.season)}
			colors={ctx.colors}
			onClose={ctx.state.clearSelection}
		/>
	</>
);

const TableBody = ({
	ctx,
	keys,
	extra,
}: {
	ctx: Context;
	keys: string[];
	extra?: ReactNode;
}) => (
	<WithPlayerSheet
		ctx={ctx}
		main={
			<Workspace
				roster={ctx.roster}
				rows={ctx.rows}
				columns={pickColumns(ctx.catalog, keys)}
				state={ctx.state}
				extra={extra}
				span={12}
			/>
		}
	/>
);

const CustomBody = ({ ctx }: { ctx: Context }) => {
	const [keys, setKeys] = useCustomColumns(DEFAULT_COLUMNS.custom);
	return (
		<TableBody
			ctx={ctx}
			keys={keys}
			extra={
				<CustomColumns catalog={ctx.catalog} value={keys} onChange={setKeys} />
			}
		/>
	);
};

const activePos = (ctx: Context) =>
	ctx.state.filters.pos === ALL_POSITIONS ? undefined : ctx.state.filters.pos;

const TAB_BODY: Record<RosterTab, (ctx: Context) => ReactNode> = {
	overview: (ctx) => <TableBody ctx={ctx} keys={DEFAULT_COLUMNS.overview} />,
	performance: (ctx) => (
		<WithPlayerSheet
			ctx={ctx}
			main={
				<GridColumn span={12}>
					<PositionTables
						roster={ctx.roster}
						rows={ctx.rows}
						catalog={ctx.catalog}
						state={ctx.state}
					/>
				</GridColumn>
			}
		/>
	),
	contracts: (ctx) => (
		<>
			<PositionalSpending
				roster={ctx.roster}
				active={activePos(ctx)}
				span={5}
			/>
			<TalentAllocation
				players={ctx.rows}
				selected={ctx.state.selected}
				onSelect={ctx.state.onSelect}
				span={7}
			/>
			<TableBody ctx={ctx} keys={DEFAULT_COLUMNS.contracts} />
		</>
	),
	development: (ctx) => (
		<>
			<AgeProfile players={ctx.rows} span={12} />
			<TableBody ctx={ctx} keys={DEFAULT_COLUMNS.development} />
		</>
	),
	health: (ctx) => (
		<>
			<AvailableDepth roster={ctx.roster} span={7} />
			<GridColumn span={5}>
				<MedicalPolicy
					tid={ctx.props.tid}
					policy={ctx.roster.medical}
					editable={ctx.roster.own}
				/>
				<InjuryReport players={ctx.roster.players} />
			</GridColumn>
			<TableBody ctx={ctx} keys={DEFAULT_COLUMNS.health} />
		</>
	),
	custom: (ctx) => <CustomBody ctx={ctx} />,
};

const useRosterContext = (props: Props): Context => {
	const { roster } = props;
	const raw = useWorkspaceState();
	const catalog = columnCatalog(roster);
	const rows = visibleRows(
		roster.players,
		raw.filters,
		raw.sort,
		sortValueFor(catalog, raw.sort.key),
		raw.layout === "grouped",
	);
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return {
		props,
		colors: teamInfoCache[props.tid]?.colors,
		roster,
		rows,
		catalog,
		state: raw,
	};
};

const recordOf = ({ t, playoffsByConf }: Props) => ({
	won: t.seasonAttrs.won,
	lost: t.seasonAttrs.lost,
	tied: t.seasonAttrs.tied,
	rank: t.rank,
	byConf: Boolean(playoffsByConf),
});

const RosterPickers = ({
	tid,
	season,
	note,
}: {
	tid: number;
	season: number;
	note: string | undefined;
}) => (
	<>
		<NoteButton
			info={{ type: "teamSeason", tid, season }}
			note={note}
			title={fill(copy.roster.noteTitle, { season })}
		/>
		<TeamSelect
			value={tid}
			onChange={(_, slug) => navigateLeague(["roster", slug, season])}
		/>
		<SeasonSelect
			value={season}
			onChange={(next) => navigateLeague(["roster", teamSlug(tid), next])}
		/>
	</>
);

// A football operations workspace: the team at a glance, a filterable roster that opens a player in a side sheet, and one analysis per tab
const CurrentRoster = (props: Props) => {
	const [tab, setTab] = useState<RosterTab>("overview");
	const ctx = useRosterContext(props);
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	useRosterTitleBar({ ...props, hideBar: true });
	const info = teamInfoCache[props.tid];
	const togglePos = (pos: string) =>
		ctx.state.setFilters({
			...ctx.state.filters,
			pos: ctx.state.filters.pos === pos ? ALL_POSITIONS : pos,
		});
	return (
		<Page accent={teamAccentVars(info?.colors ?? [])}>
			<RosterHeader
				roster={props.roster}
				team={markOfInfo(info)}
				colors={info?.colors}
				title={`${props.t.region} ${props.t.name}`}
				record={recordOf(props)}
				activePos={activePos(ctx)}
				onPos={togglePos}
				actions={
					<RosterPickers
						tid={props.tid}
						season={props.season}
						note={props.t.seasonAttrs.note}
					/>
				}
				note={props.t.seasonAttrs.note}
				tabs={
					<Tabs
						label={copy.roster.tabs.label}
						items={TABS}
						value={tab}
						onChange={setTab}
					/>
				}
			/>
			<Grid>{TAB_BODY[tab](ctx)}</Grid>
		</Page>
	);
};

// The current season has its own workspace, past seasons keep the shared table
const Roster = (props: View<"roster">) =>
	props.footballRoster ? (
		<CurrentRoster {...props} roster={props.footballRoster} />
	) : (
		<PastSeasonRoster {...props} />
	);

export default Roster;
