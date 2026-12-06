import { useState } from "react";
import { countText } from "../../../common/countText.ts";
import type { FootballDraft } from "@fne/football";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	EmptyState,
	EntityHeader,
	Grid,
	GridColumn,
	Page,
	StatGrid,
	TeamMark,
	type StatItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { whenBlocked } from "../../util/whenBlocked.ts";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import { Positions } from "../FreeAgents/Positions.tsx";
import { DraftTabs } from "./DraftTabs.tsx";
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

const UserMark = () => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return <TeamMark team={markOfInfo(teamInfoCache[userTid])} size="xl" />;
};

type HeaderProps = { props: Props; ctx: PickContext; run: Run };

const Header = ({ props, ctx, run }: HeaderProps) => {
	const { season } = useLocal(["season"]);
	const details = useDetails(props);
	const actions = useSimButtons(props, ctx, run);
	const summary = <StatGrid items={useSummary(props)} size="sm" />;
	return (
		<EntityHeader
			media={<UserMark />}
			context={fill(copy.draft.seasonDraft, { season })}
			title={copy.terms.draft.label}
			details={details}
			actions={actions}
			summary={summary}
			tabs={<DraftTabs value="draft" />}
		/>
	);
};

const referencesOf = (board: FootballDraft) =>
	Object.fromEntries(
		board.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);

const useUserAccent = () => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return teamAccentVars(teamInfoCache[userTid]?.colors ?? []);
};

type PickState = { pos: string; setPos: (pos: string) => void };

const usePickState = (): PickState => {
	const [pos, setPos] = useState(ALL_POSITIONS);
	return { pos, setPos };
};

const ProspectsColumn = ({
	board,
	ctx,
	state,
}: {
	board: FootballDraft;
	ctx: PickContext;
	state: PickState;
}) => (
	<Prospects
		prospects={board.prospects}
		positions={board.positions.map((slot) => slot.pos)}
		references={referencesOf(board)}
		boardRanks={board.boardRanks}
		pos={state.pos}
		setPos={state.setPos}
		ctx={ctx}
	/>
);

const SideColumn = ({
	board,
	state,
}: {
	board: FootballDraft;
	state: PickState;
}) => (
	<>
		<Order order={board.order} />
		<Positions
			slots={board.positions}
			active={state.pos}
			onSelect={(next) =>
				state.setPos(next === state.pos ? ALL_POSITIONS : next)
			}
		/>
	</>
);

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

// The draft board: who is on the clock, the prospects ranked by the user's scouts, and the roster holes each pick could fill
const Draft = (props: Props) => {
	const accent = useUserAccent();
	const state = usePickState();
	const { busy, run } = useAction();
	const ctx = usePickContext(props, busy, run);
	return (
		<Page accent={accent}>
			<Header props={props} ctx={ctx} run={run} />
			{props.expansionDraftFilteredTeams && (
				<FilteredTeamsNotice filtered={props.expansionDraftFilteredTeams} />
			)}
			<Grid>
				<GridColumn span={8}>
					<ProspectsColumn
						board={props.footballDraft}
						ctx={ctx}
						state={state}
					/>
				</GridColumn>
				<GridColumn span={4}>
					<SideColumn board={props.footballDraft} state={state} />
				</GridColumn>
			</Grid>
		</Page>
	);
};

export default Draft;
