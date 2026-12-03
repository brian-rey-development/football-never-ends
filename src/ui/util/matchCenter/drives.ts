import { toDrives as toDriveSummaries, type DriveContext } from "@fne/football";
import type { Drive, Play } from "./types.ts";

export const toDrives = (plays: readonly Play[], info: DriveContext): Drive[] =>
	toDriveSummaries(
		plays.map((play) => ({ ...play, intercepted: !!play.pass?.intercepted })),
		info,
	);
