import type { View } from "@fne/contract";

export type SeasonsView = View<"frivolitiesTeamSeasons">;
export type TeamSeason = SeasonsView["teamSeasons"][number];
