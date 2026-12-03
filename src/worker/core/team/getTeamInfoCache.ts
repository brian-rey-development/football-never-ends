import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";

type TeamInfoSource = {
	abbrev: string;
	colors?: [string, string, string];
	disabled?: boolean;
	imgURL?: string;
	imgURLSmall?: string;
	name: string;
	region: string;
};

export const getTeamInfoCache = (
	teams: TeamInfoSource[],
): GameAttributesLeague["teamInfoCache"] =>
	teams.map((t) => ({
		abbrev: t.abbrev,
		colors: t.colors,
		disabled: t.disabled,
		imgURL: t.imgURL,
		imgURLSmall: t.imgURLSmall,
		name: t.name,
		region: t.region,
	}));
