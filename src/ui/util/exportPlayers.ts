import { toWorker } from "./toWorker.ts";

// For seasonsByPid, key is pid and value is season. No support for exporting the same player from multiple seasons
export const exportPlayers = async (
	seasonsByPid: Map<number, number | "latest">,
	abortSignal?: AbortSignal,
) => {
	const filename = await toWorker("main", "getExportFilename", "players");

	if (abortSignal?.aborted) {
		return;
	}

	const { downloadFileStream, makeExportStream } =
		await import("./exportLeague.ts");

	if (abortSignal?.aborted) {
		return;
	}

	const readableStream = await makeExportStream(["players"], {
		abortSignal,
		filter: {
			players: (p) => seasonsByPid.has(p.pid),
		},
		forEach: {
			players: (p) => {
				const exportedSeason = seasonsByPid.get(p.pid);
				Object.assign(p, {
					exportedSeason:
						exportedSeason === "latest"
							? p.ratings.at(-1)!.season
							: exportedSeason,
				});

				for (const key of NON_EXPORTED_FIELDS) {
					Reflect.deleteProperty(p, key);
				}
			},
		},
	});

	if (abortSignal?.aborted) {
		return;
	}

	const fileStream = await downloadFileStream(false, filename, false);

	if (abortSignal?.aborted) {
		return;
	}

	await readableStream.pipeThrough(new TextEncoderStream()).pipeTo(fileStream);
};

// Derived or league-specific, so they are recomputed when the player is imported
const NON_EXPORTED_FIELDS = [
	"gamesUntilTradable",
	"numDaysFreeAgent",
	"ptModifier",
	"rosterOrder",
	"statsTids",
	"value",
	"valueNoPot",
	"valueWithContract",
	"watch",
	"yearsFreeAgent",
];
