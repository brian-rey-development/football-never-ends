import { copy } from "../../copy.ts";
import { RouteTabs } from "../../components/RouteTabs.tsx";

export type TradePage =
	| "trade"
	| "trading_block"
	| "trade_proposals"
	| "saved_trades";

const ITEMS = [
	{ id: "trade" as const, label: copy.terms.trade.label },
	{ id: "trading_block" as const, label: copy.terms.tradingBlock.label },
	{ id: "trade_proposals" as const, label: copy.trade.tabs.proposals },
	{ id: "saved_trades" as const, label: copy.trade.tabs.saved },
];

// Building a deal, shopping players, reading the AI's offers and the deals the user kept are four ways into the same trade, so they share tabs
export const TradeTabs = ({ value }: { value: TradePage }) => (
	<RouteTabs
		label={copy.trade.tabs.label}
		items={ITEMS}
		value={value}
		route={(page) => [page]}
	/>
);
