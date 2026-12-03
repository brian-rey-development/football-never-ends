import type { PlayByPlayEventOutput } from "@fne/football";
import { formatLiveGameStat } from "../formatLiveGameStat.ts";
import { UNHANDLED, type EventOfType, type TextResult } from "./textContext.ts";

const kickoffText = (event: EventOfType<"kickoff">) =>
	`${event.names[0]} kicked off${
		event.touchback
			? " for a touchback"
			: event.yds < 0
				? " into the end zone"
				: ` to the ${event.yds} yard line`
	}`;

const onsideKickRecoveryText = (event: EventOfType<"onsideKickRecovery">) =>
	`The onside kick was recovered by ${
		event.success
			? "the kicking team!"
			: `the receiving team${event.td ? " and returned for a touchdown!" : ""}`
	}`;

const puntText = (event: EventOfType<"punt">) =>
	`${event.names[0]} punted ${event.yds} yards${
		event.touchback
			? " for a touchback"
			: event.yds < 0
				? " into the end zone"
				: ""
	}`;

export const getKickText = (event: PlayByPlayEventOutput): TextResult => {
	switch (event.type) {
		case "kickoff":
			return kickoffText(event);
		case "kickoffReturn":
			return `${event.names[0]} returned the kickoff ${event.yds} yards${
				event.td
					? ` for a touchdown!${formatLiveGameStat(event.totalKrTD, "KrTD", true)}`
					: ""
			}`;
		case "onsideKick":
			return `${event.names[0]} gets ready to attempt an onside kick`;
		case "onsideKickRecovery":
			return onsideKickRecoveryText(event);
		case "punt":
			return puntText(event);
		case "puntReturn":
			return `${event.names[0]} returned the punt ${event.yds} yards${
				event.td
					? ` for a touchdown!${formatLiveGameStat(event.totalPrTD, "PrTD", true)}`
					: ""
			}`;
		case "extraPoint":
			return `${event.names[0]} ${
				event.made ? "made" : "missed"
			} the extra point`;
		case "fieldGoal":
			return `${event.names[0]} ${event.made ? "made" : "missed"} a ${
				event.yds
			} yard field goal`;
		default:
			return UNHANDLED;
	}
};
