// Store all info in every object so we automatically use previous values when adding a second team
export type AddEditTeamInfo = {
	type: "none" | "add" | "edit";
	addType: "random" | "league";
	did: number;
	lid: number | undefined;
	seasonLeague: number | undefined;
	tidEdit: number;
	hideDupeAbbrevs: boolean;
};

export const INITIAL_ADD_EDIT_TEAM_INFO: AddEditTeamInfo = {
	type: "none",
	addType: "random",
	did: 0,
	lid: undefined,
	seasonLeague: undefined,
	tidEdit: 0,
	hideDupeAbbrevs: false,
};
