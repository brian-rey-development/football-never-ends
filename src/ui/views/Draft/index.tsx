import type { ReactNode } from "react";
import { countText } from "../../../common/countText.ts";
import type { FootballDraft } from "@fne/football";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	EmptyState,
	Segmented,
	Stack,
	StatGrid,
	Text,
	WorkspaceLayout,
	useViewState,
	type StatItem,
} from "@fne/ui";
import type { DraftBoardView } from "../../../common/draftBoard.ts";
import { BoardPane } from "../DraftBoard/Board.tsx";
import type { PickAction } from "../DraftBoard/BoardRow.tsx";
import { RoomDnd } from "../DraftBoard/Dnd.tsx";
import { ProspectSheet } from "../DraftBoard/Sheet.tsx";
import { useRoom } from "../DraftBoard/useRoom.ts";
import { useRoomHeader } from "./roomHeader.tsx";
import { copy, fill } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { useLocal } from "../../util/local.ts";
import type { TeamInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { whenBlocked } from "../../util/whenBlocked.ts";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import {
	isUserSlot,
	nextUserSlot,
	openSlots,
	pickLabel,
	picksAway,
} from "./model.ts";
import { Order } from "./Order.tsx";
import { Prospects, type PickContext } from "./Prospects.tsx";

type Props = View<"draft">;

type Run = ReturnType<typeof useAction>["run"];

const finishDraft = async (userRemaining: boolean) => {
	if (userRemaining) {
		const proceed = await confirm(copy.draft.confirm.finish, {
			okText: copy.draft.confirm.finishOk,
			cancelText: copy.draft.confirm.cancel,
		});
		if (!proceed) {
			return;
		}
	}
	await toWorker("playMenu", "untilEnd", undefined);
};

type SimProps = {
	onClock: boolean;
	userRemaining: boolean;
	busy: boolean;
	run: Run;
};

const simActions = (onClock: boolean, userRemaining: boolean) => [
	{
		label: copy.draft.sim.onePick,
		blocked: onClock ? copy.draft.unavailable.onClock : undefined,
		act: () => toWorker("playMenu", "onePick", undefined),
	},
	{
		label: copy.draft.sim.toYourNext,
		blocked: onClock
			? copy.draft.unavailable.onClock
			: userRemaining
				? undefined
				: copy.draft.unavailable.noPicksLeft,
		act: () => toWorker("playMenu", "untilYourNextPick", undefined),
	},
	{
		label: copy.draft.sim.toEnd,
		blocked: undefined,
		act: () => finishDraft(userRemaining),
	},
];

const SimButtons = ({ onClock, userRemaining, busy, run }: SimProps) => (
	<Cluster gap="sm">
		{simActions(onClock, userRemaining).map(({ label, blocked, act }) => (
			<Button
				key={label}
				busy={busy}
				{...whenBlocked(blocked)}
				onClick={() => run(act)}
			>
				{label}
			</Button>
		))}
	</Cluster>
);

const useDetails = (props: Props) => {
	const { spectator } = useLocal(["spectator"]);
	if (openSlots(props.footballDraft.order).length === 0) {
		return [copy.draft.details.over];
	}
	return [
		...(spectator ? [copy.draft.details.spectator] : []),
		...(props.challengeNoDraftPicks ? [copy.draft.details.challenge] : []),
	];
};

const clockItem = (
	props: Props,
	userTids: number[],
	teamInfoCache: readonly TeamInfo[],
): StatItem | undefined => {
	const current = openSlots(props.footballDraft.order)[0];
	if (!current) {
		return undefined;
	}
	const info = teamInfoCache[current.tid];
	return {
		label: copy.draft.tiles.onTheClock,
		value: isUserSlot(current, userTids)
			? copy.draft.tiles.you
			: `${info?.region ?? ""} ${info?.name ?? ""}`,
		note: pickLabel(current),
	};
};

// On the clock the current pick is already in the first stat, so this one looks past it
const nextPickItem = (props: Props, userTids: number[]): StatItem => {
	const open = openSlots(props.footballDraft.order);
	const later = open[0] && isUserSlot(open[0], userTids) ? open.slice(1) : open;
	const next = nextUserSlot(later, userTids);
	if (!next) {
		return {
			label: copy.draft.tiles.nextPick,
			value: copy.draft.tiles.noneThisDraft,
			note: fill(copy.draft.tiles.nextPickYear, {
				year: props.userNextPickYear,
			}),
		};
	}
	const away = picksAway(props.footballDraft.order, next);
	return {
		label: copy.draft.tiles.nextPick,
		value: pickLabel(next),
		note: fill(copy.draft.tiles.picksAway, { picks: countText(away, "pick") }),
	};
};

const useSummary = (props: Props): StatItem[] => {
	const { teamInfoCache, userTids } = useLocal(["teamInfoCache", "userTids"]);
	const clock = clockItem(props, userTids, teamInfoCache);
	const yours = openSlots(props.footballDraft.order).filter((slot) =>
		isUserSlot(slot, userTids),
	).length;
	return [
		...(clock ? [clock] : []),
		nextPickItem(props, userTids),
		{ label: copy.draft.tiles.picksLeft, value: String(yours) },
		{
			label: copy.draft.tiles.prospectsLeft,
			value: String(props.footballDraft.prospects.length),
		},
	];
};

const usePickContext = (props: Props, busy: boolean, run: Run): PickContext => {
	const { userTids } = useLocal(["userTids"]);
	const current = openSlots(props.footballDraft.order)[0];
	return {
		onClock: current !== undefined && isUserSlot(current, userTids),
		busy,
		pick: (pid, simAfter) =>
			void run(async () => {
				await toWorker("main", "draftUser", pid);
				if (simAfter) {
					await toWorker("playMenu", "untilYourNextPick", undefined);
				}
			}),
	};
};

const useSimButtons = (props: Props, ctx: PickContext, run: Run) => {
	const { spectator, userTids } = useLocal(["spectator", "userTids"]);
	if (openSlots(props.footballDraft.order).length === 0) {
		return undefined;
	}
	const userRemaining =
		nextUserSlot(props.footballDraft.order, userTids) !== undefined &&
		!spectator;
	return (
		<SimButtons
			onClock={ctx.onClock && !spectator}
			userRemaining={userRemaining}
			busy={ctx.busy}
			run={run}
		/>
	);
};

type PaneView = "prospects" | "order";

const PANE_VIEWS: { id: PaneView; label: string }[] = [
	{ id: "prospects", label: copy.draft.pane.prospects },
	{ id: "order", label: copy.draft.pane.order },
];

const referencesOf = (board: FootballDraft) =>
	Object.fromEntries(
		board.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);

const ProspectsPane = ({
	board,
	ctx,
	views,
}: {
	board: FootballDraft;
	ctx: PickContext;
	views?: ReactNode;
}) => {
	const [pos, setPos] = useViewState("pos", ALL_POSITIONS);
	return (
		<Prospects
			prospects={board.prospects}
			positions={board.positions.map((slot) => slot.pos)}
			references={referencesOf(board)}
			boardRanks={board.boardRanks}
			pos={pos}
			setPos={setPos}
			ctx={ctx}
			views={views}
		/>
	);
};

// Beside the board, the class still available or the pick order, one at a time, so neither is squeezed
const SidePane = ({
	board,
	ctx,
}: {
	board: FootballDraft;
	ctx: PickContext;
}) => {
	const [view, setView] = useViewState<PaneView>("pane", "prospects");
	const views = (
		<Segmented
			label={copy.draft.pane.label}
			items={PANE_VIEWS}
			value={view}
			onChange={setView}
		/>
	);
	return view === "prospects" ? (
		<ProspectsPane board={board} ctx={ctx} views={views} />
	) : (
		<Order order={board.order} views={views} />
	);
};

// The user's own board during the draft: drafted players struck through where they stood, and the pick made from a row or the prospect sheet when the user is on the clock
const LiveBoard = ({
	view,
	pick,
}: {
	view: DraftBoardView;
	pick: PickAction;
}) => {
	const room = useRoom(view);
	return (
		<>
			<RoomDnd room={room}>
				<BoardPane room={room} pick={pick} />
			</RoomDnd>
			<ProspectSheet room={room} pick={pick} />
		</>
	);
};

const FilteredTeamsNotice = ({
	filtered,
}: {
	filtered: NonNullable<Props["expansionDraftFilteredTeams"]>;
}) => (
	<EmptyState>
		{fill(copy.draft.filteredTeams, {
			abbrevs: filtered.abbrevs.join(", "),
			limit: countText(filtered.limit, "player"),
		})}
	</EmptyState>
);

const Strip = ({ props }: { props: Props }) => {
	const details = useDetails(props);
	return (
		<Stack gap="sm">
			<StatGrid items={useSummary(props)} size="sm" columns={4} phone="two" />
			{details.map((text) => (
				<Text key={text} tone="sub" as="p">
					{text}
				</Text>
			))}
			{props.expansionDraftFilteredTeams ? (
				<FilteredTeamsNotice filtered={props.expansionDraftFilteredTeams} />
			) : null}
		</Stack>
	);
};

const pickOf = (ctx: PickContext, spectator: boolean): PickAction => ({
	onClock: ctx.onClock && !spectator,
	busy: ctx.busy,
	draft: (pid) => ctx.pick(pid, false),
});

// The draft room while picks are made: who is on the clock and the user's picks in a strip, the user's board as the wide pane with taken players struck, and beside it the class still available or the pick order. Fantasy and expansion drafts have no board, so the prospects take the wide pane there
const Draft = (props: Props) => {
	const { spectator, season } = useLocal(["spectator", "season"]);
	const { busy, run } = useAction();
	const ctx = usePickContext(props, busy, run);
	const header = useRoomHeader({
		page: "draft",
		season,
		actions: useSimButtons(props, ctx, run),
	});
	const board = props.footballDraft;
	return (
		<WorkspaceLayout
			header={header}
			strip={<Strip props={props} />}
			primary={
				props.board ? (
					<LiveBoard view={props.board} pick={pickOf(ctx, spectator)} />
				) : (
					<ProspectsPane board={board} ctx={ctx} />
				)
			}
			secondary={
				props.board ? (
					<SidePane board={board} ctx={ctx} />
				) : (
					<Order order={board.order} />
				)
			}
		/>
	);
};

export default Draft;
