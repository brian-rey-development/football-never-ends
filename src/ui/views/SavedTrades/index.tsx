import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	Dialog,
	ExplorerLayout,
	Panel,
	TeamMark,
	teamAccentVars,
} from "@fne/ui";
import { TradeBlockedText } from "../../components/TradeNotAllowed.tsx";
import { countText } from "../../../common/countText.ts";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { focusOnMount } from "../../util/refCallbacks.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { OffersTable, negotiateOffer } from "../Trade/Offers.tsx";
import { TradeTabs } from "../Trade/TradeTabs.tsx";
import { useBlocked } from "../Trade/useBlocked.ts";

type Props = View<"savedTrades">;
type Offer = Props["offers"][number];

const T = copy.savedTrades;

const broken = (offer: Offer) =>
	offer.missing.length > 0 || offer.missingUser.length > 0;

const clear = (offers: Offer[]) =>
	void toWorker(
		"main",
		"clearSavedTrades",
		offers.map((offer) => offer.hash),
	);

const RemoveAll = ({
	count,
	open,
	onClose,
	onConfirm,
}: {
	count: number;
	open: boolean;
	onClose: () => void;
	onConfirm: () => void;
}) => (
	<Dialog
		open={open}
		onClose={onClose}
		size="sm"
		title={fill(T.confirm.title, { what: countText(count, T.noun) })}
		footer={
			<>
				<Button onClick={onClose}>{T.confirm.cancel}</Button>
				<Button variant="danger" ref={focusOnMount} onClick={onConfirm}>
					{T.removeAll}
				</Button>
			</>
		}
	>
		{T.confirm.body}
	</Dialog>
);

const Actions = ({ offers }: { offers: Offer[] }) => {
	const [asking, setAsking] = useState(false);
	const none = offers.length === 0;
	return (
		<Cluster gap="sm">
			<Button
				variant="quiet"
				disabled={!offers.some(broken)}
				reason={none ? T.unavailable.empty : T.unavailable.noneBroken}
				onClick={() => clear(offers.filter(broken))}
			>
				{T.removeBroken}
			</Button>
			<Button
				variant="quiet"
				disabled={none}
				reason={T.unavailable.empty}
				onClick={() => setAsking(true)}
			>
				{T.removeAll}
			</Button>
			<RemoveAll
				count={offers.length}
				open={asking}
				onClose={() => setAsking(false)}
				onConfirm={() => {
					clear(offers);
					setAsking(false);
				}}
			/>
		</Cluster>
	);
};

// Deals the user starred on any trade page, checked against today's rosters and today's mood of the other team
const SavedTrades = ({ offers, roster }: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const blocked = useBlocked();
	const info = teamInfoCache[userTid];
	return (
		<ExplorerLayout
			header={{
				media: <TeamMark team={markOfInfo(info)} size="lg" />,
				context: info ? `${info.region} ${info.name}` : undefined,
				title: T.pageTitle,
				meta: blocked ? <TradeBlockedText reason={blocked} /> : T.fact,
				tabs: <TradeTabs value="saved_trades" />,
				accent: teamAccentVars(info?.colors ?? []),
			}}
		>
			{blocked ? null : (
				<Panel
					title={copy.trade.tabs.saved}
					actions={<Actions offers={offers} />}
					flush
				>
					<OffersTable
						roster={roster ?? []}
						offers={offers}
						showGive
						handlers={{ negotiate: negotiateOffer }}
						empty={T.empty}
					/>
				</Panel>
			)}
		</ExplorerLayout>
	);
};

export default SavedTrades;
