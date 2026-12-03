import type { Dispatch, SetStateAction } from "react";
import type { Div } from "../../../../common/types/gameAttributes.ts";
import type { NewLeagueTeamWithoutRank } from "../../../../common/newLeagueTypes.ts";
import { arrayMove } from "@dnd-kit/sortable";
import { orderBy } from "../../../../common/utils.ts";
import {
	makeCIDsSequential,
	makeDIDsSequential,
	makeTIDsSequential,
	type ConfsDivsTeams,
} from "./confsDivsTeams.ts";

type State = ConfsDivsTeams;

export type Action =
	| ({
			type: "setState";
	  } & ConfsDivsTeams)
	| {
			type: "addConf";
	  }
	| {
			type: "addDiv";
			cid: number;
	  }
	| {
			type: "addTeam";
			t: NewLeagueTeamWithoutRank;
	  }
	| {
			type: "renameConf";
			cid: number;
			name: string;
	  }
	| {
			type: "renameDiv";
			did: number;
			name: string;
	  }
	| {
			type: "editTeam";
			t: NewLeagueTeamWithoutRank;
	  }
	| {
			type: "moveConf";
			cid: number;
			direction: 1 | -1;
	  }
	| {
			type: "moveDiv";
			did: number;
			direction: 1 | -1;
	  }
	| {
			type: "deleteConf";
			cid: number;
			moveToCID?: number;
	  }
	| {
			type: "deleteDiv";
			did: number;
			moveToDID?: number;
	  }
	| {
			type: "deleteTeam";
			tid: number;
	  };

type ActionOf<T extends Action["type"]> = Extract<Action, { type: T }>;

type Ctx = { rewriteTids: boolean };

const addConf = (state: State): State => {
	const maxCID =
		state.confs.length > 0
			? Math.max(...state.confs.map((conf) => conf.cid))
			: -1;
	return {
		...state,
		confs: [
			...state.confs,
			{
				cid: maxCID + 1,
				name: "New Conference",
			},
		],
	};
};

const addDiv = (
	state: State,
	action: ActionOf<"addDiv">,
	{ rewriteTids }: Ctx,
): State => {
	const maxDID =
		state.divs.length > 0 ? Math.max(...state.divs.map((div) => div.did)) : -1;
	return {
		...state,
		...makeDIDsSequential({
			divs: [
				...state.divs,
				{
					did: maxDID + 1,
					cid: action.cid,
					name: "New Division",
				},
			],
			teams: state.teams,
			rewriteTids,
		}),
	};
};

const renameConf = (state: State, action: ActionOf<"renameConf">): State => ({
	...state,
	confs: state.confs.map((conf) => {
		if (action.cid !== conf.cid) {
			return conf;
		}

		return {
			...conf,
			name: action.name,
		};
	}),
});

const renameDiv = (state: State, action: ActionOf<"renameDiv">): State => ({
	...state,
	divs: state.divs.map((div) => {
		if (action.did !== div.did) {
			return div;
		}

		return {
			...div,
			name: action.name,
		};
	}),
});

const editTeam = (
	state: State,
	action: ActionOf<"editTeam">,
	{ rewriteTids }: Ctx,
): State => {
	const newTeams = state.teams.map((t) => {
		if (t.tid !== action.t.tid) {
			return t;
		}

		return action.t;
	});
	return {
		...state,
		teams: makeTIDsSequential({ teams: newTeams, rewriteTids }),
	};
};

const moveConf = (
	state: State,
	action: ActionOf<"moveConf">,
	{ rewriteTids }: Ctx,
): State => {
	const oldIndex = state.confs.findIndex((conf) => conf.cid === action.cid);
	const newIndex = oldIndex + action.direction;

	if (newIndex < 0 || newIndex > state.confs.length - 1) {
		return state;
	}

	const newConfs = arrayMove(state.confs, oldIndex, newIndex);

	return makeCIDsSequential({
		confs: newConfs,
		divs: state.divs,
		teams: state.teams,
		rewriteTids,
	});
};

const getNeighborConfCid = (
	state: State,
	div: Div,
	direction: 1 | -1,
	divsLocal: Div[],
	indexLocal: number,
) => {
	const atBoundary =
		(indexLocal === 0 && direction === -1) ||
		(indexLocal === divsLocal.length - 1 && direction === 1);
	if (!atBoundary) {
		return -1;
	}

	const confIndex = state.confs.findIndex((conf) => conf.cid === div.cid);
	if (confIndex > 0 && direction === -1) {
		return state.confs[confIndex - 1]!.cid;
	}
	if (confIndex < state.confs.length - 1 && direction === 1) {
		return state.confs[confIndex + 1]!.cid;
	}
	return -1;
};

const reorderDivs = (
	newDivs: Div[],
	action: ActionOf<"moveDiv">,
	newCID: number,
): Div[] | undefined => {
	if (newCID >= 0) {
		// Move to new conf
		return newDivs.map((div) => {
			if (action.did !== div.did) {
				return div;
			}

			return {
				...div,
				cid: newCID,
			};
		});
	}

	// Move within conf
	const oldIndex = newDivs.findIndex((div) => div.did === action.did);
	const newIndex = oldIndex + action.direction;

	if (newIndex < 0 || newIndex > newDivs.length - 1) {
		return undefined;
	}

	return arrayMove(newDivs, oldIndex, newIndex);
};

const moveDiv = (
	state: State,
	action: ActionOf<"moveDiv">,
	{ rewriteTids }: Ctx,
): State => {
	// Make sure we're sorted by cid, to make moving between conferences easy
	const newDivs = orderBy(state.divs, "cid", "asc");

	const div = newDivs.find((div) => div.did === action.did);
	if (!div) {
		return state;
	}

	// See if we're moving at the boundary of the conference, in which case we need to switch to a new conference
	const divsLocal = newDivs.filter((div2) => div2.cid === div.cid);
	const indexLocal = divsLocal.findIndex((div) => div.did === action.did);
	const newCID = getNeighborConfCid(
		state,
		div,
		action.direction,
		divsLocal,
		indexLocal,
	);

	const newDivs2 = reorderDivs(newDivs, action, newCID);
	if (!newDivs2) {
		return state;
	}

	return {
		...state,
		...makeDIDsSequential({
			divs: newDivs2,
			teams: state.teams,
			rewriteTids,
		}),
	};
};

const reparentChildren = (
	state: State,
	cid: number,
	moveToCID: number | undefined,
) => {
	if (moveToCID === undefined) {
		// Delete children
		return {
			divs: state.divs.filter((div) => div.cid !== cid),
			teams: state.teams.filter((t) => t.cid !== cid),
		};
	}

	// Move children
	return {
		divs: state.divs.map((div) => {
			if (div.cid !== cid) {
				return div;
			}

			return {
				...div,
				cid: moveToCID,
			};
		}),
		teams: state.teams.map((t) => {
			if (t.cid !== cid) {
				return t;
			}

			return {
				...t,
				cid: moveToCID,
			};
		}),
	};
};

const deleteConf = (
	state: State,
	action: ActionOf<"deleteConf">,
	{ rewriteTids }: Ctx,
): State => {
	const { divs, teams } = reparentChildren(state, action.cid, action.moveToCID);
	const newConfs = state.confs.filter((conf) => conf.cid !== action.cid);

	return makeCIDsSequential({
		confs: newConfs,
		divs,
		teams,
		rewriteTids,
	});
};

const getTeamsAfterDivDelete = (
	state: State,
	action: ActionOf<"deleteDiv">,
) => {
	if (action.moveToDID === undefined) {
		// Delete children
		return state.teams.filter((t) => t.did !== action.did);
	}

	// Move children
	const div = state.divs.find((div) => div.did === action.moveToDID);
	if (!div) {
		throw new Error("div not found");
	}
	return state.teams.map((t) => {
		if (t.did !== action.did) {
			return t;
		}

		return {
			...t,
			did: div.did,
			cid: div.cid,
		};
	});
};

const deleteDiv = (
	state: State,
	action: ActionOf<"deleteDiv">,
	{ rewriteTids }: Ctx,
): State => {
	const newTeams = getTeamsAfterDivDelete(state, action);

	return {
		...state,
		...makeDIDsSequential({
			divs: state.divs.filter((div) => div.did !== action.did),
			teams: newTeams,
			rewriteTids,
		}),
	};
};

const setState = (
	state: State,
	action: ActionOf<"setState">,
	{ rewriteTids }: Ctx,
): State => ({
	...state,
	...makeCIDsSequential({
		confs: action.confs,
		divs: action.divs,
		teams: action.teams,
		rewriteTids,
	}),
});

const addTeam = (
	state: State,
	action: ActionOf<"addTeam">,
	{ rewriteTids }: Ctx,
): State => ({
	...state,
	teams: makeTIDsSequential({
		teams: [...state.teams, action.t],
		rewriteTids,
	}),
});

const deleteTeam = (
	state: State,
	action: ActionOf<"deleteTeam">,
	{ rewriteTids }: Ctx,
): State => ({
	...state,
	teams: makeTIDsSequential({
		teams: state.teams.filter((t) => t.tid !== action.tid),
		rewriteTids,
	}),
});

const reduce = (state: State, action: Action, ctx: Ctx): State => {
	switch (action.type) {
		case "setState":
			return setState(state, action, ctx);

		case "addConf":
			return addConf(state);

		case "addDiv":
			return addDiv(state, action, ctx);

		case "addTeam":
			return addTeam(state, action, ctx);

		case "renameConf":
			return renameConf(state, action);

		case "renameDiv":
			return renameDiv(state, action);

		case "editTeam":
			return editTeam(state, action, ctx);

		case "moveConf":
			return moveConf(state, action, ctx);

		case "moveDiv":
			return moveDiv(state, action, ctx);

		case "deleteConf":
			return deleteConf(state, action, ctx);

		case "deleteDiv":
			return deleteDiv(state, action, ctx);

		case "deleteTeam":
			return deleteTeam(state, action, ctx);

		default:
			throw new Error();
	}
};

export const makeReducer = (
	rewriteTids: boolean,
	setDirty?: Dispatch<SetStateAction<boolean>>,
) => {
	return (state: State, action: Action): State => {
		if (setDirty) {
			setDirty(true);
		}

		return reduce(state, action, { rewriteTids });
	};
};
