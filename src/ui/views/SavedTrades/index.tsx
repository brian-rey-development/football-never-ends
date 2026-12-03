import type { View } from "@fne/contract";
import {
	EntityHeader,
	Menu,
	Page,
	Panel,
	TeamMark,
	type MenuItem,
} from "@fne/ui";
import { TradeBlockedText } from "../../components/TradeNotAllowed.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { OffersTable, negotiateOffer } from "../Trade/Offers.tsx";
import { TradeTabs } from "../Trade/TradeTabs.tsx";
import { useBlocked } from "../Trade/useBlocked.ts";

type Props = View<"savedTrades">;
type Offer = Props["offers"][number];

const broken = (offer: Offer) =>
	offer.missing.length > 0 || offer.missingUser.length > 0;

const clear = (offers: Offer[]) =>
	void toWorker(
		"main",
		"clearSavedTrades",
		offers.map((offer) => offer.hash),
	);

const clearItems = (offers: Offer[]): MenuItem[] => [
	{
		id: "broken",
		label: copy.savedTrades.removeBroken,
		icon: "close",
		disabled: !offers.some(broken),
		onSelect: () => clear(offers.filter(broken)),
	},
	{
		id: "all",
		label: copy.savedTrades.removeAll,
		icon: "trash",
		danger: true,
		disabled: offers.length === 0,
		onSelect: () => clear(offers),
	},
];

// Deals the user starred on any trade page, checked against today's rosters and today's mood of the other team
const SavedTrades = ({ offers, roster }: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.savedTrades.pageTitle, hideBar: true });
	const blocked = useBlocked();
	const info = teamInfoCache[userTid];
	return (
		<Page accent={teamAccentVars(info?.colors ?? [])}>
			<EntityHeader
				media={<TeamMark team={markOfInfo(info)} size="xl" />}
				context={info ? `${info.region} ${info.name}` : undefined}
				title={copy.savedTrades.pageTitle}
				details={[
					blocked ? (
						<TradeBlockedText key="blocked" reason={blocked} />
					) : (
						copy.savedTrades.fact
					),
				]}
				actions={
					<Menu label={copy.savedTrades.menu} items={clearItems(offers)} />
				}
				tabs={<TradeTabs value="saved_trades" />}
			/>
			{blocked ? null : (
				<Panel title={copy.trade.tabs.saved} flush>
					<OffersTable
						roster={roster ?? []}
						offers={offers}
						showGive
						handlers={{ negotiate: negotiateOffer }}
						empty={copy.savedTrades.empty}
					/>
				</Panel>
			)}
		</Page>
	);
};

export default SavedTrades;
