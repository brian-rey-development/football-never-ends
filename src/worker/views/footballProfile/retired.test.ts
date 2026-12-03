import { afterAll, assert, beforeAll, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { resetCache } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import { getFootballProfile } from "./index.ts";
import playerGenerate from "../../core/player/generate.ts";
import teamGenerate from "../../core/team/generate.ts";

const LID = 7853;
const RETIRED_AGE = 38;
const TIMEOUT = 60_000;

beforeAll(async () => {
	await openFakeLeague(LID);
	await resetCache({ teams: helpers.getTeamsDefault().map(teamGenerate) });
	local.playerBioInfo = await loadNames();
}, TIMEOUT);

afterAll(() => {
	closeFakeLeague();
});

test("a retired player has a profile, so the player page always renders one", async () => {
	const p = {
		...playerGenerate(PLAYER.RETIRED, RETIRED_AGE, g.get("season") - 20, false),
		pid: 1,
	};
	const profile = await getFootballProfile(p);
	assert.strictEqual(profile?.status, "retired");
	assert.isNumber(profile?.ovr.est);
});
