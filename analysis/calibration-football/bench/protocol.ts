import type {
	FourthDown,
	GameResult,
	LogSnap,
	Play,
	TwoPointTry,
} from "../types.ts";
import type { PlayerRatings, RosterGame } from "../ratingLinks.ts";

export type RosterTask = {
	kind: "rosters";
	seed: number;
	file: string;
};

export type SliceTask = {
	kind: "slice";
	index: number;
	seed: number;
	rosterFile: string;
	podTids: readonly number[];
	games: number;
};

export type Task = RosterTask | SliceTask;

export type SliceResult = {
	plays: Play[];
	fourthDowns: FourthDown[];
	games: GameResult[];
	rosterGames: RosterGame[];
	ratings: Map<string, PlayerRatings>;
	nullifiedSnaps: number;
	twoPoints: TwoPointTry[];
	snapLog: LogSnap[];
	gameIds: string[];
};

export type TaskResult = SliceResult | null;

export type WorkerRequest = { id: number; task: Task };

export type WorkerReply =
	| { id: number; ok: true; result: TaskResult }
	| { id: number; ok: false; error: string };

export type SliceModule = {
	generateRosters: (seed: number) => Promise<string>;
	playSlice: (task: SliceTask, rosters: string) => Promise<SliceResult>;
};
