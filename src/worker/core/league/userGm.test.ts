import { afterAll, assert, beforeAll, test } from "vitest";
import { cleanup } from "../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../test/timeouts.ts";
import {
	FIXTURE_USER_TID,
	createFootballLeague,
} from "../executive/testing/footballLeagueFixture.ts";
import g from "../../util/g.ts";
import { ensureUserGm, withUserGm } from "./userGm.ts";

const TEAMS = [{ abbrev: "A" }, { abbrev: "B" }, { abbrev: "C" }];

beforeAll(createFootballLeague, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

test("a league with no GM yet gets a name and a face on load", async () => {
	g.setWithoutSavingToDB("gmFirstName", "");
	g.setWithoutSavingToDB("gmFaceSeed", 0);
	await ensureUserGm();
	assert.notStrictEqual(g.get("gmFirstName"), "");
	assert.isAbove(g.get("gmFaceSeed"), 0);
});

test("only the user's team carries the GM's name on the wire", () => {
	g.setWithoutSavingToDB("gmFirstName", "Ana");
	g.setWithoutSavingToDB("gmLastName", "Ruiz");
	const teams = withUserGm(TEAMS, g.get("season"));
	assert.deepStrictEqual(
		teams.map((t) => t.gm),
		TEAMS.map((_, tid) => (tid === FIXTURE_USER_TID ? "Ana Ruiz" : undefined)),
	);
});

test("spectator mode credits no GM", () => {
	g.setWithoutSavingToDB("spectator", true);
	const teams = withUserGm(TEAMS, g.get("season"));
	g.setWithoutSavingToDB("spectator", false);
	assert.isTrue(teams.every((t) => t.gm === undefined));
});
