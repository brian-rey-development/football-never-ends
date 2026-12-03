import actions from "./actions.ts";
import * as awardSettings from "./awardSettings.ts";
import leagueFileUpload from "./leagueFileUpload.ts";
import type { WorkerMainApi } from "@fne/contract";
import { assembleDomains } from "./assemble.ts";
import playMenu from "./playMenu.ts";
import toolsMenu from "./toolsMenu.ts";
import * as exhibitionGame from "./exhibitionGame.ts";
import undoLog from "./undoLog.ts";
import { registerGlobal } from "../../common/registerGlobal.ts";
import { allStarsApi } from "./allStars.ts";
import { contractsApi } from "./contracts.ts";
import { customizePlayerApi } from "./customizePlayer.ts";
import { draftApi } from "./draft.ts";
import { eventsApi } from "./events.ts";
import { expansionApi } from "./expansion.ts";
import { exportsApi } from "./exports.ts";
import { financesApi } from "./finances.ts";
import { historyApi } from "./history.ts";
import { leagueApi } from "./league.ts";
import { notesApi } from "./notes.ts";
import { playerBioApi } from "./playerBio.ts";
import { playersApi } from "./players.ts";
import { rosterApi } from "./roster.ts";
import { scheduleApi } from "./schedule.ts";
import { sessionApi } from "./session.ts";
import { settingsApi } from "./settings.ts";
import { staffApi } from "./staff.ts";
import { teamsApi } from "./teams.ts";
import { tradesApi } from "./trades.ts";
import { watchlistApi } from "./watchlist.ts";

const main: WorkerMainApi = assembleDomains(
	allStarsApi,
	contractsApi,
	customizePlayerApi,
	draftApi,
	eventsApi,
	expansionApi,
	exportsApi,
	financesApi,
	historyApi,
	leagueApi,
	notesApi,
	playerBioApi,
	playersApi,
	rosterApi,
	scheduleApi,
	sessionApi,
	settingsApi,
	staffApi,
	teamsApi,
	tradesApi,
	watchlistApi,
);

const api = {
	actions,
	awardSettings,
	exhibitionGame,
	leagueFileUpload,
	playMenu,
	toolsMenu,
	undoLog,
	main,
};

export default api;

type Api = typeof api;

declare module "@fne/contract" {
	interface WorkerApi extends Api {}
}

registerGlobal({ api });
