import type { ReactNode } from "react";
import type { DraftType } from "../../../common/types/gameAttributes.ts";
import type { View } from "@fne/contract";
import { COLA_ALPHA } from "../../../common/constants.ts";
import { HelpPopover } from "../../components/HelpPopover.tsx";

import {
	Table,
	EmptyState,
	ExplorerLayout,
	Menu,
	Panel,
	Select,
	useViewState,
	type Column,
	type MenuItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { TeamCell } from "../../components/Cells.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { richLink, richText } from "../../util/richText.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useRoomHeader } from "../Draft/roomHeader.tsx";
import { roundsOf, userPicks, withOverall, type OrderPick } from "./model.ts";

const COLA_PAPER_URL = "https://arxiv.org/html/2602.02487";

type MyDraftType = DraftType | "dummy";
export const getDraftTypeDescription = (
	type: MyDraftType,
	showPrefix: boolean = false,
) => {
	const T = copy.draftLottery.types;
	const types: Record<MyDraftType, ReactNode> = {
		nba2019: T.nba2019,
		nba1994: T.nba1994,
		nba1990: T.nba1990,
		nhl2017: T.nhl2017,
		nhl2021: T.nhl2021,
		mlb2022: T.mlb2022,
		randomLotteryFirst3: T.randomLotteryFirst3,
		randomLottery: T.randomLottery,
		coinFlip: T.coinFlip,
		noLottery: T.noLottery,
		noLotteryReverse: T.noLotteryReverse,
		random: T.random,
		freeAgents: T.freeAgents,
		custom: T.custom,
		dummy: T.dummy,
		cola: (
			<>
				{showPrefix ? T.colaWithName : T.cola}{" "}
				<HelpPopover title={T.colaTitle}>
					{richText(T.colaDetails, {
						link: richLink(T.colaPaper, COLA_PAPER_URL),
						alpha: COLA_ALPHA,
					})}
				</HelpPopover>
			</>
		),
	};

	return types[type];
};
type Props = View<"draftLottery">;

type Ctx = {
	props: Props;
	userTid: number;
	spectator: boolean;
	rounds: boolean;
};

const STATUS_TEXT: Record<Props["type"], string> = {
	projected: copy.draftLottery.status.projected,
	readyToRun: copy.draftLottery.status.final,
	completed: copy.draftLottery.status.final,
};

const tradeItem = (dp: OrderPick, dpid: number, userTid: number): MenuItem =>
	dp.tid === userTid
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
					void toWorker("actions", "tradeFor", { dpid, tid: dp.tid }),
			};

const tradable = (dp: OrderPick, ctx: Ctx) =>
	!ctx.spectator &&
	dp.dpid !== undefined &&
	ctx.props.dpidsAvailableToTrade.has(dp.dpid);

const PickTeam = ({ dp }: { dp: OrderPick }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const original = teamInfoCache[dp.originalTid];
	return (
		<>
			<TeamCell tid={dp.tid} />
			{dp.originalTid !== dp.tid && original ? (
				<Text tone="sub">
					{fill(copy.draft.via, { abbrev: original.abbrev })}
				</Text>
			) : null}
		</>
	);
};

// Across rounds a pick needs its round, and past the first its overall number places it in the whole draft
const PickNumber = ({ dp, rounds }: { dp: OrderPick; rounds: boolean }) => (
	<>
		{rounds
			? fill(copy.draft.pickLabel, { round: dp.round, pick: dp.pick })
			: dp.pick}
		{dp.round > 1 ? (
			<Text tone="sub">
				{fill(copy.draftLottery.overall, {
					ordinal: helpers.ordinal(dp.overall),
				})}
			</Text>
		) : null}
	</>
);

const recordOf = (props: Props, tid: number) => {
	const t = props.teams[tid]?.seasonAttrs;
	return t ? helpers.formatRecord(t) : "–";
};

const columns = (ctx: Ctx): Column<OrderPick>[] => [
	{
		key: "pick",
		...copy.terms.pick,
		align: "left",
		cell: (dp) => <PickNumber dp={dp} rounds={ctx.rounds} />,
	},
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		cell: (dp) => <PickTeam dp={dp} />,
	},
	{
		key: "record",
		...copy.terms.record,
		tip: copy.draftLottery.record.tip,
		cell: (dp) => recordOf(ctx.props, dp.originalTid),
	},
	{
		key: "actions",
		label: <VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>,
		cell: (dp) =>
			dp.dpid !== undefined && tradable(dp, ctx) ? (
				<Menu
					label={fill(copy.draft.order.pickActions, {
						pick: dp.overall,
					})}
					items={[tradeItem(dp, dp.dpid, ctx.userTid)]}
				/>
			) : null,
	},
];

// The list shows one round, or the user's own picks across every round
const MINE = 0;

const RoundSelect = ({
	rounds,
	value,
	onChange,
}: {
	rounds: number[];
	value: number;
	onChange: (round: number) => void;
}) => (
	<Select
		aria-label={copy.draftLottery.roundLabel}
		value={value}
		onChange={(e) => onChange(Number(e.target.value))}
	>
		{rounds.map((round) => (
			<option key={round} value={round}>
				{fill(copy.draftLottery.roundOption, {
					ordinal: helpers.ordinal(round),
				})}
			</option>
		))}
		<option value={MINE}>{copy.draftLottery.yourPicks.title}</option>
	</Select>
);

const rowsOf = (picks: OrderPick[], round: number, userTids: number[]) =>
	round === MINE
		? userPicks(picks, userTids)
		: picks.filter((dp) => dp.round === round);

const panelTitle = (round: number) =>
	round === MINE
		? copy.draftLottery.yourPicks.title
		: fill(copy.draftLottery.roundOption, { ordinal: helpers.ordinal(round) });

const OrderPanel = ({
	props,
	picks,
	round,
}: {
	props: Props;
	picks: OrderPick[];
	round: number;
}) => {
	const local = useLocal(["userTid", "userTids", "spectator"]);
	return (
		<Panel title={panelTitle(round)} flush>
			<Table
				dense
				columns={columns({ props, ...local, rounds: round === MINE })}
				rows={rowsOf(picks, round, local.userTids)}
				rowKey={(dp) => dp.overall}
				isSubject={(dp) => local.userTids.includes(dp.tid)}
				empty={copy.draftLottery.yourPicks.empty}
			/>
		</Panel>
	);
};

const goTo = (season: number) => navigateLeague(["draft_lottery", season]);

const Done = ({ season }: { season: number }) => (
	<Panel title={copy.terms.draftOrder.label}>
		<EmptyState>
			{fill(copy.draftLottery.done.before, { season })}{" "}
			<a href={helpers.leagueUrl(["draft_history", season])}>
				{copy.draftLottery.done.link}
			</a>
		</EmptyState>
	</Panel>
);

const factsOf = (props: Props, live: boolean, mine: number) =>
	live
		? [
				{
					label: copy.draftLottery.statusLabel,
					value: STATUS_TEXT[props.type],
				},
				{ label: copy.draftLottery.yourPicks.title, value: String(mine) },
			]
		: [];

// Every pick of one draft in order, with the record that placed it and a way to trade for it. The user's own picks are marked in every round and listed together as the last choice of the round menu
const DraftLottery = (props: Props) => {
	const { userTids } = useLocal(["userTids"]);
	const picks = withOverall(props.draftPicks ?? []);
	const live = picks.length > 0;
	const rounds = roundsOf(picks);
	const [chosen, setRound] = useViewState(
		`round:${props.season}`,
		rounds[0] ?? 1,
	);
	const round =
		chosen === MINE || rounds.includes(chosen) ? chosen : (rounds[0] ?? 1);
	const header = useRoomHeader({
		page: "draft_lottery",
		season: props.season,
		facts: factsOf(props, live, userPicks(picks, userTids).length),
		actions: <SeasonSelect value={props.season} onChange={goTo} />,
	});
	return (
		<ExplorerLayout
			header={header}
			filters={
				live ? (
					<RoundSelect rounds={rounds} value={round} onChange={setRound} />
				) : undefined
			}
		>
			{live ? (
				<OrderPanel props={props} picks={picks} round={round} />
			) : (
				<Done season={props.season} />
			)}
		</ExplorerLayout>
	);
};

export default DraftLottery;
