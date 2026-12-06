import type { View } from "@fne/contract";

export type RelativesView = View<"relatives">;
export type Relative = RelativesView["players"][number];
