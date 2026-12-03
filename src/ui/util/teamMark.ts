import type { LocalStateUI } from "../../common/types/ui.ts";
import type { MarkTeam } from "@fne/ui";

export type TeamInfo = LocalStateUI["teamInfoCache"][number];

export const markOfInfo = (info: TeamInfo | undefined): MarkTeam => ({
	abbrev: info?.abbrev ?? "",
	imgURL: info?.imgURL,
	imgURLSmall: info?.imgURLSmall,
	color: info?.colors?.[0],
});
