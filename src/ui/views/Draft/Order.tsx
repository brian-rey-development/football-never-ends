import { catchAction } from "../../util/runAction.ts";
import type { ReactNode } from "react";
import { type DraftSlot, rangeLabel } from "@fne/football";
import {
	Table,
	Menu,
	Segmented,
	WorkspacePane,
	usePages,
	useViewState,
	type Column,
	type MenuItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { confirm } from "../../util/confirm.tsx";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import { countText } from "../../../common/countText.ts";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { isUserSlot, madeSlots, openSlots, userPicksBefore } from "./model.ts";

type View = "next" | "made";

const VIEWS: { id: View; label: string }[] = [
	{ id: "next", label: copy.draft.order.next },
	{ id: "made", label: copy.draft.order.made },
];

const PAGE_SIZE = 16;

type OrderContext = {
	order: DraftSlot[];
	userTids: number[];
	userTid: number;
	spectator: boolean;
};

const confirmedSim = async (
	slot: DraftSlot,
	dpid: number,
	ctx: OrderContext,
) => {
	const before = ctx.spectator
		? 0
		: userPicksBefore(ctx.order, slot, ctx.userTids);
	if (before > 0) {
		const proceed = await confirm(
			fill(copy.draft.confirm.simToPick, { picks: countText(before, "pick") }),
			{
				okText: copy.draft.confirm.simToPickOk,
				cancelText: copy.draft.confirm.cancel,
			},
		);
		if (!proceed) {
			return;
		}
	}
	await toWorker("actions", "untilPick", dpid);
};

const simToPick = (slot: DraftSlot, dpid: number, ctx: OrderContext) =>
	catchAction(() => confirmedSim(slot, dpid, ctx));

const tradeItem = (
	slot: DraftSlot,
	dpid: number,
	ctx: OrderContext,
): MenuItem =>
	slot.tid === ctx.userTid
		? {
				id: "trade",
				label: copy.draft.order.tradingBlock,
				icon: "trade",
				onSelect: () =>
					void toWorker("actions", "addToTradingBlock", { dpids: [dpid] }),
			}
		: {
				id: "trade",
				label: copy.draft.order.tradeFor,
				icon: "trade",
				onSelect: () =>
					void toWorker("actions", "tradeFor", { dpid, tid: slot.tid }),
			};

const slotActions = (slot: DraftSlot, ctx: OrderContext): MenuItem[] => {
	const dpid = slot.dpid;
	if (dpid === undefined) {
		return [];
	}
	return [
		{
			id: "sim",
			label: copy.draft.order.simTo,
			icon: "arrowRight",
			onSelect: () => void simToPick(slot, dpid, ctx),
		},
		...(ctx.spectator ? [] : [tradeItem(slot, dpid, ctx)]),
	];
};

const SlotTeam = ({ slot }: { slot: DraftSlot }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const original = teamInfoCache[slot.originalTid];
	return (
		<>
			<TeamCell tid={slot.tid} name="abbrev" route={null} />
			{slot.originalTid !== slot.tid && original ? (
				<Text tone="sub">
					{fill(copy.draft.via, { abbrev: original.abbrev })}
				</Text>
			) : null}
		</>
	);
};

const SelectionCell = ({ slot }: { slot: DraftSlot }) =>
	slot.selection ? (
		<PlayerCell
			pid={slot.selection.pid}
			name={slot.selection.name}
			sub={[
				fill(copy.draft.order.selection, {
					pos: slot.selection.pos,
					ability: rangeLabel(slot.selection.ovr),
				}),
			]}
		/>
	) : null;

const columns = (view: View, ctx: OrderContext): Column<DraftSlot>[] => [
	{
		key: "pick",
		...copy.terms.pick,
		align: "left",
		cell: (slot) => `${slot.round}-${slot.pick}`,
	},
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		cell: (slot) => <SlotTeam slot={slot} />,
	},
	view === "made"
		? {
				key: "player",
				...copy.terms.player,
				align: "left",
				cell: (slot) => <SelectionCell slot={slot} />,
			}
		: {
				key: "actions",
				label: (
					<VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>
				),
				cell: (slot) => (
					<Menu
						label={fill(copy.draft.order.pickActions, {
							pick: `${slot.round}-${slot.pick}`,
						})}
						items={slotActions(slot, ctx)}
					/>
				),
			},
];

const EMPTY_VIEW: Record<View, string> = {
	next: copy.draft.order.emptyNext,
	made: copy.draft.order.emptyMade,
};

const rowsOf = (order: DraftSlot[], view: View) =>
	view === "next" ? openSlots(order) : madeSlots(order).toReversed();

// Picks still to come in draft order, or the ones already made with the latest first
export const Order = ({
	order,
	views,
}: {
	order: DraftSlot[];
	views?: ReactNode;
}) => {
	const local = useLocal(["userTids", "userTid", "spectator"]);
	const [view, setView] = useViewState<View>("order:view", "next");
	const rows = rowsOf(order, view);
	const { shown, pager } = usePages(rows, PAGE_SIZE, view, "order");
	return (
		<WorkspacePane
			title={copy.terms.draftOrder.label}
			sub={fill(copy.draft.order.toCome, {
				picks: countText(openSlots(order).length, "pick"),
			})}
			actions={views}
			toolbar={
				<Segmented
					label={copy.draft.order.viewLabel}
					items={VIEWS}
					value={view}
					onChange={setView}
				/>
			}
			footer={pager}
		>
			<Table
				dense
				columns={columns(view, { order, ...local })}
				rows={shown}
				rowKey={(slot) => slot.key}
				isSubject={(slot) => isUserSlot(slot, local.userTids)}
				empty={EMPTY_VIEW[view]}
			/>
		</WorkspacePane>
	);
};
