import { stepScoutingDay } from "../../../common/scoutingReports.ts";
import type { AiScoutingClock } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { userControlsTeam } from "../../util/userControlsTeam.ts";
import { isFuzzDisabled } from "./estimate/fuzz.ts";
import { loadScoutingLevels } from "./estimate/levels.ts";
import updateOvrMeanStd from "../player/updateOvrMeanStd.ts";
import { getSpending } from "./aiSelection.ts";
import { planSpending } from "./aiStorage.ts";
import { serializeScouting } from "./state.ts";

// Teams the AI is running, which is every team but the user's own while the user is making the decisions
const getAiTids = async () => {
	const teams = await idb.cache.teams.getAll();
	return teams
		.filter((t) => !t.disabled && !userControlsTeam(t.tid))
		.map((t) => t.tid);
};

// Written to the cache and not through setGameAttributes, which would tell the UI and run its hooks for a value nobody displays
const saveClock = async (clock: AiScoutingClock) => {
	await idb.cache.gameAttributes.put({ key: "aiScoutingClock", value: clock });
	g.setWithoutSavingToDB("aiScoutingClock", clock);
};

const isCurrent = (clock: AiScoutingClock) =>
	clock.season === g.get("season") && clock.phase === g.get("phase");

const getTag = (clock: AiScoutingClock) =>
	`${clock.season}:${clock.phase}:${clock.week ?? 1}`;

// Every AI team spends its week of reports on the players it is least sure about and that matter most, never telling the user. Nothing is written until every team's week is worked out.
const planWeek = async () => {
	if (isFuzzDisabled()) {
		return [];
	}
	const tids = await getAiTids();
	await loadScoutingLevels(tids);
	await updateOvrMeanStd();
	return planSpending(await getSpending(g.get("phase"), tids));
};

// A week is filed once. The clock says so before the reports are written, so a failure part way leaves a week short and never one filed twice, and a week that failed is not tried again by every caller that asks. Anything that goes wrong is logged here and nowhere else, because what the AI does with its scouts must never stop a day or a phase.
const fileWeek = async (clock: AiScoutingClock): Promise<AiScoutingClock> => {
	const tag = getTag(clock);
	if (clock.filed === tag || clock.failed === tag) {
		return clock;
	}
	try {
		const planned = await planWeek();
		const filed = { ...clock, filed: tag };
		await saveClock(filed);
		await idb.cache.players.putAll(planned);
		return filed;
	} catch (error) {
		console.error("AI scouting reports failed", error);
		return { ...clock, filed: undefined, failed: tag };
	}
};

const startPhase = async () => {
	const begun = {
		season: g.get("season"),
		phase: g.get("phase"),
		days: 0,
		week: 1,
	};
	await saveClock(await fileWeek(begun));
};

const advanceDay = async () => {
	const clock = g.get("aiScoutingClock");
	if (!isCurrent(clock)) {
		return startPhase();
	}
	const step = stepScoutingDay(g.get("phase"), clock.days);
	const next = { ...clock, days: step.daysIntoWeek };
	const week = clock.week ?? 1;
	await saveClock(
		await fileWeek(step.newWeek ? { ...next, week: week + 1 } : next),
	);
};

const safely = (task: () => Promise<void>) =>
	serializeScouting(async () => {
		try {
			await task();
		} catch (error) {
			console.error("AI scouting clock failed", error);
		}
	});

// A phase that has had its week is not given another, which is how a league that is created or loaded in a phase with no reports gets them once, and how a new phase gets its week. It can be called whenever AI teams are about to decide.
export const ensureAiReports = () =>
	safely(async () => {
		if (!isCurrent(g.get("aiScoutingClock"))) {
			await startPhase();
		}
	});

// Days inside a phase make a week when enough of them have passed, by the same schedule as the user's scouts. The count is saved with the league, so a league that is loaded part way through a week goes on counting.
export const advanceAiDay = () => safely(advanceDay);
