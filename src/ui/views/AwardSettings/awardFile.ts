import { awardSettingsSchema } from "../../../common/schemas.ts";
import {
	GAME_ACRONYM,
	LEAGUE_DATABASE_VERSION,
} from "../../../common/constants.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { copy } from "../../copy.ts";
import { downloadFile } from "../../util/downloadFile.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	getUniqueErrorMessages,
	zodErrorsToErrorMessages,
} from "./editingState.ts";

type Awards = GameAttributesLeague["awards"];

export const downloadAwards = (awards: Awards) => {
	downloadFile(
		`${GAME_ACRONYM}_award_settings.json`,
		JSON.stringify(
			{ version: LEAGUE_DATABASE_VERSION, gameAttributes: { awards } },
			undefined,
			2,
		),
		"application/json",
	);
};

export type ReadAwards = { awards: Awards } | { errorMessages: string[] };

// The award settings of a league file the user picked, or what is wrong with them
export const readAwardsFile = async (file: File): Promise<ReadAwards> => {
	const { basicInfo } = await toWorker("leagueFileUpload", "initialCheck", {
		file,
	});
	if (!basicInfo.gameAttributes) {
		throw new Error(copy.awardSettings.noSettings);
	}
	if (!basicInfo.gameAttributes.awards) {
		throw new Error(copy.awardSettings.noAwardSettings);
	}
	const result = awardSettingsSchema.safeParse(basicInfo.gameAttributes.awards);
	return result.success
		? { awards: result.data }
		: {
				errorMessages: getUniqueErrorMessages(
					zodErrorsToErrorMessages(result.error),
					basicInfo.gameAttributes.awards,
				),
			};
};
