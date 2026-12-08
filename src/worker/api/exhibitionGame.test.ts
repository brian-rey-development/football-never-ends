import { afterAll, expect, test, vi } from "vitest";
import { makeSeededRandom } from "@fne/kernel";
import { PHASE } from "../../common/constants.ts";
import type { ExhibitionTeam } from "../../common/exhibitionTypes.ts";
import { genLeague } from "../../test/engine/calibrationLeague.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import * as ui from "../util/toUI.ts";
import { callExhibitionPlay, simExhibitionGame } from "./exhibitionGame.ts";

const TIMEOUT_MS = 60_000;
const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
});

const teamOf = async (tid: number) =>
	({
		...helpers.getTeamsDefault()[tid]!,
		season: g.get("season"),
		players: await idb.cache.players.indexGetAll("playersByTid", tid),
		depth: undefined,
		ovr: 0,
		ovrHealthy: 0,
	}) as unknown as ExhibitionTeam;

// The exhibition screen is reachable before any league is opened, so nothing may read the league's seed
test.each([undefined, { playbooks: ["spread", "powerRun"] as const }])(
	"plays an exhibition without an open league",
	async (engine) => {
		Math.random = makeSeededRandom(5);
		await genLeague();
		const teams = [await teamOf(0), await teamOf(1)] as const;
		Reflect.deleteProperty(g, "scoutingSeed");
		await expect(
			simExhibitionGame(
				{
					neutralSite: true,
					healInjuries: false,
					gameAttributes: g as never,
					phase: PHASE.REGULAR_SEASON,
					teams: [...teams],
					engine: engine && { playbooks: [...engine.playbooks] },
				},
				{},
			),
		).resolves.toBeUndefined();
	},
	TIMEOUT_MS,
);

test(
	"a coached exhibition waits for the first call and goes on from it",
	async () => {
		Math.random = makeSeededRandom(5);
		await genLeague();
		const teams = [await teamOf(0), await teamOf(1)] as const;
		await simExhibitionGame(
			{
				neutralSite: true,
				healInjuries: false,
				gameAttributes: g as never,
				phase: PHASE.REGULAR_SEASON,
				teams: [...teams],
				engine: { playbooks: ["spread", "powerRun"] },
				coached: { t: 0, offense: true, defense: true },
			},
			{},
		);
		const chunk = callExhibitionPlay({ kind: "coordinator" });
		expect(chunk.events.length).toBeGreaterThan(0);
		expect(chunk.point).toBeDefined();
	},
	TIMEOUT_MS,
);

test(
	"every player a coached game mentions later is in its first box score",
	async () => {
		Math.random = makeSeededRandom(5);
		await genLeague();
		const teams = [await teamOf(0), await teamOf(1)] as const;
		const sent = vi.spyOn(ui, "toUI");
		await simExhibitionGame(
			{
				neutralSite: true,
				healInjuries: false,
				gameAttributes: g as never,
				phase: PHASE.REGULAR_SEASON,
				teams: [...teams],
				engine: { playbooks: ["spread", "powerRun"] },
				coached: { t: 0, offense: true, defense: true },
			},
			{},
		);
		const shown = sent.mock.calls.at(-1)![1] as unknown as [
			unknown,
			unknown,
			{
				liveSim: {
					initialBoxScore: { teams: { players: { pid: number }[] }[] };
				};
			},
		];
		sent.mockRestore();
		const listed = new Set(
			shown[2].liveSim.initialBoxScore.teams.flatMap((team) =>
				team.players.map((player) => player.pid),
			),
		);
		const mentioned = new Set<number>();
		let chunk = callExhibitionPlay({ kind: "coordinator" });
		for (let i = 0; i < 40 && chunk.point; i += 1) {
			for (const event of chunk.events as { type: string; pid?: number }[]) {
				if (event.type === "stat" && event.pid !== undefined) {
					mentioned.add(event.pid);
				}
			}
			chunk = callExhibitionPlay({ kind: "coordinator" });
		}
		expect(mentioned.size).toBeGreaterThan(8);
		expect([...mentioned].filter((pid) => !listed.has(pid))).toEqual([]);
	},
	TIMEOUT_MS,
);
