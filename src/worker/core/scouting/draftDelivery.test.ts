import { afterAll, assert, beforeAll, test } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { mockIDBLeague } from "../../../test/helpers.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { loadTeamSeasons } from "../draft/testHelpers.ts";
import genOrder from "../draft/genOrder.ts";
import genPlayers from "../draft/genPlayers.ts";
import runPicks from "../draft/runPicks.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import { requestReport } from "./requests.ts";

const getProspect = async () => {
	const prospects = await idb.cache.players.indexGetAll(
		"playersByDraftYearRetiredYear",
		[[g.get("season")], [g.get("season"), Infinity]],
	);
	const p = prospects.find((candidate) => candidate.tid === PLAYER.UNDRAFTED);
	assert.isDefined(p);
	return p!;
};

beforeAll(async () => {
	await loadTeamSeasons();
	idb.league = mockIDBLeague();
	await setGameAttributes({ phase: PHASE.DRAFT, userTids: [0] });
	await genPlayers(g.get("season"));
	await genOrder(false, undefined, "nba1994");
	setScoutingLevels({ [g.get("userTid")]: DEFAULT_LEVEL });
});
afterAll(() => {
	// @ts-expect-error
	idb.league = undefined;
});

test("a report asked for during the draft arrives before the next picks", async () => {
	const { pid } = await getProspect();
	const result = await requestReport(pid);
	assert.isTrue(result.success);
	assert.isUndefined((await idb.cache.players.get(pid))!.scoutingReports);

	await runPicks({ type: "onePick" });

	const reports = (await idb.cache.players.get(pid))!.scoutingReports;
	assert.strictEqual(reports?.length, 1);
	assert.strictEqual(reports![0]!.deliveredPhase, PHASE.DRAFT);
});
