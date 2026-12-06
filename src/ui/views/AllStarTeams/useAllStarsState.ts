import { useState } from "react";
import type { View } from "@fne/contract";
import { useLocal } from "../../util/local.ts";

// Rosters can be rewritten only in god mode, between the last regular season game and the All-Star game
export const useAllStarsState = ({
	nextGameIsAllStar,
	season,
}: Pick<View<"allStarTeams">, "nextGameIsAllStar" | "season">) => {
	const { godMode, season: currentSeason } = useLocal(["godMode", "season"]);
	const [editing, setEditing] = useState(false);
	const canEdit = godMode && nextGameIsAllStar && season === currentSeason;
	return { editing: editing && canEdit, canEdit, setEditing };
};
