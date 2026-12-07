import { Button, Text } from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { Block } from "./Block.tsx";

const COPY = copy.dangerZone.tradeDeadline;

export const TradeDeadline = ({
	godMode,
	phase,
}: {
	godMode: boolean;
	phase: number;
}) => {
	const passed = phase === PHASE.AFTER_TRADE_DEADLINE;
	const inSeason = phase === PHASE.REGULAR_SEASON || passed;
	return (
		<Block
			title={COPY.title}
			desc={COPY.desc}
			note={
				inSeason ? null : (
					<Text tone="sub" as="p">
						{copy.dangerZone.unavailable.regularSeasonOnly}
					</Text>
				)
			}
		>
			<Button
				disabled={!godMode || !inSeason}
				reason={
					godMode
						? copy.dangerZone.unavailable.regularSeasonOnly
						: copy.terms.unavailable.godMode
				}
				onClick={() => {
					toWorker("main", "toggleTradeDeadline", undefined);
				}}
			>
				{passed ? COPY.toBefore : COPY.toAfter}
			</Button>
		</Block>
	);
};
