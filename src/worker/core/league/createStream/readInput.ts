import type { LeagueDBStoreNames } from "../../../../common/leagueDb.ts";
import type { RowWriter } from "./rowWriter.ts";

type RowSink = Pick<RowWriter, "write" | "close">;

// Doesn't seem to make a difference no matter what this is, but keeping at 1 makes the progress bar nicer
const HIGH_WATER_MARK = 1;

const pipeStream = (stream: ReadableStream, { write, close }: RowSink) =>
	stream.pipeTo(
		new WritableStream(
			{ write, close },
			new CountQueuingStrategy({ highWaterMark: HIGH_WATER_MARK }),
		),
	);

// Already in memory, so skip the overhead of streaming it one row at a time
const writeInMemory = async (
	leagueData: Record<string, unknown>,
	{ write, close }: RowSink,
) => {
	for (const [key, rows] of Object.entries(leagueData)) {
		if (Array.isArray(rows)) {
			for (const value of rows) {
				await write({ key: key as LeagueDBStoreNames, value });
			}
		}
	}
	await close();
};

/** Feeds the rows of a league file to the sink. The file is a stream of rows when the user uploaded it, and is in memory for real and random players leagues. */
export const readLeagueData = (
	leagueData: ReadableStream | Record<string, unknown>,
	sink: RowSink,
) =>
	leagueData instanceof ReadableStream
		? pipeStream(leagueData, sink)
		: writeInMemory(leagueData, sink);
