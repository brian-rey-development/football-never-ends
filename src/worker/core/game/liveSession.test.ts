import { afterAll, expect, test } from "vitest";
import { makeSeededRandom } from "@fne/kernel";
import { endsSnap } from "../../../common/fieldTrack.ts";
import { genLeague } from "../../../test/engine/calibrationLeague.ts";
import g from "../../util/g.ts";
import { gameSimSettings } from "./gameSimSettings.ts";
import { toGameSimTeam } from "./getGameResult.ts";
import { createLiveSession } from "./liveSession.ts";
import loadTeams from "./loadTeams.ts";

const TIMEOUT_MS = 120_000;
const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
});

const build = async () => {
	Math.random = makeSeededRandom(31);
	await genLeague();
	const loaded = await loadTeams([0, 1], {});
	return createLiveSession(
		{
			gid: 5,
			teams: [toGameSimTeam(loaded[0]!), toGameSimTeam(loaded[1]!)],
			doPlayByPlay: true,
			homeCourtFactor: 1,
			neutralSite: true,
			allStarGame: false,
			baseInjuryRate: g.get("injuryRate"),
			settings: gameSimSettings(),
			rng: makeSeededRandom(8),
		},
		{ playbooks: ["spread", "powerRun"] },
		{ t: 0, offense: true, defense: true },
	);
};

test(
	"a live game waits for each call and hands over only what happened since",
	async () => {
		const session = await build();
		let chunk = session.take();
		const events = [...chunk.events] as { type: string }[];
		const tracks = [...chunk.tracks];
		let calls = 0;
		while (chunk.point) {
			chunk = session.call(
				chunk.point.side === "defense"
					? { kind: "defense", coverage: "cover2" }
					: { kind: "coordinator" },
			);
			events.push(...(chunk.events as { type: string }[]));
			tracks.push(...chunk.tracks);
			calls += 1;
		}
		expect(calls).toBeGreaterThan(80);
		expect(events.filter((e) => e.type === "init")).toHaveLength(1);
		expect(events.at(-1)!.type).toBe("gameOver");
		expect(tracks).toHaveLength(events.filter(endsSnap).length);
		expect(session.call({ kind: "coordinator" }).events).toEqual([]);
	},
	TIMEOUT_MS,
);
