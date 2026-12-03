import type { Conditions } from "../../../../common/types/env.ts";
import {
	realPlayerPhotosSchema,
	realTeamInfoSchema,
} from "../../../../common/schemas.ts";
import { idb } from "../../../db/idb.ts";
import logEvent from "../../../util/logEvent.ts";

type AttributeKey = "realPlayerPhotos" | "realTeamInfo";

type AttributesStore = {
	get(key: AttributeKey): Promise<unknown>;
};

type Schema<T> = {
	safeParse: (
		raw: unknown,
	) => { success: true; data: T } | { success: false; error: unknown };
};

type ReadRequest<T> = {
	key: AttributeKey;
	schema: Schema<T>;
	errorText: string;
};

const PLAYER_PHOTOS_REQUEST = {
	key: "realPlayerPhotos",
	schema: realPlayerPhotosSchema,
	errorText: "Invalid real player photos data ignored.",
} as const;

const TEAM_INFO_REQUEST = {
	key: "realTeamInfo",
	schema: realTeamInfoSchema,
	errorText: "Invalid real team info data ignored.",
} as const;

const readValidated = async <T>(
	attributesStore: AttributesStore,
	request: ReadRequest<T>,
	conditions: Conditions | undefined,
) => {
	const raw = await attributesStore.get(request.key);
	if (raw === undefined) {
		return undefined;
	}

	const result = request.schema.safeParse(raw);
	if (result.success) {
		return result.data;
	}

	console.error(result.error);
	const { errorText } = request;
	logEvent({ type: "error", text: errorText, saveToDb: false }, conditions);
	return undefined;
};

type FileContents = { fileHasPlayers: boolean; fileHasTeams: boolean };

const getRealTeamPlayerData = async (
	{ fileHasPlayers, fileHasTeams }: FileContents,
	conditions: Conditions | undefined,
) => {
	if (!fileHasPlayers && !fileHasTeams) {
		return { realPlayerPhotos: undefined, realTeamInfo: undefined };
	}

	const attributesStore = (await idb.meta.transaction("attributes")).store;
	const realPlayerPhotos = fileHasPlayers
		? await readValidated(attributesStore, PLAYER_PHOTOS_REQUEST, conditions)
		: undefined;
	const realTeamInfo = fileHasTeams
		? await readValidated(attributesStore, TEAM_INFO_REQUEST, conditions)
		: undefined;

	return { realPlayerPhotos, realTeamInfo };
};

export default getRealTeamPlayerData;
