import type { PlayerWithoutKey } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import local from "../../../util/local.ts";
import { ensureExecutivesSafely } from "../../executive/gm/index.ts";
import {
	addTradedAwayToFreeAgents,
	assignStrategies,
	chooseActivePlayers,
	shuffleRosters,
} from "./activePlayers.ts";
import {
	saveGameAttributes,
	switchToNewLeague,
} from "./becomeCurrentLeague.ts";
import { saveWithCollege } from "./college.ts";
import { genDraftPicks, setNumDraftPicksCurrent } from "./draftSetup.ts";
import { finalizeActivePlayers } from "./finalizePlayers.ts";
import {
	applyRepeatSeason,
	setAutoTicketPrices,
	startPhase,
	welcomeEvent,
} from "./startLeague.ts";
import type { beforeDBStream } from "./beforeDBStream.ts";
import type { CreateStreamProps, ExtraFromStream } from "./types.ts";
import { writeLeagueTables } from "./writeLeagueTables.ts";

type BeforeResult = Awaited<ReturnType<typeof beforeDBStream>>;

export type AfterDBStreamProps = Pick<
	CreateStreamProps,
	"fromFile" | "lid" | "shuffleRosters"
> &
	Pick<
		BeforeResult,
		| "activeTids"
		| "db"
		| "gameAttributes"
		| "noStartingInjuries"
		| "realPlayerPhotos"
		| "repeatSeason"
		| "teamInfos"
		| "teamSeasons"
		| "teamStats"
		| "teams"
	> & {
		extraFromStream: ExtraFromStream;
		hasRookieContracts: boolean;
	};

const prepareRosters = (props: AfterDBStreamProps) => {
	const { activePlayers } = props.extraFromStream;
	if (props.shuffleRosters) {
		shuffleRosters(activePlayers, props.activeTids);
	}

	if (activePlayers.length > 0) {
		const { gameAttributes, teams, teamSeasons } = props;
		addTradedAwayToFreeAgents(
			activePlayers,
			teams,
			teamSeasons,
			gameAttributes.season,
		);
	}
};

// Players come from the file or are random, and the active ones are the only ones not written to the database yet
const buildActivePlayers = async (props: AfterDBStreamProps) => {
	const { activeTids, extraFromStream, teamInfos, teams } = props;
	prepareRosters(props);

	const activePlayers = await chooseActivePlayers({
		extraFromStream,
		teamInfos,
		teams,
		activeTids,
		params: props,
	});
	assignStrategies(activePlayers, teams, teamInfos);
	return activePlayers;
};

// Everything after this reads from the cache, so the new league is made the current one first
const becomeCurrentLeague = async (
	props: AfterDBStreamProps,
	activePlayers: PlayerWithoutKey[],
) => {
	const { extraFromStream, gameAttributes } = props;
	await switchToNewLeague(props.db, props.lid, gameAttributes.season);

	// Need this before calling setGameAttributes, so the "cola" draftType can see recent top draft picks
	await idb.cache.players.putAll(activePlayers);
	await saveGameAttributes(gameAttributes);
	await finalizeActivePlayers({
		fileHasPlayers: extraFromStream.activePlayers.length > 0,
		phase: gameAttributes.phase,
	});
};

const startNewLeague = async (props: AfterDBStreamProps) => {
	await applyRepeatSeason(props.repeatSeason);
	await startPhase({
		extraFromStream: props.extraFromStream,
		skipNewPhase: props.fromFile.gameAttributes?.phase !== undefined,
		teams: props.teams,
	});

	await genDraftPicks();
	await welcomeEvent(props.extraFromStream.hasEvents);
	await setAutoTicketPrices();
	await setNumDraftPicksCurrent();
};

const saveNewLeague = async ({ extraFromStream }: AfterDBStreamProps) => {
	// After the phase is final and the teams, userTids and scoutingSeed are in the cache
	await ensureExecutivesSafely();

	await saveWithCollege(extraFromStream.college);
	idb.cache.startAutoFlush();
	local.leagueLoaded = true;
};

/** Everything after the last row of the league file is written, which is putting together the players and making the new league the current one. */
export const afterDBStream = async (props: AfterDBStreamProps) => {
	const activePlayers = await buildActivePlayers(props);

	// Write final versions of everything to the DB, except active players because some post-processing uses functions that read from the cache
	await writeLeagueTables(props);

	await becomeCurrentLeague(props, activePlayers);
	await startNewLeague(props);
	await saveNewLeague(props);
};
