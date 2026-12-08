import type { TeamIndex, PlayKind, BigPlay, StarCat } from "./base.ts";
import type { FieldPlayer } from "./roster.ts";

interface CutEvent {
	type: "cut";
}
interface BreakEvent {
	type: "break";
}
interface SnapEvent {
	type: "snap";
}
interface FlagEvent {
	type: "flag";
	text: string;
	team: TeamIndex;
}
interface ThrowEvent {
	type: "throw";
}
interface CatchEvent {
	type: "catch";
}
interface KickEvent {
	type: "kick";
}
interface HitEvent {
	type: "hit";
}
interface StarEvent {
	type: "star";
	info: FieldPlayer;
	cat: StarCat;
	team: TeamIndex;
}
interface EndEvent {
	type: "end";
	big: BigPlay | null;
	kind: PlayKind;
}
interface PeriodEvent {
	type: "period";
	text: string;
}
interface DriveEvent {
	type: "drive";
	team: TeamIndex;
	text: string; // "N plays, Y yards, M:SS"
}
interface FinalEvent {
	type: "final";
}

export type GameEvent =
	| CutEvent
	| BreakEvent
	| SnapEvent
	| FlagEvent
	| ThrowEvent
	| CatchEvent
	| KickEvent
	| HitEvent
	| StarEvent
	| EndEvent
	| PeriodEvent
	| DriveEvent
	| FinalEvent;
