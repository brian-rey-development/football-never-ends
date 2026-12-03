import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useState } from "react";
import type { DepthPlayer, LineupSlot } from "@fne/football";
import type { View } from "@fne/contract";
import {
	Cluster,
	Table,
	EntityHeader,
	Grid,
	GridColumn,
	Menu,
	Page,
	Panel,
	Segmented,
	Select,
	StatGrid,
	Tabs,
	TeamMark,
	TextButton,
	type MenuItem,
	type StatItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { depthColumns, type TableMode } from "./columns.tsx";
import { Lineup } from "./Lineup.tsx";
import {
	POSITION_TABS,
	POSITION_TITLE,
	isBelowAverage,
	isOutOfPosition,
	isReturner,
	isShownByDefault,
	mergeShown,
} from "./model.ts";

type Props = View<"depth">;

const MODES = [
	{ id: "ratings" as const, label: copy.depth.modes.ratings },
	{ id: "stats" as const, label: copy.depth.modes.stats },
];

const MAX_LISTED = 4;

const goTo = (pos: string, tid: number) =>
	navigateLeague(["depth", pos, helpers.getTeamUrlPart(tid)]);

const slotList = (slots: LineupSlot[]) => {
	const names = slots.map((slot) => slot.slot);
	const extra = names.length - MAX_LISTED;
	return extra > 0
		? fill(copy.depth.summary.andMore, {
				names: names.slice(0, MAX_LISTED).join(", "),
				count: extra,
			})
		: names.join(", ");
};

const countItem = (label: string, slots: LineupSlot[]): StatItem => ({
	label,
	value: slots.length === 0 ? copy.players.shared.none : String(slots.length),
	note: slots.length === 0 ? undefined : slotList(slots),
});

const summaryItems = (lineup: LineupSlot[]): StatItem[] => [
	countItem(copy.depth.summary.belowAverage, lineup.filter(isBelowAverage)),
	countItem(
		copy.depth.summary.injured,
		lineup.filter((slot) => slot.injured),
	),
	countItem(copy.depth.summary.outOfPosition, lineup.filter(isOutOfPosition)),
];

const TeamSelect = ({ tid, pos }: { tid: number; pos: string }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const teams = teamInfoCache
		.map((t, i) => ({
			tid: i,
			name: `${t.region} ${t.name}`,
			disabled: t.disabled,
		}))
		.filter((t) => !t.disabled)
		.toSorted((a, b) => a.name.localeCompare(b.name));
	return (
		<Select
			aria-label={copy.terms.team.label}
			value={tid}
			onChange={(e) => goTo(pos, Number(e.target.value))}
		>
			{teams.map((t) => (
				<option key={t.tid} value={t.tid}>
					{t.name}
				</option>
			))}
		</Select>
	);
};

const toggleKeepSorted = async (tid: number, keep: boolean) => {
	if (keep) {
		await toWorker("main", "autoSortRoster", undefined);
	}
	await toWorker("main", "updateKeepRosterSorted", {
		tid,
		keepRosterSorted: keep,
	});
};

const sortItems = (props: Props): MenuItem[] => {
	const { pos } = props.footballDepth;
	const title = POSITION_TITLE[pos] ?? pos;
	return [
		{
			id: "pos",
			icon: "sort",
			label: fill(copy.depth.autoSort.position, {
				position: title.toLowerCase(),
			}),
			onSelect: () => void toWorker("main", "autoSortRoster", { pos }),
		},
		{
			id: "all",
			label: copy.depth.autoSort.all,
			icon: "sortAll",
			onSelect: () => void toWorker("main", "autoSortRoster", undefined),
		},
		{
			id: "keep",
			label: copy.depth.autoSort.keep,
			icon: "cycle",
			checked: props.keepRosterSorted,
			title: copy.depth.autoSort.keepTip,
			onSelect: () => void toggleKeepSorted(props.tid, !props.keepRosterSorted),
		},
	];
};

const Header = ({ props }: { props: Props }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[props.tid];
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(info)} size="xl" />}
			title={copy.depth.title}
			actions={
				<Cluster gap="sm">
					{props.editable ? (
						<Menu
							label={copy.depth.autoSort.label}
							trigger={copy.depth.autoSort.label}
							items={sortItems(props)}
						/>
					) : null}
					<TeamSelect tid={props.tid} pos={props.footballDepth.pos} />
				</Cluster>
			}
			summary={
				<StatGrid items={summaryItems(props.footballDepth.lineup)} size="sm" />
			}
			tabs={
				<Tabs
					label={copy.terms.position.label}
					items={POSITION_TABS}
					value={props.footballDepth.pos}
					onChange={(pos) => goTo(pos, props.tid)}
				/>
			}
		/>
	);
};

// The order shown right after a drag, kept until the worker sends the saved depth chart back
const useOrder = (players: DepthPlayer[]) => {
	const [local, setLocal] = useState<{
		from: DepthPlayer[];
		rows: DepthPlayer[];
	}>();
	const rows = local?.from === players ? local.rows : players;
	return {
		rows,
		setRows: (next: DepthPlayer[]) => setLocal({ from: players, rows: next }),
	};
};

const useShown = (props: Props, rows: DepthPlayer[]) => {
	const { pos, starters } = props.footballDepth;
	const [showAll, setShowAll] = useState(false);
	const shown = showAll
		? rows
		: rows.filter((p, i) => isShownByDefault(p, pos, i, starters));
	const toggle =
		isReturner(pos) || (shown.length === rows.length && !showAll) ? null : (
			<TextButton onClick={() => setShowAll(!showAll)}>
				{showAll
					? copy.depth.show.hide
					: fill(copy.depth.show.all, { count: rows.length })}
			</TextButton>
		);
	return { shown, toggle };
};

const useDepthTable = (props: Props, mode: TableMode) => {
	const depth = props.footballDepth;
	const { rows, setRows } = useOrder(depth.players);
	const { shown, toggle } = useShown(props, rows);
	const index = new Map(rows.map((p, i) => [p.pid, i]));
	const columns = depthColumns(
		{ ...depth, indexOf: (p) => index.get(p.pid) ?? 0 },
		mode,
	);
	const onReorder = (next: DepthPlayer[]) => {
		const full = mergeShown(rows, shown, next);
		setRows(full);
		void toWorker("main", "reorderDepthDrag", {
			pos: depth.pos,
			sortedPids: full.map((p) => p.pid),
		});
	};
	const table = props.editable ? (
		<Table
			columns={columns}
			rows={shown}
			rowKey={(p) => p.pid}
			reorder={{
				onReorder,
				handleLabel: (p) => fill(copy.depth.moveHandle, { name: p.name }),
				cut: depth.starters,
			}}
		/>
	) : (
		<Table columns={columns} rows={shown} rowKey={(p) => p.pid} />
	);
	return { table, toggle };
};

const DepthPanel = ({ props }: { props: Props }) => {
	const depth = props.footballDepth;
	const [mode, setMode] = useState<TableMode>("ratings");
	const { table, toggle } = useDepthTable(props, mode);
	return (
		<Panel
			title={POSITION_TITLE[depth.pos] ?? depth.pos}
			flush
			actions={
				<Cluster gap="sm">
					{toggle}
					<Segmented
						label={copy.depth.columnsLabel}
						items={MODES}
						value={mode}
						onChange={setMode}
					/>
				</Cluster>
			}
		>
			{table}
		</Panel>
	);
};

// A coach's depth chart: one position ordered by hand, the whole starting lineup beside it, each player judged against the same slot on other teams
const Depth = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	useTitleBar({ title: copy.depth.title, hideBar: true });
	return (
		<Page accent={teamAccentVars(teamInfoCache[props.tid]?.colors ?? [])}>
			<Header props={props} />
			<Grid>
				<GridColumn span={8}>
					<DepthPanel props={props} />
				</GridColumn>
				<GridColumn span={4} sticky>
					<Lineup
						lineup={props.footballDepth.lineup}
						active={props.footballDepth.pos}
						onSelect={(pos) => goTo(pos, props.tid)}
					/>
				</GridColumn>
			</Grid>
		</Page>
	);
};

export default Depth;
