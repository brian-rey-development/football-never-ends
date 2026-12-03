import { access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { LATE_PHASE_SHARE, getTimePhase } from "@fne/football/sim";
import { NFL_PERIODS, NFL_QUARTER_MINUTES } from "./constants.ts";
import { readRecords } from "./csv.ts";
import { columnIndex, readerFor, type RowReader } from "./rowReader.ts";

export const SEASONS = [2023, 2024, 2025];
export const CACHE_DIR = new URL("./.cache/", import.meta.url);

export const seasonPath = (season: number) =>
	new URL(`play_by_play_${season}.csv.gz`, CACHE_DIR);

const NFL_OVERTIME_MINUTES = 10;
const SECONDS_PER_MINUTE = 60;

export const nflTimePhase = (quarter: number, secondsLeft: number) =>
	getTimePhase({
		quarter,
		numPeriods: NFL_PERIODS,
		minutesLeft: secondsLeft / SECONDS_PER_MINUTE,
		lateMinutes:
			(quarter > NFL_PERIODS ? NFL_OVERTIME_MINUTES : NFL_QUARTER_MINUTES) *
			LATE_PHASE_SHARE,
	});

const assertDownloaded = async (path: URL) => {
	try {
		await access(path);
	} catch {
		throw new Error(
			`Missing ${fileURLToPath(path)}. Run node analysis/calibration-football/build-targets.ts first, it downloads the nflverse play-by-play files into .cache`,
		);
	}
};

export async function* readNflRows<C extends string>(
	path: URL,
	columns: readonly C[],
): AsyncGenerator<RowReader<C>> {
	await assertDownloaded(path);
	let index: ReturnType<typeof columnIndex<C>> | undefined;
	let headerLength = 0;
	for await (const record of readRecords(path)) {
		if (!index) {
			index = columnIndex(record, columns);
			headerLength = record.length;
			continue;
		}
		if (record.length !== headerLength) {
			throw new Error(
				`Malformed CSV row, expected ${headerLength} fields but got ${record.length}`,
			);
		}
		yield readerFor(record, index);
	}
}
