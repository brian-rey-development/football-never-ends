import { isGm } from "../kernel/roles.ts";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import { LEAGUE_DATABASE_VERSION } from "../../../../common/constants.ts";
import { last } from "@fne/kernel";
import connectMeta from "../../../db/connectMeta.ts";
import { idb } from "../../../db/idb.ts";
import { SafeIdb } from "../../../db/SafeIdb.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import { getDefaultSettings } from "../../../views/newLeague.ts";
import { ensureExecutives } from "../gm/ensureExecutives.ts";
import { createStream } from "../../league/createStream/index.ts";
import loadGameAttributes from "../../league/loadGameAttributes.ts";

const TEST_STARTING_SEASON = 2016;
const TEST_USER_TID = 0;
const TEST_SEED = 424242;

const createSimLeague = async () => {
	await createStream(
		{},
		{
			confs: last(defaultGameAttributes.confs).value,
			divs: last(defaultGameAttributes.divs).value,
			fromFile: {
				gameAttributes: undefined,
				hasRookieContracts: true,
				maxGid: undefined,
				startingSeason: undefined,
				teams: undefined,
				version: LEAGUE_DATABASE_VERSION,
			},
			keptKeys: new Set(),
			lid: 0,
			name: "Hooks",
			setLeagueCreationStatus: () => {},
			// The hooks under test belong to the pro league, and a college season beside it only makes each phase change slower
			settings: { ...getDefaultSettings(), collegeLeague: false },
			shuffleRosters: false,
			startingSeasonFromInput: String(TEST_STARTING_SEASON),
			teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
			tid: TEST_USER_TID,
		},
	);
	await loadGameAttributes();
};

// Test files in a project share a worker, so earlier ones can leave a mocked idb.league or a closed idb.meta behind
export const openTestLeague = async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await createSimLeague();
};

export const freshExecutives = async () => {
	g.setWithoutSavingToDB("scoutingSeed", TEST_SEED);
	await idb.cache.executives.clear();
	await ensureExecutives();
	return (await idb.cache.executives.getAll())
		.filter(isGm)
		.toSorted((a, b) => a.eid - b.eid);
};
