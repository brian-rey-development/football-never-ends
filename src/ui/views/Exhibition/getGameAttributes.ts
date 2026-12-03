import { EXHIBITION_GAME_SETTINGS } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import type { ExhibitionGameAttributes } from "../../../common/exhibitionTypes.ts";

export const getGameAttributes = (
	gameAttributes?: Partial<GameAttributesLeague>,
) => {
	const output: Partial<GameAttributesLeague> = {};
	for (const key of EXHIBITION_GAME_SETTINGS) {
		const value = gameAttributes?.[key];
		Object.assign(output, {
			[key]: value !== undefined ? value : defaultGameAttributes[key],
		});
	}

	return output as ExhibitionGameAttributes; // Every exhibition setting was filled in above
};
