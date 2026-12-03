import { ensureAiReports } from "./aiSchedule.ts";
import { advanceDay, advancePhase, deliverNow } from "./deliver.ts";
import { cancelReport, isScoutingEnabled, requestReport } from "./requests.ts";
import { getCapacity, getTeamScouting } from "./state.ts";
import { getOverview, getPlayerSummary, getRequestStates } from "./summary.ts";

export default {
	advanceDay,
	advancePhase,
	cancelReport,
	deliverNow,
	ensureAiReports,
	getCapacity,
	getOverview,
	getPlayerSummary,
	getRequestStates,
	getTeamScouting,
	isScoutingEnabled,
	requestReport,
};
