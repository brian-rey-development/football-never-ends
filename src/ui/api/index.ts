import { offerCollegeChannel } from "../util/collegeCompute.ts";
import { realtimeUpdate } from "../util/realtimeUpdate.ts";
import { localActions } from "../util/local.ts";
import {
	showNotification,
	type ShowNotificationOptions,
} from "../util/showNotification.ts";
import type { LocalStateUI } from "../../common/types/ui.ts";
import type { UpdateEvents } from "../../common/types/updateEvents.ts";
import type { GameAttributesLeague } from "../../common/types/gameAttributes.ts";
import { crossTabEmitter } from "../util/crossTabEmitter.ts";
import { requestPersistentStorage } from "../util/requestPersistentStorage.tsx";
import {
	rememberedGraphParamsKeys,
	type RememberedGraphParams,
	type RememberedGraphParamsPage,
} from "../../common/rememberedGraphParams.ts";
import { safeLocalStorage } from "../util/safeLocalStorage.ts";
import { reportError } from "../util/reportError.ts";
import { registerGlobal } from "../../common/registerGlobal.ts";

const deleteGames = (gids: number[]) => {
	localActions.deleteGames(gids);
};

const mergeGames = (games: LocalStateUI["games"]) => {
	localActions.mergeGames(games);
};

// Should only be called from Shared Worker, to move other tabs to new league because only one can be open at a time
const newLid = async (lid: number) => {
	const parts = window.location.pathname.split("/");

	if (parts[1] === "l" && Number.parseInt(parts[2]!) !== lid) {
		parts[2] = String(lid);
		const newPathname = parts.join("/");
		await realtimeUpdate(["firstRun"], newPathname);
		localActions.update({
			lid,
		});
	}
};

async function realtimeUpdate2(
	updateEvents: UpdateEvents = [],
	url?: string,
	raw?: Record<string, unknown>,
) {
	await realtimeUpdate(updateEvents, url, raw);
}

const resetLeague = () => {
	localActions.resetLeague();
};

const setGameAttributes = (
	gameAttributes: Partial<GameAttributesLeague>,
	flagOverrides: LocalStateUI["flagOverrides"] | undefined,
) => {
	localActions.updateGameAttributes(gameAttributes, flagOverrides);
};

const showNotification2 = (options: ShowNotificationOptions) => {
	showNotification(options);
};

const updateLocal = (obj: Partial<LocalStateUI>) => {
	localActions.update(obj);
};

const crossTabEmit = (
	parameters: Parameters<(typeof crossTabEmitter)["emit"]>,
) => {
	crossTabEmitter.emit(...parameters);
};

const getRememberedGraphParams = (
	page: RememberedGraphParamsPage,
): RememberedGraphParams | undefined => {
	const json = safeLocalStorage.getItem(rememberedGraphParamsKeys[page]);
	if (json === null) {
		return undefined;
	}
	try {
		return JSON.parse(json);
	} catch {
		return undefined;
	}
};

const api = {
	crossTabEmit,
	deleteGames,
	getRememberedGraphParams,
	mergeGames,
	newLid,
	offerCollegeChannel,
	reportError,
	realtimeUpdate: realtimeUpdate2,
	requestPersistentStorage,
	resetLeague,
	setGameAttributes,
	showNotification: showNotification2,
	updateLocal,
};

export default api;

type Api = typeof api;

declare module "@fne/contract" {
	interface UiApi extends Api {}
}

registerGlobal({ api });
