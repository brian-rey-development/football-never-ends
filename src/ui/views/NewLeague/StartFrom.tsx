import type { Dispatch } from "react";
import { Cluster, Segmented, Stack, Text, TextButton } from "@fne/ui";
import { copy } from "../../copy.ts";
import {
	LeagueFileUpload,
	type LeagueFileUploadOutput,
} from "../../components/LeagueFileUpload.tsx";
import LeaguePartPicker from "./LeaguePartPicker.tsx";
import type { Action, State } from "./newLeagueReducer.ts";

type Source = "rosters" | "file";

const SOURCES: { id: Source; label: string }[] = [
	{ id: "rosters", label: copy.newLeague.sources.newRosters },
	{ id: "file", label: copy.newLeague.sources.leagueFile },
];

type Props = {
	state: State;
	defaultSettings: State["settings"];
	dispatch: Dispatch<Action>;
	onLeagueFile: (output: Error | LeagueFileUploadOutput) => void;
};

const switchTo = (
	{ defaultSettings, dispatch }: Props,
	customize: State["customize"],
) => {
	dispatch({ type: "setCustomize", customize });
	dispatch({ type: "clearLeagueFile", defaultSettings });
};

const FileSource = (props: Props) => {
	const byUrl = props.state.customize === "custom-url";
	return (
		<Stack gap="sm">
			<Text tone="sub" as="p">
				{copy.newLeague.fileHelp}
			</Text>
			<LeagueFileUpload
				onLoading={() => props.dispatch({ type: "loadingLeagueFile" })}
				onDone={props.onLeagueFile}
				enterURL={byUrl}
				initialURL={props.state.initialURL}
			/>
			<Cluster>
				<TextButton
					onClick={() =>
						switchTo(props, byUrl ? "custom-rosters" : "custom-url")
					}
				>
					{byUrl
						? copy.newLeague.fileSource.useFile
						: copy.newLeague.fileSource.useUrl}
				</TextButton>
			</Cluster>
		</Stack>
	);
};

// New rosters or a league file. Picking the file opens its upload in place, and a loaded file lists what it can bring
export const StartFrom = (props: Props) => {
	const source: Source =
		props.state.customize === "default" ? "rosters" : "file";
	return (
		<Stack gap="md">
			<Cluster>
				<Segmented
					label={copy.newLeague.startFrom}
					items={SOURCES}
					value={source}
					onChange={(id) =>
						id === source
							? undefined
							: switchTo(props, id === "rosters" ? "default" : "custom-rosters")
					}
				/>
			</Cluster>
			{source === "file" ? <FileSource {...props} /> : null}
			<LeaguePartPicker
				allKeys={props.state.allKeys}
				keptKeys={props.state.keptKeys}
				setKeptKeys={(keptKeys) =>
					props.dispatch({ type: "setKeptKeys", keptKeys })
				}
			/>
		</Stack>
	);
};
