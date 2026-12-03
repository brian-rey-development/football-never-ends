import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test, vi } from "vitest";
import { SAMPLING_TIMEOUT_MS } from "../../../test/timeouts.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { ConstantLevels } from "../../../test/setScoutingLevels.ts";
import {
	cleanup,
	createSimLeague,
	PRO_ONLY,
} from "../../../test/smoke-helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import * as teamPerception from "../player/teamPerception.ts";
import "../../index.ts";
import runPicks from "../draft/runPicks.ts";
import autoSign from "../freeAgents/autoSign.ts";
import newPhase from "../phase/newPhase.ts";
import { advanceDay } from "./deliver.ts";
import { getCapacity } from "./state.ts";
import { getTeamScouting } from "./state.ts";

// What the AI's capacity is, written as the numbers of the design and not worked out by the code that is tested: at the default budget a team files 5 reports a week, and between the start of a new league and the draft it has a week at the start of the regular season, one for each of the 18 game days played, and one at the start of the playoffs, the lottery and the draft. That is 22 weeks.
const REPORTS_PER_WEEK_AT_DEFAULT = 5;
const WEEKS_TO_THE_DRAFT = 22;
const FILED_BY_THE_DRAFT = 110;

const getAiTids = async () =>
	(await idb.cache.teams.getAll())
		.filter((t) => !t.disabled && t.tid !== g.get("userTid"))
		.map((t) => t.tid);

const filedBy = (players: readonly Player[], tid: number) =>
	players.reduce(
		(total, p) =>
			total +
			(p.aiScoutingReports?.[tid] ?? []).reduce(
				(n, report) => n + report.count,
				0,
			),
		0,
	);

const forgetReports = async () => {
	g.setWithoutSavingToDB("aiScoutingClock", { season: -1, phase: -1, days: 0 });
	const players = await idb.cache.players.getAll();
	await idb.cache.players.putAll(
		players.map((p) => ({ ...p, aiScoutingReports: undefined })),
	);
};

// Counts how many of the players the draft's teams perceive come with reports of the perceiving team on them, which is what the picks are made of
const watchPerception = () => {
	const seen = { total: 0, withReports: 0 };
	const create = teamPerception.createTeamPerception;
	const spy = vi
		.spyOn(teamPerception, "createTeamPerception")
		.mockImplementation((...args) => {
			const perceive = create(...args);
			const watched = (tid: number, p: Player) => {
				seen.total += 1;
				seen.withReports += p.aiScoutingReports?.[tid] === undefined ? 0 : 1;
				return perceive(tid, p);
			};
			return Object.assign(watched, { ovrSd: perceive.ovrSd });
		});
	return { seen, spy };
};

const GAME_DAYS = 18;

// A single pick is made from the list of players loaded at its start, which is the list that must have the reports
const draftOnePick = () => runPicks({ type: "onePick" }, {});

// The tests play one league forward, from the first week to the free agency, so each starts where the one before ended and shuffling does not apply
describe(
	"AI scouting in a league played to the draft",
	{ shuffle: false },
	() => {
		beforeAll(async () => {
			await createSimLeague("Draft reports", PRO_ONLY);
			local.scoutingLevels = new ConstantLevels(DEFAULT_LEVEL);
		}, SAMPLING_TIMEOUT_MS);
		afterAll(cleanup);

		test(
			"the first week of the season gives each AI team as many reports as the user's scouts can ask for",
			{ timeout: SAMPLING_TIMEOUT_MS },
			async () => {
				await newPhase(PHASE.REGULAR_SEASON, {});
				const players = await idb.cache.players.getAll();
				const user = getCapacity(
					getTeamScouting(await idb.cache.teams.get(g.get("userTid"))),
					DEFAULT_LEVEL,
				);
				assert.strictEqual(user.perWeek, REPORTS_PER_WEEK_AT_DEFAULT);
				for (const tid of await getAiTids()) {
					assert.strictEqual(
						filedBy(players, tid),
						user.perWeek,
						`team ${tid}`,
					);
				}
			},
		);

		test(
			"by the draft, every AI team has filed the reports of every week since",
			{ timeout: SAMPLING_TIMEOUT_MS },
			async () => {
				assert.strictEqual(
					WEEKS_TO_THE_DRAFT * REPORTS_PER_WEEK_AT_DEFAULT,
					FILED_BY_THE_DRAFT,
				);
				for (let day = 0; day < GAME_DAYS; day++) {
					await advanceDay();
				}
				await newPhase(PHASE.PLAYOFFS, {});
				await newPhase(PHASE.DRAFT_LOTTERY, {});
				await newPhase(PHASE.DRAFT, {});
				const players = await idb.cache.players.getAll();
				for (const tid of await getAiTids()) {
					assert.isAtLeast(
						filedBy(players, tid),
						FILED_BY_THE_DRAFT,
						`team ${tid}`,
					);
				}
			},
		);

		test(
			"a league loaded in the draft gets its reports before the first pick, and picks with them",
			{ timeout: SAMPLING_TIMEOUT_MS },
			async () => {
				await forgetReports();
				const { seen, spy } = watchPerception();
				try {
					await draftOnePick();
				} finally {
					spy.mockRestore();
				}
				assert.isAbove(seen.total, 0);
				assert.isAbove(seen.withReports, 0);
				const players = await idb.cache.players.getAll();
				for (const tid of await getAiTids()) {
					assert.strictEqual(
						filedBy(players, tid),
						REPORTS_PER_WEEK_AT_DEFAULT,
						`team ${tid}`,
					);
				}
			},
		);

		test(
			"a league loaded in free agency gets its reports before the free agents are listed, and keeps them through the signings",
			{ timeout: SAMPLING_TIMEOUT_MS },
			async () => {
				await runPicks({ type: "untilEnd" }, {});
				await newPhase(PHASE.RESIGN_PLAYERS, {});
				await newPhase(PHASE.FREE_AGENCY, {});
				await forgetReports();
				const before = await idb.cache.players.indexGetAll(
					"playersByTid",
					PLAYER.FREE_AGENT,
				);
				await autoSign();
				const players = await idb.cache.players.getAll();
				const filed = (await getAiTids()).map((tid) => filedBy(players, tid));
				assert.isAbove(before.length, 0);
				for (const count of filed) {
					assert.strictEqual(count, REPORTS_PER_WEEK_AT_DEFAULT);
				}
			},
		);
	},
);
