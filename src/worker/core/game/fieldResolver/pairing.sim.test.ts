import { afterAll, expect, test } from "vitest";
import { makeSeededRandom } from "@fne/kernel";
import { endsSnap } from "../../../../common/fieldTrack.ts";
import {
	genLeague,
	initGameSim,
} from "../../../../test/engine/calibrationLeague.ts";
import { trackedResolver } from "./tracked.ts";

const GAMES = 12;
const TIMEOUT_MS = 300_000;
const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
});

// The UI pairs tracks with plays by counting, so one snap without its ending event would shift every track after it
test(
	"every field snap logs exactly one ending event",
	async () => {
		Math.random = makeSeededRandom(21);
		await genLeague();
		const mismatches: string[] = [];
		for (let game = 0; game < GAMES; game++) {
			const { resolver, tracks } = trackedResolver(game + 1, {
				playbooks: ["airRaid", "powerRun"],
			});
			const { sim } = await initGameSim(
				[game, game + 12],
				true,
				undefined,
				resolver,
			);
			const events = sim.run().playByPlay as { type: string }[];
			const endings = events.filter(endsSnap).length;
			if (endings !== tracks.length) {
				mismatches.push(
					`game ${game}: ${tracks.length} tracks, ${endings} endings`,
				);
			}
		}
		expect(mismatches).toEqual([]);
	},
	TIMEOUT_MS,
);
