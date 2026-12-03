import g from "../worker/util/g.ts";
import helpers from "../worker/util/helpers.ts";
import "../worker/index.ts";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../common/constants.ts";
import { getDefaultSettings } from "../worker/views/newLeague.ts";
import type { NewLeagueSettings } from "../common/settingsTypes.ts";
import { last } from "@fne/kernel";
import { defaultGameAttributes } from "../common/defaultGameAttributes.ts";
import { deleteDB } from "@dumbmatter/idb";
import connectMeta from "../worker/db/connectMeta.ts";
import { idb } from "../worker/db/idb.ts";
import { SafeIdb } from "../worker/db/SafeIdb.ts";
import { startAutoPlay } from "../worker/core/league/autoPlay.ts";
import { createStream } from "../worker/core/league/createStream/index.ts";
import loadGameAttributes from "../worker/core/league/loadGameAttributes.ts";
import remove from "../worker/core/league/remove.ts";
import newPhase from "../worker/core/phase/newPhase.ts";
import { advanceDay } from "../worker/core/scouting/deliver.ts";

export const STARTING_SEASON = 2016;

type CreateAndSimOptions = {
	numSeasons?: number;
	afterCreate?: () => void | Promise<void>;
};

// A league with the college league off, for tests whose subject is the pro league alone and that would only get slower with a college season running beside it
export const PRO_ONLY: Partial<NewLeagueSettings> = { collegeLeague: false };

export const createSimLeague = async (
	name = "Test",
	settings: Partial<NewLeagueSettings> = {},
) => {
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
			name,
			setLeagueCreationStatus: () => {},
			settings: { ...getDefaultSettings(), ...settings },
			shuffleRosters: false,
			startingSeasonFromInput: String(STARTING_SEASON),
			teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
			tid: 0,
		},
	);
	await loadGameAttributes();
};

export const createAndSim = async ({
	numSeasons = 1,
	afterCreate,
}: CreateAndSimOptions = {}) => {
	await createSimLeague();
	await afterCreate?.();
	await startAutoPlay(STARTING_SEASON + numSeasons, PHASE.PRESEASON, {});
};

// Game weeks played before the draft in the leagues that play to it, one scouting week each in football
const WEEKS_BEFORE_DRAFT = 18;

// Plays a new league from its first phase to the start of the draft, through the phase changes and days the scouting schedule runs on
export const playToDraft = async () => {
	await newPhase(PHASE.REGULAR_SEASON, {});
	for (let week = 0; week < WEEKS_BEFORE_DRAFT; week++) {
		await advanceDay();
	}
	await newPhase(PHASE.PLAYOFFS, {});
	await newPhase(PHASE.DRAFT_LOTTERY, {});
	await newPhase(PHASE.DRAFT, {});
};

// For a file that creates more than one league: removes the current one and leaves the meta database open for the next
export const removeLeague = async () => {
	await remove(g.get("lid"));

	if (g.get("lid") !== undefined) {
		throw new Error("g.lid should be undefined");
	}
};

export const closeMeta = async () => {
	await idb.meta.close();
	await deleteDB("meta");

	// Test files of a project share a worker, and idb.meta keeps the connection that was just closed, so the next file to create a league would fail on it
	idb.meta = new SafeIdb(connectMeta);
};

export const cleanup = async () => {
	await removeLeague();
	await closeMeta();
};
