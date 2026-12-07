import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useState } from "react";
import type { DepthPlayer, LineupSlot } from "@fne/football";
import type { View } from "@fne/contract";
import {
	Cluster,
	Menu,
	Pairs,
	Segmented,
	Table,
	Tabs,
	TeamMark,
	TextButton,
	WorkspaceLayout,
	WorkspacePane,
	useViewState,
	type DetailPair,
	type MenuItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { confirm } from "../../util/confirm.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { teamSlug } from "../../util/links.ts";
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
	navigateLeague(["depth", pos, teamSlug(tid)]);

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

const countPair = (label: string, slots: LineupSlot[]): DetailPair => ({
	label,
	value:
		slots.length === 0
			? copy.players.shared.none
			: `${slots.length}, ${slotList(slots)}`,
});

const summaryPairs = (lineup: LineupSlot[]): DetailPair[] => [
	countPair(copy.depth.summary.belowAverage, lineup.filter(isBelowAverage)),
	countPair(
		copy.depth.summary.injured,
		lineup.filter((slot) => slot.injured),
	),
	countPair(copy.depth.summary.outOfPosition, lineup.filter(isOutOfPosition)),
];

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
			onSelect: async () => {
				if (await confirm(copy.depth.autoSort.allConfirm)) {
					await toWorker("main", "autoSortRoster", undefined);
				}
			},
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
	const [showAll, setShowAll] = useViewState("showAll", false);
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

const DepthPane = ({ props }: { props: Props }) => {
	const depth = props.footballDepth;
	const [mode, setMode] = useViewState<TableMode>("mode", "ratings");
	const { table, toggle } = useDepthTable(props, mode);
	return (
		<WorkspacePane
			title={POSITION_TITLE[depth.pos] ?? depth.pos}
			actions={
				<Cluster gap="sm">
					{toggle}
					<Segmented
						label={copy.depth.columnsLabel}
						items={MODES}
						value={mode}
						onChange={setMode}
					/>
					{props.editable ? (
						<Menu
							label={copy.depth.autoSort.label}
							trigger={copy.depth.autoSort.label}
							items={sortItems(props)}
						/>
					) : null}
				</Cluster>
			}
		>
			{table}
		</WorkspacePane>
	);
};

// Workspace: one position ordered by hand beside the whole starting lineup, each player judged against the same slot on other teams. A drag saves at once
const Depth = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[props.tid];
	const { pos } = props.footballDepth;
	return (
		<WorkspaceLayout
			header={{
				title: copy.depth.title,
				context: `${info?.region ?? ""} ${info?.name ?? ""}`.trim(),
				media: <TeamMark team={markOfInfo(info)} size="lg" />,
				actions: (
					<TeamSelect
						value={props.tid}
						onChange={(_, slug) => navigateLeague(["depth", pos, slug])}
					/>
				),
				accent: teamAccentVars(info?.colors ?? []),
				tabs: (
					<Tabs
						label={copy.terms.position.label}
						items={POSITION_TABS}
						value={pos}
						onChange={(next) => goTo(next, props.tid)}
					/>
				),
			}}
			strip={<Pairs rows={summaryPairs(props.footballDepth.lineup)} />}
			primary={<DepthPane props={props} />}
			secondary={
				<Lineup
					lineup={props.footballDepth.lineup}
					active={pos}
					onSelect={(next) => goTo(next, props.tid)}
				/>
			}
		/>
	);
};

export default Depth;
