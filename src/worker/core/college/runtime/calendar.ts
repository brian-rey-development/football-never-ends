import { createQueue } from "@fne/kernel";
import { PHASE } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { toUIWithoutWaiting } from "../../../util/toUI.ts";
import { hasChannel } from "./ahead.ts";
import { playOut } from "./closeSeason.ts";
import { listenForCollege, type WorkerScope } from "./computeWorker.ts";
import {
	PROGRAMS,
	type ProgramSeed,
} from "../../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	joinFlush,
	hasPending,
	leaveFlush,
	readRecord,
} from "../io/db.ts";
import { collegeOn, currentSeason } from "../ports/enabled.ts";
import { draftContextFor } from "../io/draftContext.ts";
import * as handover from "./handover.ts";
import { advanceOffseason, OFFSEASON_STEPS } from "./offseason.ts";
import { SEASON_WEEKS } from "@fne/college";
import { warmProjection } from "../io/projection.ts";
import {
	dropLive,
	revealNextWeek,
	warmDraftClass,
	warmSeason,
} from "./reveal.ts";
import { type Alive, exclusiveRun, type Run, unlessDiscarded } from "./runs.ts";
import {
	buildWorld,
	clearWorld,
	WARMUP_OFFSEASONS,
	worldTarget,
} from "./world.ts";

type Seeds = readonly ProgramSeed[];

const ALL_STEPS: number = OFFSEASON_STEPS.length;
// The step that names the players who leave, which is all the pro draft waits for
const DEPART_ONLY = 1;
const MAX_CATCH_UP = 3;
const GAME_PHASES: number[] = [
	PHASE.REGULAR_SEASON,
	PHASE.AFTER_TRADE_DEADLINE,
	PHASE.PLAYOFFS,
];

// Hooks run one after another. `waiting` counts those not finished, so a pro day can tell that a build is under way and go on without it.
const queue = createQueue();
let waiting = 0;

const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
	waiting += 1;
	return queue(async () => {
		try {
			return await job();
		} finally {
			waiting -= 1;
		}
	});
};

// A college failure never fails the pro league
const guarded = async (label: string, job: () => Promise<unknown>) => {
	try {
		await job();
	} catch (error) {
		console.error(`College league: ${label} failed`, error);
	}
};

const background = (label: string, job: (alive: Alive) => Promise<unknown>) => {
	const work = unlessDiscarded(job);
	void guarded(label, () => enqueue(work));
};

// For tests and for code that has to see the world finished
/** @internal tests wait for the world to finish */
export const settled = async () => {
	while (waiting > 0) {
		await queue.idle();
	}
};

// A worker that has no league open has no settings
const enabled = collegeOn;

// College changes go into the database in the transaction that saves the pro league, so both are saved or neither is
export const attach = () => {
	if (enabled() && idb.cache) {
		joinFlush();
	}
};

// The live season and the weeks held from the worker belong to the league that closes, and the worker would go on playing its season for nobody
export const detach = () => {
	leaveFlush();
	dropLive();
	discardPending();
};

// A season can be played when the offseason before it has set its rosters
const isReady = async (season: number) =>
	(await readRecord("collegeSeasons", season - 1))?.offseasonStep === ALL_STEPS;

// A pro league that cannot be asked gets no class from this season end, and the college world still moves on
const draftOf = async (season: number) => {
	try {
		return await draftContextFor(season);
	} catch (error) {
		console.error("College league: reading the draft class failed", error);
		return undefined;
	}
};

const offseasonOf = async (run: Run, season: number, steps = ALL_STEPS) =>
	advanceOffseason(run, season, steps, { draft: await draftOf(season) });

const finishSeason = (season: number, steps = ALL_STEPS) =>
	exclusiveRun(
		async (run) =>
			(await playOut(run, season)) && (await offseasonOf(run, season, steps)),
	);

// A season the world can go on from: one that was started, or one whose rosters are set and that was never played
const canResume = async (season: number) =>
	(await readRecord("collegeSeasons", season)) !== undefined ||
	(await isReady(season));

// The nearest season within reach that the world stopped at. Playing a missed season costs about a third of a new world and keeps every career and record, so a few are played before a world is given up.
const stoppedAt = async (season: number) => {
	for (let behind = 1; behind <= MAX_CATCH_UP; behind++) {
		if (await canResume(season - behind)) {
			return season - behind;
		}
	}
	return undefined;
};

// What a job needs to leave a world ready: `alive` says that no discard has come since it was asked for, and `save` that a build is saved a year at a time
type Want = { season: number; seeds: Seeds; alive: Alive; save: boolean };

const catchUp = async (from: number, { season, alive }: Want) => {
	for (let missed = from; missed < season; missed++) {
		if (!alive() || !(await finishSeason(missed))) {
			return false;
		}
	}
	return true;
};

const build = ({ season, seeds, save }: Want) =>
	buildWorld(season, seeds, WARMUP_OFFSEASONS, save);

// A world too far behind was left by seasons played with the setting off, and is replaced
const replaceWorld = async (want: Want, old: boolean) =>
	(!old || (await clearWorld())) && (await build(want));

// Leaves a world whose rosters for the season are set, whatever was there: nothing, a build or a season end cut short, or an old world. Says false when a discard came first. That is asked after every read, since a run started after one would work for the league that is open by then.
const ensureWorld = async (want: Want) => {
	const { season, alive } = want;
	if (await isReady(season)) {
		return alive();
	}
	const target = await worldTarget();
	if (target === season) {
		return alive() && build(want);
	}
	const from = await stoppedAt(season);
	if (!alive()) {
		return false;
	}
	return from === undefined
		? replaceWorld(want, target !== undefined)
		: catchUp(from, want);
};

// The pro league was saved without this work, and a build is too long to lose to a closed tab, so it is saved a year at a time and once more when it is done. Work that was waiting before it belongs to a pro save that has not happened, and stays waiting. A build that a discard stopped saves nothing, since the league may be gone.
const prepare = (season: number, seeds: Seeds) =>
	background("preparing the world", async (alive) => {
		const alone = !hasPending();
		const done = await ensureWorld({ season, seeds, alive, save: alone });
		if (alone && done) {
			await commitPending();
		}
	});

// A page that can start a worker for the college games answers with one end of a channel to it
const askForWorker = () => {
	if (enabled() && !hasChannel()) {
		toUIWithoutWaiting("offerCollegeChannel", []);
	}
};

// What the first pro day and the first trade would otherwise wait for: the worker is handed the season, and its draft classes are projected
const warm = (season: number) =>
	background("getting a season ready", async (alive) => {
		if (!enabled() || !(await isReady(season)) || !alive()) {
			return;
		}
		if (hasChannel()) {
			await warmSeason(season);
		}
		await warmProjection(season);
	});

// `seeds` is for tests, here and below
export const onLeagueOpen = (seeds: Seeds = PROGRAMS) => {
	if (!enabled()) {
		return;
	}
	attach();
	askForWorker();
	prepare(currentSeason(), seeds);
	warm(currentSeason());
};

// Called once by each instance of the worker bundle
export const listen = (scope: WorkerScope) =>
	listenForCollege(scope, {
		onChannel: () => {
			if (enabled()) {
				warm(currentSeason());
			}
		},
		onLost: askForWorker,
	});

const revealDay = async (season: number, seeds: Seeds, alive: Alive) => {
	const ready = await isReady(season);
	if (!alive()) {
		return;
	}
	if (ready) {
		const week = await revealNextWeek(season);
		if (week === SEASON_WEEKS) {
			void guarded("reading the draft class ahead", () =>
				warmDraftClass(season),
			);
		}
		return;
	}
	prepare(season, seeds);
};

// One college week for each pro game day. A day that finds other work waiting does not wait for it: its week is queued behind that work, and the pro day goes on at once.
export const onDayOver = async (seeds: Seeds = PROGRAMS) => {
	if (!enabled() || !GAME_PHASES.includes(g.get("phase"))) {
		return;
	}
	const season = g.get("season");
	const busy = waiting > 0;
	const week = guarded("revealing a week", () =>
		enqueue(unlessDiscarded((alive) => revealDay(season, seeds, alive))),
	);
	if (!busy) {
		await week;
	}
};

// The steps after the first, one job each, so a hand-over asked for meanwhile is served between two of them. One that is dropped stops the chain, and the world is caught up when the league opens or a day is played.
const continueOffseason = (season: number, steps: number) =>
	background("finishing the offseason", async () => {
		const done = await exclusiveRun((run) =>
			advanceOffseason(run, season, steps),
		);
		if (done && steps < ALL_STEPS) {
			continueOffseason(season, steps + 1);
		} else if (done) {
			warm(season + 1);
		}
	});

// Before the pro draft order is set: the rest of the college season, its close and the players who leave it. The offseason that sets the next rosters follows without being waited for.
export const onSeasonOver = (season: number, seeds: Seeds = PROGRAMS) =>
	guarded("ending the season", async () => {
		if (!enabled()) {
			return;
		}
		const left = await enqueue(
			unlessDiscarded(
				async (alive) =>
					(await ensureWorld({ season, seeds, alive, save: false })) &&
					(await finishSeason(season, DEPART_ONLY)),
			),
		);
		if (left) {
			continueOffseason(season, DEPART_ONLY + 1);
		}
	});

// A hand-over that fails gives nobody, and the pro generator fills the class
const handOver = async (label: string, take: () => Promise<Player[]>) => {
	if (!enabled()) {
		return [];
	}
	try {
		return (await enqueue(unlessDiscarded(() => exclusiveRun(take)))) ?? [];
	} catch (error) {
		console.error(`College league: ${label} failed`, error);
		return [];
	}
};

// The players who left college after `season` for the draft, who leave the college world with this call
export const takeDraftClass = (season: number) =>
	handOver("handing over the draft class", () =>
		handover.takeDraftClass(season),
	);

export const takeUndrafted = (season: number) =>
	handOver("handing over the undrafted class", () =>
		handover.takeUndrafted(season),
	);

export const onSettingChange = (on: boolean, seeds: Seeds = PROGRAMS) => {
	if (on) {
		onLeagueOpen(seeds);
		return;
	}
	detach();
};
