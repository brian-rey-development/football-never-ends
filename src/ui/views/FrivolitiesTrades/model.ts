import type { View } from "@fne/contract";

export type TradesView = View<"frivolitiesTrades">;
export type Trade = TradesView["trades"][number];
export type Side = Trade["teams"][number];
export type Asset = Side["assets"][number];
