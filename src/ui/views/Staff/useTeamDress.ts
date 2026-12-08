import { useLocal } from "../../util/local.ts";

type Colors = [string, string, string];

// The team's colours and logo, which dress the faces of its coaches
export const useTeamDress = (tid: number) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[tid];
	return {
		colors: info?.colors as Colors | undefined,
		abbrev: info?.abbrev,
		logo: info?.imgURLSmall ?? info?.imgURL,
	};
};
