import { useLocal } from "../../util/local.ts";

type Colors = [string, string, string];

// The team's colours and logo, which dress the head coach's face in the meeting dialog
export const useTeamDress = (tid: number) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[tid];
	return {
		colors: info?.colors as Colors | undefined,
		abbrev: info?.abbrev,
		logo: info?.imgURLSmall ?? info?.imgURL,
	};
};
