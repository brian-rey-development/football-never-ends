import type { Dispatch } from "react";
import type { View } from "@fne/contract";
import { confirm } from "../../util/confirm.tsx";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { NewLeagueTeam } from "../../../common/newLeagueTypes.ts";
import type { Action, State } from "./newLeagueReducer.ts";
import { getTeamRegionName } from "./newLeagueTeams.ts";

export type CreateLeagueContext = {
	props: View<"newLeague">;
	state: State;
	dispatch: Dispatch<Action>;
	title: string;
	startingSeason: string;
	effectiveSettings: State["settings"];
	displayedTeams: NewLeagueTeam[];
	leagueCreationID: string;
};

const confirmImport = ({
	props,
	title,
}: Pick<CreateLeagueContext, "props" | "title">) => {
	return confirm(
		`Are you sure you want to import this league? All the data currently in "${props.name}" will be overwritten.`,
		{
			okText: title,
		},
	);
};

const getLeagueSettings = (
	{ state, effectiveSettings }: CreateLeagueContext,
	settingsOverride: State["settings"] | undefined,
) => {
	// If no settingsOverride, then use difficulty from state, since user may have selected a new value
	const { typed: _typed, ...gm } = state.gm;
	return {
		...(settingsOverride ?? {
			...effectiveSettings,
			difficulty: state.difficulty,
		}),
		...gm,
	};
};

const submitToWorker = (
	ctx: CreateLeagueContext,
	settings: ReturnType<typeof getLeagueSettings>,
) => {
	const { props, state, startingSeason, displayedTeams, leagueCreationID } =
		ctx;
	const actualShuffleRosters = state.keptKeys.includes("players")
		? settings.randomization === "shuffle"
		: false;

	const startingSeasonFromInput =
		state.customize === "default" ? startingSeason : undefined;

	const teamRegionName = getTeamRegionName(state.teams, state.tid);
	safeLocalStorage.setItem("prevTeamRegionName", teamRegionName);

	// If undefined, it's random players, so make this true to not trigger this logic downstream
	const hasRookieContracts = state.basicInfo?.hasRookieContracts ?? true;

	return toWorker("main", "createLeague", {
		name: state.name,
		tid: state.tid,
		file: state.file,
		url: state.url,
		keptKeys: state.keptKeys,
		shuffleRosters: actualShuffleRosters,
		importLid: props.lid,
		startingSeasonFromInput,
		confs: state.confs,
		divs: state.divs,
		teamsFromInput: displayedTeams,
		settings,
		fromFile: {
			gameAttributes: state.basicInfo?.gameAttributes,
			maxGid: state.basicInfo?.maxGid,
			hasRookieContracts,
			startingSeason: state.basicInfo?.startingSeason,
			teams: state.basicInfo?.teams,
			version: state.basicInfo?.version,
		},
		leagueCreationID,
	});
};

export const createLeague = async (
	ctx: CreateLeagueContext,
	settingsOverride?: State["settings"],
) => {
	const { props, dispatch } = ctx;
	if (props.lid !== undefined) {
		const result = await confirmImport(ctx);
		if (!result) {
			return;
		}
	}

	dispatch({
		type: "submit",
	});

	const settings = getLeagueSettings(ctx, settingsOverride);

	try {
		const lid = await submitToWorker(ctx, settings);

		realtimeUpdate([], `/l/${lid}`);
	} catch (error) {
		dispatch({
			type: "error",
		});
		console.log(error);
		showNotification({
			type: "error",
			text: error.message,
			persistent: true,
		});
	}
};
