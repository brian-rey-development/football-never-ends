import type { Local } from "../../common/types/ui.ts";
import { UndoLog } from "../../common/UndoLog.ts";

// These persist when the user switches leagues
type PersistentKey = "undoLog";

// These variables are transient and will be reset every refresh, and also when the user switches leagues. See lock.js for more.
const getLeagueLocal = (): Omit<Local, PersistentKey> => ({
	autoPlayUntil: undefined,
	autoSave: true,
	exhibitionGamePlayers: undefined,
	fantasyDraftResults: [],
	leagueLoaded: false,
	liveSimRatingsStatsPopoverPlayers: undefined,
	phaseText: "",
	playerBioInfo: undefined,
	playerOvrMean: 47,
	playerOvrStd: 10,
	playerOvrMeanStdStale: true,
	scoutingLevels: new Map(),
	scoutingNorms: { key: "", byPos: {} },
	realPlayerActiveSeasons: undefined, // Since there may be different tids in different leagues
	seasonLeaders: undefined,
	playingUntilEndOfRound: false,
	statusText: "Idle",
	unviewedSeasonSummary: false, // Set to true when a live game sim of the final game prevents an automatic redirect to the season summary page
});

const local: Local & {
	reset: () => void;
} = {
	...getLeagueLocal(),
	undoLog: new UndoLog(),
	reset: () => {
		Object.assign(local, getLeagueLocal());
		local.undoLog.invalidate("leagueChange");
	},
};

export default local;
