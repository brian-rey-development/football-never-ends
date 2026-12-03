import { useEffect, useState } from "react";
import type { Settings } from "../../../common/settingsTypes.ts";
import { toWorker } from "../../util/toWorker.ts";
import { encodeDecodeFunctions, type State } from "./SettingsForm.tsx";

export type NumPlayoffTeamsInfo =
	| {
			value: number;
			state: "error" | "loading" | "done";
	  }
	| {
			value: undefined;
			state: "error" | "loading";
	  };

type Inputs = Pick<
	State,
	"playoffsByConf" | "numGamesPlayoffSeries" | "numPlayoffByes" | "playIn"
>;

// Read from encodeDecodeFunctions inside the function, because SettingsForm imports this file and its exports do not exist yet when this module loads
const fetchNumPlayoffTeams = (inputs: Inputs, confs: Settings["confs"]) => {
	const { bool, int, jsonString } = encodeDecodeFunctions;
	return toWorker("main", "getNumPlayoffTeams", {
		confs,
		numRounds: jsonString.parse(inputs.numGamesPlayoffSeries).length,
		numPlayoffByes: int.parse(inputs.numPlayoffByes),
		playIn: bool.parse(inputs.playIn),
		playoffsByConf: bool.parse(inputs.playoffsByConf),
	});
};

const load = async (
	setInfo: (
		update: (previous: NumPlayoffTeamsInfo) => NumPlayoffTeamsInfo,
	) => void,
	inputs: Inputs,
	confs: Settings["confs"],
) => {
	setInfo(({ value }) => ({ value, state: "loading" }));
	try {
		const value = await fetchNumPlayoffTeams(inputs, confs);
		setInfo(() => ({ value, state: "done" }));
	} catch {
		setInfo(({ value }) => ({ value, state: "error" }));
	}
};

// How many teams make the playoffs under the current form values, asked of the worker whenever one of the settings that decide it changes
export const useNumPlayoffTeams = (state: State, confs: Settings["confs"]) => {
	const { playoffsByConf, numGamesPlayoffSeries, numPlayoffByes, playIn } =
		state;
	const [info, setInfo] = useState<NumPlayoffTeamsInfo>({
		value: undefined,
		state: "loading",
	});

	useEffect(() => {
		const inputs = {
			playoffsByConf,
			numGamesPlayoffSeries,
			numPlayoffByes,
			playIn,
		};
		void load(setInfo, inputs, confs);
	}, [confs, playoffsByConf, numGamesPlayoffSeries, numPlayoffByes, playIn]);

	return info;
};
