import { useState } from "react";
import { runAction } from "../../util/runAction.ts";
import type { View } from "@fne/contract";
import {
	EmptyState,
	TeamMark,
	useViewState,
	WorkspaceLayout,
	WorkspacePane,
} from "@fne/ui";
import type { OfferType } from "../../components/TradeOffers/Offer.tsx";
import { TradeBlockedText } from "../../components/TradeNotAllowed.tsx";
import { teamAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { OffersTable, negotiateOffer, offerKey } from "../Trade/Offers.tsx";
import { asImpact } from "../Trade/impact.ts";
import { TradeTabs } from "../Trade/TradeTabs.tsx";
import { useBlocked } from "../Trade/useBlocked.ts";
import useLookingForState from "./useLookingForState.ts";
import type { Toggle } from "../Trade/assetTypes.ts";
import { RosterPane } from "../Trade/Rosters.tsx";
import { TradeSheet } from "../Trade/TradeSheet.tsx";
import { BlockStrip, type ClearScope } from "./BlockStrip.tsx";

type Props = View<"tradingBlock">;

type Block = { pids: number[]; dpids: number[] };

type Asked = { asking: boolean; offers: OfferType[]; answered: boolean };

const toggled = (ids: number[], id: number) =>
	ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

const initialBlock = (props: Props): Block => ({
	pids: props.initialPids ?? props.savedTradingBlock?.pids ?? [],
	dpids: props.initialDpids ?? props.savedTradingBlock?.dpids ?? [],
});

const useBlock = (props: Props) => {
	const [block, setBlock] = useState(() => initialBlock(props));
	const [want, setWant, resetWant] = useLookingForState(
		props.savedTradingBlock?.lookingFor,
	);
	const [asked, setAsked] = useState<Asked>({
		asking: false,
		offers: props.savedTradingBlock?.offers ?? [],
		answered: (props.savedTradingBlock?.offers.length ?? 0) > 0,
	});
	const toggle: Toggle = (type, id) => {
		if (type === "pids" || type === "dpids") {
			setBlock((cur) => ({ ...cur, [type]: toggled(cur[type], id) }));
		}
	};
	const clear = (scope: ClearScope) => {
		if (scope === "lookingFor") {
			resetWant();
		} else {
			setBlock({ pids: [], dpids: [] });
		}
	};
	const setAsking = (asking: boolean) =>
		setAsked((cur) => ({ ...cur, asking }));
	const ask = () =>
		runAction(setAsking, async () => {
			const offers = await toWorker("main", "getTradingBlockOffers", {
				...block,
				lookingFor: want,
			});
			setAsked({ asking: false, offers, answered: true });
		});
	const dismiss = (offer: OfferType) =>
		setAsked((cur) => ({
			...cur,
			offers: cur.offers.filter((other) => offerKey(other) !== offerKey(offer)),
		}));
	return { block, want, setWant, asked, toggle, clear, ask, dismiss };
};

const OffersPane = ({
	props,
	state,
}: {
	props: Props;
	state: ReturnType<typeof useBlock>;
}) => (
	<WorkspacePane
		title={copy.tradingBlock.offers.title}
		sub={
			state.asked.answered
				? fill(copy.tradingBlock.offers.count, {
						count: state.asked.offers.length,
					})
				: undefined
		}
	>
		{state.asked.answered ? (
			<OffersTable
				offers={state.asked.offers}
				showGive={false}
				handlers={{ negotiate: negotiateOffer, remove: state.dismiss }}
				empty={copy.tradingBlock.offers.empty}
				roster={props.footballBlock.players.map(asImpact)}
			/>
		) : (
			<EmptyState>{copy.tradingBlock.offers.notAsked}</EmptyState>
		)}
	</WorkspacePane>
);

// A workspace for shopping: your players and picks to put on the block, the offers the league sends back beside them, and a strip that holds what you ask for and the action that asks
const TradingBlock = (props: Props) => {
	const { teamInfoCache, userTid, salaryCap, season } = useLocal([
		"teamInfoCache",
		"userTid",
		"salaryCap",
		"season",
	]);
	const [open, setOpen] = useViewState<number | undefined>(
		"block:open",
		undefined,
	);
	const state = useBlock(props);
	const blockedReason = useBlocked();
	const info = teamInfoCache[userTid];
	const players = props.footballBlock.players.map((p) => ({
		...p,
		included: state.block.pids.includes(p.pid),
	}));
	const picks = props.userPicks.map((dp) => ({
		...dp,
		included: state.block.dpids.includes(dp.dpid),
		excluded: false,
	}));
	const references = Object.fromEntries(
		props.footballBlock.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);
	const inspected = players.find((p) => p.pid === open);
	return (
		<>
			<WorkspaceLayout
				even
				header={{
					title: copy.terms.tradingBlock.label,
					media: <TeamMark team={markOfInfo(info)} size="lg" />,
					context: info ? `${info.region} ${info.name}` : undefined,
					meta: blockedReason ? (
						<TradeBlockedText reason={blockedReason} />
					) : undefined,
					tabs: <TradeTabs value="trading_block" />,
					accent: teamAccentVars(info?.colors ?? []),
				}}
				strip={
					<BlockStrip
						players={players.filter((p) => p.included)}
						picks={picks.filter((dp) => dp.included)}
						want={state.want}
						setWant={state.setWant}
						clear={state.clear}
						ask={() => void state.ask()}
						asking={state.asked.asking}
						blocked={blockedReason !== undefined}
					/>
				}
				primary={
					<RosterPane
						block
						side="user"
						media={<TeamMark team={markOfInfo(info)} size="sm" />}
						title={copy.terms.yourTeam.label}
						players={players}
						picks={picks}
						slots={props.footballBlock.positions}
						showNeeds={false}
						toggle={state.toggle}
						open={open}
						inspect={setOpen}
					/>
				}
				secondary={<OffersPane props={props} state={state} />}
			/>
			<TradeSheet
				block
				player={inspected}
				team={{
					mark: markOfInfo(info),
					name: info?.name ?? "",
					colors: info?.colors,
				}}
				starterOvr={inspected ? references[inspected.pos] : undefined}
				capThousands={salaryCap}
				season={season}
				toggle={state.toggle}
				onClose={() => setOpen(undefined)}
			/>
		</>
	);
};

export default TradingBlock;
