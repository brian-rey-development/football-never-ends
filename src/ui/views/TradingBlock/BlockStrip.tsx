import type { TradePlayer } from "@fne/football";
import { Button, Cluster, Pairs, Popover } from "@fne/ui";
import type { LookingForState } from "../../../common/lookingFor.ts";
import { countText } from "../../../common/countText.ts";
import { money } from "../../components/domain/money.ts";
import { copy, fill } from "../../copy.ts";
import type { TradePick } from "../Trade/assetTypes.ts";
import { chosenCount, WantFields } from "./WantPanel.tsx";
import type { SetLookingForState } from "./useLookingForState.ts";

const B = copy.tradingBlock.block;

export type ClearScope = "assets" | "lookingFor";

type StripProps = {
	players: TradePlayer[];
	picks: TradePick[];
	want: LookingForState;
	setWant: SetLookingForState;
	clear: (scope: ClearScope) => void;
	ask: () => void;
	asking: boolean;
	blocked: boolean;
};

const onBlockText = (players: number, picks: number) =>
	[
		players > 0 ? countText(players, "player") : "",
		picks > 0 ? countText(picks, "pick") : "",
	]
		.filter(Boolean)
		.join(copy.trade.sides.join) || copy.trade.sides.nothing;

const wantText = (count: number) =>
	count === 0 ? B.anything : fill(B.chosen, { count });

const AskButton = ({ strip }: { strip: StripProps }) => {
	const empty = strip.players.length + strip.picks.length === 0;
	return (
		<Button
			variant="primary"
			busy={strip.asking}
			disabled={empty || strip.blocked}
			reason={
				strip.blocked
					? copy.trade.unavailable.closed
					: copy.tradingBlock.unavailable.empty
			}
			onClick={strip.ask}
		>
			{strip.asking ? copy.trade.askingAround : B.ask}
		</Button>
	);
};

// What is on the block, what the league is asked for in return, and the action that sends it around the league
export const BlockStrip = (strip: StripProps) => {
	const empty = strip.players.length + strip.picks.length === 0;
	const salary = strip.players.reduce((sum, p) => sum + p.amount, 0);
	return (
		<Cluster spread>
			<Pairs
				rows={[
					{
						label: B.title,
						value: onBlockText(strip.players.length, strip.picks.length),
					},
					{ label: B.salary, value: money(salary) },
					{
						label: copy.tradingBlock.want.title,
						value: (
							<Popover
								label={copy.tradingBlock.want.title}
								trigger={wantText(chosenCount(strip.want))}
							>
								<WantFields
									state={strip.want}
									setState={strip.setWant}
									clear={() => strip.clear("lookingFor")}
								/>
							</Popover>
						),
					},
				]}
			/>
			<Cluster gap="sm">
				<Button
					variant="quiet"
					disabled={empty}
					reason={copy.tradingBlock.unavailable.empty}
					onClick={() => strip.clear("assets")}
				>
					{B.clearBlock}
				</Button>
				<AskButton strip={strip} />
			</Cluster>
		</Cluster>
	);
};
