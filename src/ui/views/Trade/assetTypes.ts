import type { View } from "@fne/contract";
import type { AssetKey } from "./model.ts";

export type TradePick = Pick<
	View<"trade">["userPicks"][number],
	"dpid" | "desc" | "included" | "excluded"
>;

export type Toggle = (key: AssetKey, id: number) => void;
