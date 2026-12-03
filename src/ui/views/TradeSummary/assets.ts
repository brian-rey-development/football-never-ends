import { plural } from "@fne/kernel";
import type { View } from "@fne/contract";
import { fill } from "../../copy.ts";

export type Team = View<"tradeSummary">["teams"][number];
export type Asset = Team["assets"][number];
export type StarterOvrs = View<"tradeSummary">["starterOvrs"];
export type Pick = Extract<Asset, { type: "realizedPick" | "unrealizedPick" }>;
export type TradedPlayer = Extract<Asset, { type: "player" | "deletedPlayer" }>;
export type Played = Extract<Asset, { type: "player" | "realizedPick" }>;

type Plural = { one: string; other: string };

export const countedForms = (forms: Plural, n: number) =>
	fill(plural(forms.one, n, forms.other), { n });

export const isPick = (asset: Asset): asset is Pick =>
	asset.type === "realizedPick" || asset.type === "unrealizedPick";

export const isTradedPlayer = (asset: Asset): asset is TradedPlayer =>
	!isPick(asset);

export const played = (asset: Asset): Played | undefined =>
	asset.type === "player" || asset.type === "realizedPick" ? asset : undefined;

export const assetKey = (asset: Asset) =>
	isPick(asset)
		? `d${asset.season}-${asset.round}-${asset.tid}`
		: `p${asset.pid}`;
