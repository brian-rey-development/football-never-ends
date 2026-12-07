import type { ReactNode } from "react";
import type { TradePlayer } from "@fne/football";
import {
	Button,
	Cluster,
	Table,
	Menu,
	Panel,
	StatGrid,
	TextButton,
	type Column,
	type MenuItem,
	VisuallyHidden,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { PlayerCell } from "../../components/Cells.tsx";
import type { TradePick } from "../Trade/Assets.tsx";
import { money } from "../../components/domain/money.ts";

export type ClearScope = "all" | "assets" | "lookingFor";

type Line = { key: string; asset: ReactNode; remove: () => void };

type Remove = (type: "pids" | "dpids", id: number) => void;

const PlayerAsset = ({ p }: { p: TradePlayer }) => (
	<PlayerCell
		pid={p.pid}
		name={p.name}
		sub={[
			fill(copy.tradingBlock.block.assetLine, {
				pos: p.pos,
				amount: money(p.amount),
				exp: p.exp,
			}),
		]}
	/>
);

const linesOf = (
	players: TradePlayer[],
	picks: TradePick[],
	remove: Remove,
): Line[] => [
	...players.map((p) => ({
		key: `p${p.pid}`,
		asset: <PlayerAsset p={p} />,
		remove: () => remove("pids", p.pid),
	})),
	...picks.map((dp) => ({
		key: `d${dp.dpid}`,
		asset: <SafeHtml dirty={dp.desc} />,
		remove: () => remove("dpids", dp.dpid),
	})),
];

const COLUMNS: Column<Line>[] = [
	{
		key: "asset",
		label: copy.tradingBlock.block.asset,
		align: "left",
		cell: (line) => line.asset,
	},
	{
		key: "remove",
		label: <VisuallyHidden>{copy.trade.deal.remove}</VisuallyHidden>,
		cell: (line) => (
			<TextButton onClick={line.remove}>{copy.trade.deal.remove}</TextButton>
		),
	},
];

const clearItems = (clear: (scope: ClearScope) => void): MenuItem[] => [
	{
		id: "all",
		label: copy.tradingBlock.block.clearEverything,
		icon: "close",
		onSelect: () => clear("all"),
	},
	{
		id: "assets",
		label: copy.tradingBlock.block.clearBlock,
		icon: "eraser",
		onSelect: () => clear("assets"),
	},
	{
		id: "want",
		label: copy.tradingBlock.block.clearList,
		icon: "eraser",
		onSelect: () => clear("lookingFor"),
	},
];

type BlockPanelProps = {
	players: TradePlayer[];
	picks: TradePick[];
	remove: Remove;
	clear: (scope: ClearScope) => void;
	ask: () => void;
	asking: boolean;
	blocked: boolean;
};

const AskButton = ({ panel }: { panel: BlockPanelProps }) => {
	const empty = panel.players.length + panel.picks.length === 0;
	return (
		<Cluster gap="sm">
			<Button
				variant="primary"
				busy={panel.asking}
				disabled={empty}
				reason={copy.tradingBlock.unavailable.empty}
				onClick={panel.ask}
			>
				{panel.asking ? copy.trade.askingAround : copy.tradingBlock.block.ask}
			</Button>
		</Cluster>
	);
};

const SalaryOnBlock = ({ players }: { players: TradePlayer[] }) => {
	const salary = players.reduce((sum, p) => sum + p.amount, 0);
	return (
		<StatGrid
			size="sm"
			items={[{ label: copy.tradingBlock.block.salary, value: money(salary) }]}
		/>
	);
};

// What the user is shopping, its salary, and the button that sends it around the league
export const BlockPanel = (panel: BlockPanelProps) => {
	const { players, picks, remove } = panel;
	return (
		<Panel
			title={copy.tradingBlock.block.title}
			actions={
				<Menu
					label={copy.tradingBlock.block.clearMenu}
					items={clearItems(panel.clear)}
				/>
			}
		>
			<Table
				dense
				columns={COLUMNS}
				rows={linesOf(players, picks, remove)}
				rowKey={(line) => line.key}
				empty={copy.tradingBlock.block.empty}
			/>
			{players.length > 0 ? <SalaryOnBlock players={players} /> : null}
			{panel.blocked ? null : <AskButton panel={panel} />}
		</Panel>
	);
};
