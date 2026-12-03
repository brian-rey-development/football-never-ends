import { csvFormat } from "d3-dsv";
import { PLAYER, DEFAULT_GAME_PREDICTION } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import local from "../util/local.ts";
import lock from "../util/lock.ts";
import * as sim from "../util/sim.ts";
import { toUI } from "../util/toUI.ts";
import * as views from "../views/index.ts";
import type { Conditions, Env } from "../../common/types/env.ts";
import type { Local, Options } from "../../common/types/ui.ts";
import type {
	UpdateEvent,
	UpdateEvents,
} from "../../common/types/updateEvents.ts";
import {
	realPlayerPhotosSchema,
	realTeamInfoSchema,
} from "../../common/schemas.ts";
import { beforeLeague, beforeNonLeague } from "../util/beforeView.ts";
import type { KeyboardShortcutsLocal } from "../../common/keyboardShortcuts.ts";
import * as z from "zod";
import { checkNaNs } from "../util/checkNaNs.ts";
import { env } from "../util/env.ts";
import { getMetaAttribute, putMetaAttribute } from "../db/metaAttributes.ts";
import { formatAll } from "../core/player/format/index.ts";

const beforeView = async (
	{
		inLeague,
		lidCurrent,
		lidUrl,
	}: {
		inLeague: boolean;
		lidCurrent: number | undefined;
		lidUrl: number | undefined;
	},
	conditions: Conditions,
) => {
	if (inLeague) {
		// idb.league check is for Safari weirdness - seems we need to reinitialize state sometimes because it is lost? idk
		if (
			lidUrl !== undefined &&
			(lidUrl !== lidCurrent || idb.league === undefined)
		) {
			await beforeLeague(lidUrl, conditions);
		}
	} else {
		// TEMP DISABLE WITH ESLINT 9 UPGRADE eslint-disable-next-line no-lonely-if
		if (lidCurrent !== undefined) {
			await beforeNonLeague(conditions);
		}
	}
};

const evalOnWorker = async (code: string) => {
	const logOutput: (string | boolean | number)[] = [];

	const originalLog = console.log;
	const originalTable = console.table;

	const log = (x: unknown) => {
		if (x === undefined) {
			return;
		}

		if (
			typeof x === "string" ||
			typeof x === "boolean" ||
			typeof x === "number"
		) {
			logOutput.push(x);
		} else {
			try {
				const json = JSON.stringify(x);
				logOutput.push(json);
			} catch (error) {
				logOutput.push(
					`Can only log JSON-serializable variables: ${error.message}`,
				);
			}
		}
	};

	const table = (rows: Record<string, unknown>[], inputColumns?: string[]) => {
		const csv = csvFormat(rows, inputColumns);
		logOutput.push(csv);
	};

	console.log = log;
	console.table = table;

	try {
		// https://stackoverflow.com/a/63972569/786644
		// eslint-disable-next-line prefer-arrow-callback
		await Object.getPrototypeOf(async function () {}).constructor(code)();

		if (logOutput.length > 0) {
			return logOutput.join("\n");
		}
	} finally {
		console.log = originalLog;
		console.table = originalTable;
	}
};

const getPlayersCommandPalette = async () => {
	const playersAll = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);

	return formatAll(playersAll, {
		attrs: ["pid", "firstName", "lastName", "abbrev", "age"],
		ratings: ["pos", "ovr", "pot"],
		season: g.get("season"),
		fuzz: true,
	});
};

const getLocal = (name: keyof Local) => {
	return local[name];
};

const ping = () => {
	return;
};

const idbCacheFlush = async () => {
	await idb.cache.flush();
};

let initRan = false;

const init = async (inputEnv: Env, conditions: Conditions) => {
	Object.assign(env, inputEnv);

	// Kind of hacky, only run this for the first host tab
	if (!initRan) {
		initRan = true;
		checkNaNs();
	}

	// Send options and current state to all new tabs
	const options = (await getMetaAttribute("options")) ?? {};
	const gamePrediction =
		(await getMetaAttribute("gamePrediction")) ?? DEFAULT_GAME_PREDICTION;
	const keyboardShortcuts = await getMetaAttribute("keyboardShortcuts");
	await toUI(
		"updateLocal",
		[
			{
				fullNames: options.fullNames,
				gamePrediction,
				gameSimInProgress: sim.isActive(),
				keyboardShortcuts,
				units: options.units,
				workerBusy: lock.isWorkerBusy(),
			},
		],
		conditions,
	);
};

// Why does this exist, just to send it back to the UI? So an action in one tab will trigger and update in all tabs! Never pass a URL here because it would apply to all tabs.
const realtimeUpdate = async (updateEvents: UpdateEvents) => {
	await toUI("realtimeUpdate", [updateEvents]);
};

type RunBeforeArgs = {
	viewId: string;
	params: unknown;
	ctxBBGM: unknown;
	updateEvents: ReadonlySet<UpdateEvent>;
	prevOutput: unknown;
	prevInputs: unknown;
};

type RunBeforeResult = {
	data: {
		redirectUrl?: string;
		[key: string]: unknown;
	};

	// Sent back as prevInputs next time, if this page is still loaded
	inputs?: unknown;

	// Next time, prevOutput only needs to contain these properties
	keepPrevOutputKeys?: string[];
};

// Shared by runBeforeLeague and runBeforeGlobal. runLoad wraps the view's load function.
const runBeforeView = async (
	{
		viewId,
		params,
		ctxBBGM,
		updateEvents,
		prevOutput,
		prevInputs,
	}: RunBeforeArgs,
	conditions: Conditions,
	runLoad: <T>(load: () => Promise<T>) => Promise<T>,
): Promise<RunBeforeResult> => {
	// https://github.com/microsoft/TypeScript/issues/21732
	// @ts-expect-error
	const view = views[viewId];

	// Return empty object rather than undefined
	const inputs = view?.processInputs?.(params, ctxBBGM) ?? {};

	if (typeof inputs.redirectUrl === "string") {
		// Short circuit from processInputs alone
		return {
			data: {
				redirectUrl: inputs.redirectUrl,
			},
		};
	}

	if (view) {
		const data = await runLoad<RunBeforeResult["data"] | undefined>(() =>
			view.load({
				inputs,
				updateEvents,
				prevInputs,
				prevOutput,
				conditions,
			}),
		);
		return {
			data: data ?? {},
			inputs,
			keepPrevOutputKeys: view.keepPrevOutputKeys,
		};
	}

	return { data: {}, inputs };
};

// For views in a league (URLs starting with /l/)
const runBeforeLeague = async (
	args: RunBeforeArgs,
	conditions: Conditions,
): Promise<RunBeforeResult | undefined> => {
	if (typeof g.get("lid") === "number" && !local.leagueLoaded) {
		return;
	}

	// A phase change leaves league data inconsistent until it's done, so wait for it
	return await runBeforeView(args, conditions, lock.runView);
};

// For views outside of a league. These never read league data, so they don't need to wait for the league to load or for a phase change.
const runBeforeGlobal = async (
	args: RunBeforeArgs,
	conditions: Conditions,
): Promise<RunBeforeResult> => {
	return await runBeforeView(args, conditions, (load) => load());
};

const onLiveSimOver = async () => {
	local.liveSimRatingsStatsPopoverPlayers = undefined;

	await toUI("updateLocal", [{ liveGameInProgress: false }]);
};

const updateKeyboardShortcuts = async (
	keyboardShortcuts: NonNullable<KeyboardShortcutsLocal>,
) => {
	await putMetaAttribute("keyboardShortcuts", keyboardShortcuts);
	await toUI("updateLocal", [{ keyboardShortcuts }]);
};

const updateOptions = async (
	options: Options & {
		realPlayerPhotos: string;
		realTeamInfo: string;
	},
) => {
	let realPlayerPhotos;
	let realTeamInfo;
	if (options.realPlayerPhotos !== "") {
		let parsedJson;
		try {
			parsedJson = JSON.parse(options.realPlayerPhotos);
		} catch (error) {
			console.log(error);
			throw new Error("Invalid JSON in real player photos");
		}

		const result = realPlayerPhotosSchema.safeParse(parsedJson);
		if (result.success) {
			realPlayerPhotos = result.data;
		} else {
			throw new Error(
				`In real player photos:<br><span style="white-space: pre-wrap">${z.prettifyError(result.error)}</span>`,
			);
		}
	}
	if (options.realTeamInfo !== "") {
		let parsedJson;
		try {
			parsedJson = JSON.parse(options.realTeamInfo);
		} catch (error) {
			console.log(error);
			throw new Error("Invalid JSON in real team info");
		}

		const result = realTeamInfoSchema.safeParse(parsedJson);
		if (result.success) {
			realTeamInfo = result.data;
		} else {
			throw new Error(
				`In real team info:<br><span style="white-space: pre-wrap">${z.prettifyError(result.error)}</span>`,
			);
		}
	}

	const attributesStore = (
		await idb.meta.transaction("attributes", "readwrite")
	).store;
	await attributesStore.put(
		{
			units: options.units,
			fullNames: options.fullNames,
			phaseChangeRedirects: options.phaseChangeRedirects,
		},
		"options",
	);
	await attributesStore.put(realPlayerPhotos, "realPlayerPhotos");
	await attributesStore.put(realTeamInfo, "realTeamInfo");
	await toUI("updateLocal", [
		{ units: options.units, fullNames: options.fullNames },
	]);
	await toUI("realtimeUpdate", [["options"]]);
};

export const sessionApi = {
	beforeView,
	runBeforeLeague,
	runBeforeGlobal,
	init,
	ping,
	getLocal,
	realtimeUpdate,
	evalOnWorker,
	updateKeyboardShortcuts,
	updateOptions,
	getPlayersCommandPalette,
	onLiveSimOver,
	idbCacheFlush,
};

type SessionApi = typeof sessionApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends SessionApi {}
}
