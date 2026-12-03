import type { Dispatch } from "react";
import type { View } from "@fne/contract";
import type { LeagueFileUploadOutput } from "../../components/LeagueFileUpload.tsx";
import { gameAttributesArrayToObject } from "../../../common/gameAttributesArrayToObject.ts";
import type { BasicInfo } from "../../../common/leagueFileTypes.ts";
import { helpers } from "../../util/helpers.ts";
import { applyRealTeamInfos } from "./applyRealTeamInfos.ts";
import type { Action } from "./newLeagueReducer.ts";
import { teamsDefault, withParsedPop } from "./newLeagueTeams.ts";

const getFileTeams = (basicInfo: BasicInfo) => {
	const fileTeams = helpers.deepCopy(basicInfo.teams);
	return fileTeams
		? helpers.addPopRank(fileTeams.map(withParsedPop))
		: teamsDefault;
};

// Need to update team and difficulty dropdowns?
const syncDropdowns = (
	gameAttributes: NonNullable<BasicInfo["gameAttributes"]>,
	dispatch: Dispatch<Action>,
) => {
	if (gameAttributes.userTid !== undefined) {
		let tid: unknown = gameAttributes.userTid;
		if (Array.isArray(tid) && tid.length > 0) {
			tid = tid.at(-1)?.value;
		}
		if (typeof tid === "number" && !Number.isNaN(tid)) {
			dispatch({ type: "setTid", tid });
		}
	}

	const difficulty = gameAttributes.difficulty;
	if (typeof difficulty === "number" && !Number.isNaN(difficulty)) {
		dispatch({ type: "setDifficulty", difficulty: String(difficulty) });
	}
};

export const handleNewLeagueFile = ({
	output,
	props,
	importing,
	dispatch,
}: {
	output: Error | LeagueFileUploadOutput;
	props: View<"newLeague">;
	importing: boolean;
	dispatch: Dispatch<Action>;
}) => {
	// Rather than instanceof Error, use Error.isError when possible - Chrome 134, Firefox 138, Safari ?
	if (output instanceof Error) {
		dispatch({
			type: "clearLeagueFile",
			defaultSettings: props.defaultSettings,
		});
		return;
	}

	const { basicInfo, file, url } = output;

	const newTeams = getFileTeams(basicInfo);

	if (basicInfo.gameAttributes) {
		if (Array.isArray(basicInfo.gameAttributes)) {
			basicInfo.gameAttributes = gameAttributesArrayToObject(
				basicInfo.gameAttributes,
			);
		}
	}

	dispatch({
		type: "newLeagueFile",
		importing,
		basicInfo,
		file,
		url,
		teams: applyRealTeamInfos(
			newTeams,
			props.realTeamInfo,
			basicInfo.startingSeason,
		),
		defaultSettings: props.defaultSettings,
	});

	if (basicInfo.gameAttributes) {
		syncDropdowns(basicInfo.gameAttributes, dispatch);
	}
};
