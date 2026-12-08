import { afterAll, expect, test } from "vitest";
import { makeSeededRandom } from "@fne/kernel";
import { endsSnap } from "../../../../common/fieldTrack.ts";
import {
	genLeague,
	initGameSim,
} from "../../../../test/engine/calibrationLeague.ts";
import { trackedResolver } from "./tracked.ts";

const BUDGET_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
});

test(
	"a game keeps one track for each snap and stays within its budget",
	async () => {
		Math.random = makeSeededRandom(3);
		await genLeague();
		const { resolver, tracks } = trackedResolver(3, {
			playbooks: ["westCoast", "powerRun"],
		});
		const { sim } = await initGameSim([0, 1], true, undefined, resolver);
		const events = sim.run().playByPlay as { type: string }[];
		expect(tracks.length).toBe(events.filter(endsSnap).length);
		const bytes = tracks.reduce((sum, t) => sum + t.frames.byteLength, 0);
		expect(bytes).toBeLessThan(BUDGET_BYTES);
		console.log(
			`${tracks.length} tracks, ${(bytes / 1024 / 1024).toFixed(2)} MB`,
		);
	},
	TIMEOUT_MS,
);
