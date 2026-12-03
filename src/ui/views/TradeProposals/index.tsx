import { useState } from "react";
import type { View } from "@fne/contract";
import { Button, EntityHeader, Page, Panel, TeamMark } from "@fne/ui";
import type { OfferType } from "../../components/TradeOffers/Offer.tsx";
import { TradeBlockedText } from "../../components/TradeNotAllowed.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { OffersTable, negotiateOffer, offerKey } from "../Trade/Offers.tsx";
import { TradeTabs } from "../Trade/TradeTabs.tsx";
import { useBlocked } from "../Trade/useBlocked.ts";

type Props = View<"tradeProposals">;

// Dismissed offers stay hidden until the seed changes, which brings a new set of teams
const useDismissed = (seed: number) => {
	const [state, setState] = useState({ seed, keys: [] as string[] });
	const keys = state.seed === seed ? state.keys : [];
	const dismiss = (offer: OfferType) =>
		setState({ seed, keys: [...keys, offerKey(offer)] });
	return { keys, dismiss };
};

const RefreshButton = () => {
	const { busy, run } = useAction();
	return (
		<Button
			disabled={busy}
			onClick={() =>
				run(() => toWorker("main", "incrementTradeProposalsSeed", undefined))
			}
		>
			{busy ? copy.trade.askingAround : copy.tradeProposals.refresh}
		</Button>
	);
};

// Offers the AI teams would make for your players today, with what each one costs you and does to your team
const TradeProposals = ({ offers, seed, roster }: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.tradeProposals.pageTitle, hideBar: true });
	const blocked = useBlocked();
	const dismissed = useDismissed(seed);
	const info = teamInfoCache[userTid];
	const shown = offers.filter(
		(offer) => !dismissed.keys.includes(offerKey(offer)),
	);
	return (
		<Page accent={teamAccentVars(info?.colors ?? [])}>
			<EntityHeader
				media={<TeamMark team={markOfInfo(info)} size="xl" />}
				context={info ? `${info.region} ${info.name}` : undefined}
				title={copy.tradeProposals.pageTitle}
				details={[
					blocked ? (
						<TradeBlockedText key="blocked" reason={blocked} />
					) : (
						copy.tradeProposals.fact
					),
				]}
				actions={blocked ? undefined : <RefreshButton />}
				tabs={<TradeTabs value="trade_proposals" />}
			/>
			{blocked ? null : (
				<Panel title={copy.trade.tabs.proposals} flush>
					<OffersTable
						roster={roster ?? []}
						offers={shown}
						showGive
						handlers={{ negotiate: negotiateOffer, remove: dismissed.dismiss }}
						empty={copy.tradeProposals.empty}
					/>
				</Panel>
			)}
		</Page>
	);
};

export default TradeProposals;
