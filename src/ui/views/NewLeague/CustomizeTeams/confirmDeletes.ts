import type { Dispatch } from "react";
import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import type { NewLeagueTeamWithoutRank } from "../../../../common/newLeagueTypes.ts";
import confirmDeleteWithChildren from "../confirmDeleteWithChildren.tsx";
import type { Action } from "./reducer.ts";

export const confirmDeleteDivision = async ({
	div,
	divs,
	confs,
	teams,
	allowDeleteTeams,
	dispatch,
}: {
	div: Div;
	divs: Div[];
	confs: Conf[];
	teams: NewLeagueTeamWithoutRank[];
	allowDeleteTeams: boolean;
	dispatch: Dispatch<Action>;
}) => {
	if (teams.length === 0) {
		dispatch({ type: "deleteDiv", did: div.did });
		return;
	}

	const siblings = divs
		.filter((div2) => div2.did !== div.did)
		.map((div2) => {
			const conf = confs.find((conf) => conf.cid === div2.cid);
			return {
				key: div2.did,
				text: `Move teams to "${div2.name}" division (${
					conf ? conf.name : "unknown conference"
				})`,
			};
		});
	const { proceed, key } = await confirmDeleteWithChildren({
		text: `When the "${div.name}" division is deleted, what should happen to its teams?`,
		deleteButtonText: "Delete division",
		deleteChildrenText: allowDeleteTeams
			? `Delete all teams in the "${div.name}" division`
			: undefined,
		siblings,
	});

	if (proceed) {
		dispatch({ type: "deleteDiv", did: div.did, moveToDID: key });
	}
};

export const confirmDeleteConference = async ({
	conf,
	confs,
	children,
	allowDeleteTeams,
	dispatch,
}: {
	conf: Conf;
	confs: Conf[];
	children: Div[];
	allowDeleteTeams: boolean;
	dispatch: Dispatch<Action>;
}) => {
	if (children.length === 0) {
		dispatch({ type: "deleteConf", cid: conf.cid });
		return;
	}

	const siblings = confs
		.filter((conf2) => conf2.cid !== conf.cid)
		.map((conf2) => ({
			key: conf2.cid,
			text: `Move divisions to "${conf2.name}" conference`,
		}));
	const { proceed, key } = await confirmDeleteWithChildren({
		text: `When the "${conf.name}" conference is deleted, what should happen to its divisions?`,
		deleteButtonText: "Delete conference",
		deleteChildrenText: allowDeleteTeams
			? `Delete all divisions in the "${conf.name}" conference`
			: undefined,
		siblings,
	});

	if (proceed) {
		dispatch({ type: "deleteConf", cid: conf.cid, moveToCID: key });
	}
};
