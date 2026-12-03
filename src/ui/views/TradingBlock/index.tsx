import { runAction } from "../../util/runAction.ts";
import { useState } from "react";
import type { View } from "@fne/contract";
import { EntityHeader, Grid, GridColumn, Page, Panel, TeamMark } from "@fne/ui";
import type { OfferType } from "../../components/TradeOffers/Offer.tsx";
import { TradeBlockedText } from "../../components/TradeNotAllowed.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { Assets } from "../Trade/Assets.tsx";
import { OffersTable, negotiateOffer, offerKey } from "../Trade/Offers.tsx";
import { asImpact } from "../Trade/impact.ts";
import { TradeTabs } from "../Trade/TradeTabs.tsx";
import { useBlocked } from "../Trade/useBlocked.ts";
import useLookingForState from "./useLookingForState.ts";
import { BlockPanel, type ClearScope } from "./BlockPanel.tsx";
import { WantPanel } from "./WantPanel.tsx";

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
	const toggle = (type: "pids" | "dpids", id: number) =>
		setBlock((cur) => ({ ...cur, [type]: toggled(cur[type], id) }));
	const clear = (scope: ClearScope) => {
		if (scope !== "assets") {
			resetWant();
		}
		if (scope !== "lookingFor") {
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

const Header = () => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const blocked = useBlocked();
	const info = teamInfoCache[userTid];
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(info)} size="xl" />}
			context={info ? `${info.region} ${info.name}` : undefined}
			title={copy.terms.tradingBlock.label}
			details={
				blocked
					? [<TradeBlockedText key="blocked" reason={blocked} />]
					: undefined
			}
			tabs={<TradeTabs value="trading_block" />}
		/>
	);
};

// Shop players and picks to the whole league at once: put them on the block, say what you want back, and compare the offers
const TradingBlock = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.terms.tradingBlock.label, hideBar: true });
	const state = useBlock(props);
	const blocked = useBlocked() !== undefined;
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
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<Header />
			<Grid>
				<GridColumn span={8}>
					{state.asked.answered ? (
						<Panel title={copy.tradingBlock.offers.title} flush>
							<OffersTable
								offers={state.asked.offers}
								showGive={false}
								handlers={{ negotiate: negotiateOffer, remove: state.dismiss }}
								empty={copy.tradingBlock.offers.empty}
								roster={props.footballBlock.players.map(asImpact)}
							/>
						</Panel>
					) : null}
					<Assets
						title={copy.terms.yourTeam.label}
						players={players}
						picks={picks}
						references={references}
						toggle={(key, id) =>
							state.toggle(key === "dpids" ? "dpids" : "pids", id)
						}
						excludable={false}
					/>
				</GridColumn>
				<GridColumn span={4}>
					<BlockPanel
						players={players.filter((p) => p.included)}
						picks={picks.filter((dp) => dp.included)}
						remove={state.toggle}
						clear={state.clear}
						ask={() => void state.ask()}
						asking={state.asked.asking}
						blocked={blocked}
					/>
					<WantPanel state={state.want} setState={state.setWant} />
				</GridColumn>
			</Grid>
		</Page>
	);
};

export default TradingBlock;
