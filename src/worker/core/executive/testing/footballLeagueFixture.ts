import { isGm } from "../kernel/roles.ts";
import "fake-indexeddb/auto";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import { LEAGUE_DATABASE_VERSION } from "../../../../common/constants.ts";
import type { GmExecutive } from "../../../../common/executiveTypes.ts";
import { last } from "@fne/kernel";
import connectMeta from "../../../db/connectMeta.ts";
import { idb } from "../../../db/idb.ts";
import { SafeIdb } from "../../../db/SafeIdb.ts";
import helpers from "../../../util/helpers.ts";
import { getDefaultSettings } from "../../../views/newLeague.ts";
import "../../../index.ts";
import { sentinelGm } from "./sentinelGm.ts";
import { createStream } from "../../league/createStream/index.ts";
import loadGameAttributes from "../../league/loadGameAttributes.ts";

// Test fixture. It creates a real 32 team football league, hires the GMs the way a new league does, and can overwrite some of them with sentinel traits.

const FIXTURE_STARTING_SEASON = 2016;
export const FIXTURE_USER_TID = 0;
const SENTINEL_COUNT = 3;

export const createFootballLeague = async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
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
			name: "Views",
			setLeagueCreationStatus: () => {},
			settings: getDefaultSettings(),
			shuffleRosters: false,
			startingSeasonFromInput: String(FIXTURE_STARTING_SEASON),
			teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
			tid: FIXTURE_USER_TID,
		},
	);
	await loadGameAttributes();
};

export const currentExecutives = async () =>
	(await idb.cache.executives.getAll())
		.filter(isGm)
		.toSorted((a, b) => a.eid - b.eid);

// Keeps each GM's identity and tenures and replaces the hidden parts
export const plantSentinels = async (count = SENTINEL_COUNT) => {
	const gms = (await currentExecutives()).slice(0, count);
	const planted: GmExecutive[] = [];
	for (const gm of gms) {
		const tid = gm.tenures[0]!.tid;
		const { archetype, traits, voice, memories, quotes } = sentinelGm(
			gm.eid,
			tid,
		);
		const next = { ...gm, archetype, traits, voice, memories, quotes };
		await idb.cache.executives.put(next);
		planted.push(next);
	}
	return planted;
};
