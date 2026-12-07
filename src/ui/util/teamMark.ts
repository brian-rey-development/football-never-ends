import type { LocalStateUI } from "../../common/types/ui.ts";
import type { EntityBrand, MarkTeam } from "@fne/ui";
import { useLocal } from "./local.ts";

export type TeamInfo = LocalStateUI["teamInfoCache"][number];

export const markOfInfo = (info: TeamInfo | undefined): MarkTeam => ({
	abbrev: info?.abbrev ?? "",
	imgURL: info?.imgURL,
	imgURLSmall: info?.imgURLSmall,
	color: info?.colors?.[0],
});

// A team's band behind a person's header: its colors, its logo and its abbreviation as the watermark. A person without a team gets none
export const useTeamBrand = (
	tid: number | undefined,
): EntityBrand | undefined => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = tid === undefined ? undefined : teamInfoCache[tid];
	return info?.colors
		? { colors: info.colors, mark: markOfInfo(info), watermark: info.abbrev }
		: undefined;
};
