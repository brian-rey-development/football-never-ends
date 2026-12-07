import type { ReactNode } from "react";
import type { TradePlayer } from "@fne/football";
import type { View } from "@fne/contract";
import type { MarkTeam } from "@fne/ui";
import type { Toggle } from "./assetTypes.ts";
import type { CapState } from "./cap.ts";
import type { PositionChange } from "./impact.ts";
import type { Side } from "./model.ts";

type Summary = View<"trade">["summary"];

export type DealState = {
	asking: boolean;
	message: string | undefined;
	accepted: boolean;
	canUndo: boolean;
};

export type DealActions = {
	ask: () => void;
	propose: () => void;
	clear: () => void;
	undo: () => void;
	toggle: (side: Side) => Toggle;
};

export type RosterSize = { before: number; after: number; max: number };

// One team's half of the deal: who it is, what it receives from the other team, and where its payroll and roster land
export type DealSide = {
	mark: MarkTeam;
	name: string;
	shortName: string;
	// The roster the received assets come from, which is the other team's
	from: Side;
	players: TradePlayer[];
	picks: Summary["teams"][number]["picks"];
	changes: PositionChange[];
	cap: CapState;
	roster: RosterSize;
	toggle: Toggle;
};

// Why the offer cannot go out, as the sentence the verdict shows and as the reason the disabled button gives
export type Blocker = { text: string; detail: ReactNode };

export type Status =
	| { kind: "empty" }
	| { kind: "ready" }
	| { kind: "blocked"; blockers: Blocker[] };

export const rosterOver = (roster: RosterSize) =>
	Math.max(0, roster.after - roster.max);
