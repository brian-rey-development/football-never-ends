import type { TradePlayer } from "@fne/football";
import { copy } from "../../copy.ts";

type Labels = { sent: string };

// What changes hands stays at the top of the list whatever the filter hides, so the deal is always in view in the pane that sends it
export const pinned = (
	rows: TradePlayer[],
	all: TradePlayer[],
	labels: Labels,
) => {
	const sent = all.filter((p) => p.included);
	return sent.length === 0
		? { rows, groupOf: undefined }
		: {
				rows: [...sent, ...rows.filter((p) => !p.included)],
				groupOf: (p: TradePlayer) =>
					p.included
						? { key: "in", label: labels.sent }
						: { key: "rest", label: copy.trade.rosters.rest },
			};
};
