import { useState, type ReactNode } from "react";
import type { DraftType } from "../../../common/types/gameAttributes.ts";
import type { View } from "@fne/contract";
import { COLA_ALPHA, COLA_OPT_OUT_PENALTY } from "../../../common/constants.ts";
import { HelpPopover } from "../../components/HelpPopover.tsx";

import {
	Table,
	EmptyState,
	EntityHeader,
	Grid,
	GridColumn,
	Menu,
	Page,
	Panel,
	Select,
	type Column,
	type MenuItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { TeamCell } from "../../components/Cells.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { richLink, richText } from "../../util/richText.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import { toWorker } from "../../util/toWorker.ts";
import { DraftTabs } from "../Draft/DraftTabs.tsx";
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
						penalty: COLA_OPT_OUT_PENALTY,
					})}
				</HelpPopover>
			</>
		),
	};

	return types[type];
};
type Props = View<"draftLottery">;

type Ctx = { props: Props; userTid: number; spectator: boolean };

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

const PickNumber = ({ dp }: { dp: OrderPick }) => (
	<>
		{dp.pick}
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
		cell: (dp) => <PickNumber dp={dp} />,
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
	</Select>
);

const OrderPanel = ({ props, picks }: { props: Props; picks: OrderPick[] }) => {
	const { userTid, userTids, spectator } = useLocal([
		"userTid",
		"userTids",
		"spectator",
	]);
	const rounds = roundsOf(picks);
	const [round, setRound] = useState(rounds[0] ?? 1);
	return (
		<Panel
			title={copy.draft.tabs.order}
			flush
			actions={
				<RoundSelect rounds={rounds} value={round} onChange={setRound} />
			}
		>
			<Table
				dense
				columns={columns({ props, userTid, spectator })}
				rows={picks.filter((dp) => dp.round === round)}
				rowKey={(dp) => dp.overall}
				isSubject={(dp) => userTids.includes(dp.tid)}
			/>
		</Panel>
	);
};

const YourPicks = ({ picks }: { picks: OrderPick[] }) => {
	const { userTids, teamInfoCache } = useLocal(["userTids", "teamInfoCache"]);
	const mine = userPicks(picks, userTids);
	return (
		<Panel title={copy.draftLottery.yourPicks.title} flush>
			<Table
				dense
				empty={copy.draftLottery.yourPicks.empty}
				columns={[
					{
						key: "pick",
						...copy.terms.pick,
						align: "left",
						cell: (dp) =>
							fill(copy.draft.pickLabel, {
								round: dp.round,
								pick: dp.pick,
							}),
					},
					{
						key: "overall",
						label: copy.draftLottery.yourPicks.overall,
						cell: (dp) => dp.overall,
					},
					{
						key: "via",
						label: copy.draftLottery.yourPicks.via,
						align: "left",
						cell: (dp) =>
							dp.originalTid === dp.tid
								? null
								: teamInfoCache[dp.originalTid]?.abbrev,
					},
				]}
				hideEmptyColumns
				rows={mine}
				rowKey={(dp) => dp.overall}
			/>
		</Panel>
	);
};

const goTo = (season: number) => navigateLeague(["draft_lottery", season]);

const Header = ({ props, live }: { props: Props; live: boolean }) => (
	<EntityHeader
		context={fill(copy.draft.seasonDraft, { season: props.season })}
		title={copy.terms.draftOrder.label}
		details={live ? [STATUS_TEXT[props.type]] : undefined}
		actions={<SeasonSelect value={props.season} onChange={goTo} />}
		tabs={<DraftTabs value="draft_lottery" />}
	/>
);

const Done = ({ season }: { season: number }) => (
	<Panel title={copy.terms.draftOrder.label} span={12}>
		<EmptyState>
			{fill(copy.draftLottery.done.before, { season })}{" "}
			<a href={helpers.leagueUrl(["draft_history", season])}>
				{copy.draftLottery.done.link}
			</a>
		</EmptyState>
	</Panel>
);

// Every pick of one draft in order, with the record that placed it and a way to trade for it
const DraftLottery = (props: Props) => {
	useTitleBar({ title: copy.terms.draftOrder.label, hideBar: true });
	const picks = withOverall(props.draftPicks ?? []);
	const live = picks.length > 0;
	return (
		<Page>
			<Header props={props} live={live} />
			<Grid>
				{live ? (
					<>
						<GridColumn span={8}>
							<OrderPanel key={props.season} props={props} picks={picks} />
						</GridColumn>
						<GridColumn span={4}>
							<YourPicks picks={picks} />
						</GridColumn>
					</>
				) : (
					<Done season={props.season} />
				)}
			</Grid>
		</Page>
	);
};

export default DraftLottery;
