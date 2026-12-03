import type { TradeTeams } from "../../../common/types/trade.ts";
import type { View } from "@fne/contract";
import { countText } from "../../../common/countText.ts";
import { copy } from "../../copy.ts";

export type Side = "user" | "other";

export type AssetKey = "pids" | "pidsExcluded" | "dpids" | "dpidsExcluded";

type TradeIds = Pick<
	View<"trade">,
	| "otherTid"
	| "userPids"
	| "userPidsExcluded"
	| "userDpids"
	| "userDpidsExcluded"
	| "otherPids"
	| "otherPidsExcluded"
	| "otherDpids"
	| "otherDpidsExcluded"
>;

export const teamsOf = (props: TradeIds, userTid: number): TradeTeams => [
	{
		tid: userTid,
		pids: props.userPids,
		pidsExcluded: props.userPidsExcluded,
		dpids: props.userDpids,
		dpidsExcluded: props.userDpidsExcluded,
	},
	{
		tid: props.otherTid,
		pids: props.otherPids,
		pidsExcluded: props.otherPidsExcluded,
		dpids: props.otherDpids,
		dpidsExcluded: props.otherDpidsExcluded,
	},
];

const toggled = (ids: number[], id: number) =>
	ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

export const withToggle = (
	teams: TradeTeams,
	side: Side,
	key: AssetKey,
	id: number,
): TradeTeams => {
	const [user, other] = teams;
	return side === "user"
		? [{ ...user, [key]: toggled(user[key], id) }, other]
		: [user, { ...other, [key]: toggled(other[key], id) }];
};

export const sideText = (numPlayers: number, numPicks: number) => {
	const parts = [
		numPlayers > 0 ? countText(numPlayers, "player") : "",
		numPicks > 0 ? countText(numPicks, "pick") : "",
	].filter(Boolean);
	return parts.length > 0
		? parts.join(copy.trade.sides.join)
		: copy.trade.sides.nothing;
};
