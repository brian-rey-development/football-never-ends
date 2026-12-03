import { Activity, useCallback, useState, type CSSProperties } from "react";
import { m } from "framer-motion";
import { copy } from "../../copy.ts";
import { richText } from "../../util/richText.tsx";
import { GmFields, type GmDraft } from "./GmFields.tsx";
import { animationVariants, type Screen } from "./animation.ts";
import {
	CreateButtons,
	CreationProgress,
	CustomizedSettingsLink,
} from "./CreateActions.tsx";
import {
	DifficultyField,
	LeagueNameField,
	StartingSeasonField,
} from "./LeagueFields.tsx";
import { StartFromCard } from "./StartFromCard.tsx";
import { TeamPicker } from "./TeamPicker.tsx";
import { handleNewLeagueFile } from "./handleLeagueFile.ts";
import type { NewLeagueState } from "./useNewLeagueState.ts";

export type MainScreenProps = NewLeagueState;

const LeagueIdentityFields = ({
	state,
	dispatch,
	startingSeason,
	setStartingSeason,
	disableWhileLoadingLeagueFile,
}: Pick<
	MainScreenProps,
	| "state"
	| "dispatch"
	| "startingSeason"
	| "setStartingSeason"
	| "disableWhileLoadingLeagueFile"
>) => {
	const setGm = useCallback(
		(gm: Partial<GmDraft>) => dispatch({ type: "setGm", gm }),
		[dispatch],
	);

	return (
		<>
			<LeagueNameField name={state.name} dispatch={dispatch} />

			{state.customize === "default" ? (
				<StartingSeasonField
					startingSeason={startingSeason}
					setStartingSeason={setStartingSeason}
				/>
			) : null}

			<GmFields
				gm={state.gm}
				disabled={disableWhileLoadingLeagueFile}
				onChange={setGm}
			/>
		</>
	);
};

const LeagueActions = ({
	state,
	dispatch,
	setCurrentScreen,
	createLeagueText,
	customizedSettingNames,
	disableWhileLoadingLeagueFile,
	leagueCreationID,
}: Pick<
	MainScreenProps,
	| "state"
	| "dispatch"
	| "setCurrentScreen"
	| "createLeagueText"
	| "customizedSettingNames"
	| "disableWhileLoadingLeagueFile"
	| "leagueCreationID"
>) => (
	<>
		<CreateButtons
			creating={state.creating}
			disabled={disableWhileLoadingLeagueFile}
			createLeagueText={createLeagueText}
			setCurrentScreen={setCurrentScreen}
		/>

		<CustomizedSettingsLink
			names={customizedSettingNames}
			creating={state.creating}
			dispatch={dispatch}
		/>

		<CreationProgress
			hasSource={Boolean(state.file || state.url)}
			leagueCreationID={leagueCreationID}
		/>
	</>
);

const LeagueColumn = (mainProps: MainScreenProps) => {
	const { state, dispatch, setCurrentScreen } = mainProps;

	return (
		<div className="col-sm-6">
			<LeagueIdentityFields {...mainProps} />

			<TeamPicker
				tid={state.tid}
				displayedTeams={mainProps.displayedTeams}
				canEditTeams={state.customize === "default"}
				disabled={mainProps.disableWhileLoadingLeagueFile}
				showLoadingIndicator={mainProps.showLoadingIndicator}
				dispatch={dispatch}
				setCurrentScreen={setCurrentScreen}
				equalizeRegions={mainProps.effectiveSettings.equalizeRegions}
			/>

			<DifficultyField difficulty={state.difficulty} dispatch={dispatch} />

			<LeagueActions {...mainProps} />
		</div>
	);
};

// The main screen stays mounted (but hidden) while another screen is open, so nothing on it gets reset. It is only hidden after it finishes sliding out, hence this tracking which screen it was hidden for.
const useMainScreenVisibility = (currentScreen: Screen) => {
	const [mainScreenHiddenFor, setMainScreenHiddenFor] = useState<
		Screen | undefined
	>();
	const onMainScreen = currentScreen === "default";
	const mainScreenHidden =
		!onMainScreen && mainScreenHiddenFor === currentScreen;

	return { onMainScreen, mainScreenHidden, setMainScreenHiddenFor };
};

const ImportIntro = () => (
	<>
		{richText(copy.newLeague.importIntro, {
			link: <a href="/new_league">{copy.newLeague.clickHere}</a>,
		})}
	</>
);

const MAIN_SCREEN_MAX_WIDTH = 800;

const getFormStyle = (onMainScreen: boolean): CSSProperties => ({
	maxWidth: MAIN_SCREEN_MAX_WIDTH,

	// While another screen is open, take this out of the layout so that screen is not pushed down while they slide past each other
	...(onMainScreen ? undefined : { position: "absolute", width: "100%" }),
});

export const MainScreen = (mainProps: MainScreenProps) => {
	const { props, state, dispatch, currentScreen, importing } = mainProps;
	const { onMainScreen, mainScreenHidden, setMainScreenHiddenFor } =
		useMainScreenVisibility(currentScreen);

	return (
		<Activity mode={mainScreenHidden ? "hidden" : "visible"}>
			<m.form
				variants={animationVariants}
				initial={false}
				animate={onMainScreen ? "visible" : "left"}
				onAnimationStart={(definition) => {
					if (definition === "visible") {
						setMainScreenHiddenFor(undefined);
					}
				}}
				onAnimationComplete={(definition) => {
					if (definition === "left" && !onMainScreen) {
						setMainScreenHiddenFor(currentScreen);
					}
				}}
				onSubmit={async (event) => {
					event.preventDefault();
					await mainProps.create();
				}}
				style={getFormStyle(onMainScreen)}
			>
				{importing ? <ImportIntro /> : null}
				<div className="row">
					<LeagueColumn {...mainProps} />

					{props.type === "custom" ? (
						<StartFromCard
							state={state}
							defaultSettings={props.defaultSettings}
							dispatch={dispatch}
							onLeagueFile={(output) => {
								handleNewLeagueFile({ output, props, importing, dispatch });
							}}
						/>
					) : null}
				</div>
			</m.form>
		</Activity>
	);
};
