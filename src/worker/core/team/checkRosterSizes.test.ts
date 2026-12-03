import { assert, beforeAll, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import playerGenerate from "../player/generate.ts";
import checkRosterSizes from "./checkRosterSizes.ts";
import teamGenerate from "./generate.ts";

beforeAll(() => {
	resetG(); // Two teams: user and AI

	g.setWithoutSavingToDB("numTeams", 2);
	g.setWithoutSavingToDB("numActiveTeams", 2);
});

// resetCacheWithPlayers({0: 10, 1: 9, [PLAYER.FREE_AGENT]: 1}) will make 10 players on team 0, 9 on team 1, and 1 free agent with a minimum contract.
const resetCacheWithPlayers = async (info: Map<number, number>) => {
	const players: PlayerWithoutKey[] = [];

	for (const [tid, numPlayers] of info) {
		for (let i = 0; i < numPlayers; i++) {
			const p = playerGenerate(tid, 30, 2017, true);

			if (tid === PLAYER.FREE_AGENT) {
				p.contractDemand!.amount = g.get("minContract");
			}

			players.push(p);
		}
	}

	const numTeams = Array.from(info.keys()).filter((tid) => tid >= 0).length;
	const teamsDefault = helpers.getTeamsDefault();
	const teams = teamsDefault.slice(0, numTeams).map(teamGenerate);

	await resetCache({
		players,
		teams,
	});
};

const countOnTeam = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid)).length;

const UNDER_MIN = 9;

test("add players to AI team under roster limit without returning error message", async () => {
	const minRosterSize = g.get("minRosterSize");
	await resetCacheWithPlayers(
		new Map([
			[0, minRosterSize],
			[1, UNDER_MIN],
			[PLAYER.FREE_AGENT, 1],
		]),
	);
	assert.strictEqual(await countOnTeam(1), UNDER_MIN);

	const userTeamSizeError = await checkRosterSizes("user");
	await checkRosterSizes("other");

	assert.strictEqual(userTeamSizeError, undefined);
	assert.strictEqual(await countOnTeam(1), minRosterSize);
});

test("automatically create a scrub when AI team needs to add a player but there is none", async () => {
	const minRosterSize = g.get("minRosterSize");
	await resetCacheWithPlayers(
		new Map([
			[0, minRosterSize],
			[1, UNDER_MIN],
		]),
	);

	const userTeamSizeError = await checkRosterSizes("user");
	await checkRosterSizes("other");

	assert.strictEqual(userTeamSizeError, undefined);
	assert.strictEqual(await countOnTeam(1), minRosterSize);
});

test("remove players to AI team over roster limit without returning error message", async () => {
	const maxRosterSize = g.get("maxRosterSize");
	const overMax = maxRosterSize + 9;
	await resetCacheWithPlayers(
		new Map([
			[0, g.get("minRosterSize")],
			[1, overMax],
		]),
	);
	assert.strictEqual(await countOnTeam(1), overMax);

	const userTeamSizeError = await checkRosterSizes("user");
	await checkRosterSizes("other");

	assert.strictEqual(userTeamSizeError, undefined);
	assert.strictEqual(await countOnTeam(1), maxRosterSize);
});

test("return error message when user team is over roster limit", async () => {
	const overMax = g.get("maxRosterSize") + 9;
	await resetCacheWithPlayers(
		new Map([
			[0, overMax],
			[1, g.get("minRosterSize")],
		]),
	);
	assert.strictEqual(await countOnTeam(g.get("userTid")), overMax);

	const userTeamSizeError = await checkRosterSizes("user");

	assert.strictEqual(typeof userTeamSizeError, "string");
	assert(userTeamSizeError?.includes("more"));
	assert(userTeamSizeError?.includes("maximum"));
	assert.strictEqual(await countOnTeam(g.get("userTid")), overMax);
});

test("return error message when user team is under roster limit", async () => {
	await resetCacheWithPlayers(
		new Map([
			[0, 9],
			[1, 10],
			[PLAYER.FREE_AGENT, 1],
		]),
	);

	// Confirm roster size under limit
	let players = await idb.cache.players.indexGetAll(
		"playersByTid",
		g.get("userTid"),
	);
	assert.strictEqual(players.length, 9); // Confirm roster size error and no auto-signing of players

	const userTeamSizeError = await checkRosterSizes("user");
	assert.strictEqual(typeof userTeamSizeError, "string");
	if (userTeamSizeError) {
		assert(userTeamSizeError.includes("less"));
		assert(userTeamSizeError.includes("minimum"));
	}
	players = await idb.cache.players.indexGetAll(
		"playersByTid",
		g.get("userTid"),
	);
	assert.strictEqual(players.length, 9);
});
