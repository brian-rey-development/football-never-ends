import type { Dispatch } from "react";
import { Panel, Select, Stack, Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import {
	LeagueFileUpload,
	type LeagueFileUploadOutput,
} from "../../components/LeagueFileUpload.tsx";
import LeaguePartPicker from "./LeaguePartPicker.tsx";
import type { Action, State } from "./newLeagueReducer.ts";

const usesLeagueFile = (customize: State["customize"]) =>
	customize === "custom-rosters" || customize === "custom-url";

const CUSTOMIZE_CHOICES: State["customize"][] = [
	"default",
	"custom-rosters",
	"custom-url",
];

const CUSTOMIZE_LABEL: Record<(typeof CUSTOMIZE_CHOICES)[number], string> = {
	default: copy.newLeague.default,
	"custom-rosters": copy.newLeague.uploadFile,
	"custom-url": copy.newLeague.enterUrl,
};

const CustomizeSelect = ({
	customize,
	defaultSettings,
	dispatch,
}: {
	customize: State["customize"];
	defaultSettings: State["settings"];
	dispatch: Dispatch<Action>;
}) => (
	<Select
		aria-label={copy.newLeague.startFromLabel}
		onChange={(event) => {
			const newCustomize = CUSTOMIZE_CHOICES.find(
				(choice) => choice === event.target.value,
			);
			if (newCustomize === undefined) {
				return;
			}
			dispatch({ type: "setCustomize", customize: newCustomize });
			dispatch({ type: "clearLeagueFile", defaultSettings });
		}}
		value={customize}
	>
		{CUSTOMIZE_CHOICES.map((choice) => (
			<option key={choice} value={choice}>
				{CUSTOMIZE_LABEL[choice]}
			</option>
		))}
	</Select>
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
	<Panel span={5} title={copy.newLeague.startFrom}>
		<Stack gap="md">
			<CustomizeSelect
				customize={state.customize}
				defaultSettings={defaultSettings}
				dispatch={dispatch}
			/>
			{usesLeagueFile(state.customize) ? (
				<>
					<Text tone="sub" as="p">
						{copy.newLeague.fileHelp}
					</Text>
					<LeagueFileUpload
						onLoading={() => dispatch({ type: "loadingLeagueFile" })}
						onDone={onLeagueFile}
						enterURL={state.customize === "custom-url"}
						initialURL={state.initialURL}
					/>
				</>
			) : null}
			<LeaguePartPicker
				allKeys={state.allKeys}
				keptKeys={state.keptKeys}
				setKeptKeys={(keptKeys) => dispatch({ type: "setKeptKeys", keptKeys })}
			/>
		</Stack>
	</Panel>
);
