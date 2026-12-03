import { useMemo } from "react";
import { useLocal } from "../../util/local.ts";
import { teamAccentVars } from "@fne/ui";

// The shell wears the user's team color, read from the same cache that names the team
export const useUserTeamAccent = () => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const colors = teamInfoCache[userTid]?.colors;
	return useMemo(() => (colors ? teamAccentVars(colors) : undefined), [colors]);
};
