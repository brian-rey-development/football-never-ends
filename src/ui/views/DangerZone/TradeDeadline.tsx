import { Button, Notice, Panel, Stack } from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";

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
		<Panel title={COPY.title}>
			<Stack>
				<p>{COPY.desc}</p>
				{inSeason ? null : (
					<Notice tone="warning">{copy.dangerZone.regularSeasonOnly}</Notice>
				)}
				<div>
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
				</div>
			</Stack>
		</Panel>
	);
};
