import type { Dispatch } from "react";
import { copy } from "../../copy.ts";
import {
	LeagueFileUpload,
	type LeagueFileUploadOutput,
} from "../../components/LeagueFileUpload.tsx";
import LeaguePartPicker from "./LeaguePartPicker.tsx";
import type { Action, State } from "./newLeagueReducer.ts";

const usesLeagueFile = (customize: State["customize"]) =>
	customize === "custom-rosters" || customize === "custom-url";

const CustomizeSelect = ({
	customize,
	defaultSettings,
	dispatch,
}: {
	customize: State["customize"];
	defaultSettings: State["settings"];
	dispatch: Dispatch<Action>;
}) => (
	<div className="mb-3">
		<select
			className="form-select"
			onChange={(event) => {
				const newCustomize = event.target.value as State["customize"];
				dispatch({
					type: "setCustomize",
					customize: newCustomize,
				});
				dispatch({
					type: "clearLeagueFile",
					defaultSettings,
				});
			}}
			value={customize}
		>
			<option value="default">{copy.newLeague.default}</option>

			<option value="custom-rosters">{copy.newLeague.uploadFile}</option>
			<option value="custom-url">{copy.newLeague.enterUrl}</option>
		</select>
		{usesLeagueFile(customize) ? (
			<p className="mt-3">{copy.newLeague.fileHelp}</p>
		) : null}
	</div>
);

export const StartFromCard = ({
	state,
	defaultSettings,
	dispatch,
	onLeagueFile,
}: {
	state: State;
	defaultSettings: State["settings"];
	dispatch: Dispatch<Action>;
	onLeagueFile: (output: Error | LeagueFileUploadOutput) => void;
}) => (
	<div className="col-sm-6 order-first order-sm-last mb-3 mb-sm-0">
		<div className="card bg-light mt-1">
			<div className="card-body" style={{ marginBottom: "-1rem" }}>
				<h2 className="card-title">{copy.newLeague.startFrom}</h2>
				<CustomizeSelect
					customize={state.customize}
					defaultSettings={defaultSettings}
					dispatch={dispatch}
				/>
				{usesLeagueFile(state.customize) ? (
					<div className="my-3">
						<LeagueFileUpload
							onLoading={() => {
								dispatch({ type: "loadingLeagueFile" });
							}}
							onDone={onLeagueFile}
							enterURL={state.customize === "custom-url"}
							initialURL={state.initialURL}
						/>
					</div>
				) : null}

				<LeaguePartPicker
					allKeys={state.allKeys}
					keptKeys={state.keptKeys}
					setKeptKeys={(keptKeys) => {
						dispatch({ type: "setKeptKeys", keptKeys });
					}}
				/>
			</div>
		</div>
	</div>
);
