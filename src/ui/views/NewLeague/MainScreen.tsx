import { Activity, useCallback, useState, type CSSProperties } from "react";
import { m } from "framer-motion";
import {
	Cluster,
	Divider,
	FormGrid,
	Panel,
	SectionHeading,
	Stack,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { richText } from "../../util/richText.tsx";
import { GmFields, type GmDraft } from "./GmFields.tsx";
import { animationVariants, type Screen } from "./animation.ts";
import {
	CreateButtons,
	CreationProgress,
	CustomizedSettingsLink,
} from "./CreateActions.tsx";
import { DifficultyField, NameAndSeason } from "./LeagueFields.tsx";
import { StartFrom } from "./StartFrom.tsx";
import { TeamSection, TeamSectionActions } from "./TeamSection.tsx";
import { handleNewLeagueFile } from "./handleLeagueFile.ts";
import type { NewLeagueState } from "./useNewLeagueState.ts";

export type MainScreenProps = NewLeagueState;

const ImportIntro = () => (
	<Text tone="sub" as="div">
		{richText(copy.newLeague.importIntro, {
			link: <a href="/new_league">{copy.newLeague.clickHere}</a>,
		})}
	</Text>
);

const teamProps = (main: MainScreenProps) => ({
	tid: main.state.tid,
	displayedTeams: main.displayedTeams,
	confs: main.state.confs,
	divs: main.state.divs,
	canEditTeams: main.state.customize === "default",
	disabled: main.disableWhileLoadingLeagueFile,
	equalizeRegions: main.effectiveSettings.equalizeRegions,
	dispatch: main.dispatch,
	setCurrentScreen: main.setCurrentScreen,
});

const LeagueSection = ({
	state,
	dispatch,
	startingSeason,
	setStartingSeason,
}: MainScreenProps) => (
	<Stack gap="md">
		<SectionHeading>{copy.newLeague.panels.league}</SectionHeading>
		<NameAndSeason
			name={state.name}
			dispatch={dispatch}
			startingSeason={
				state.customize === "default" ? startingSeason : undefined
			}
			setStartingSeason={setStartingSeason}
		/>
		<DifficultyField difficulty={state.difficulty} dispatch={dispatch} />
	</Stack>
);

const GmSection = ({
	state,
	dispatch,
	disableWhileLoadingLeagueFile,
}: MainScreenProps) => {
	const setGm = useCallback(
		(gm: Partial<GmDraft>) => dispatch({ type: "setGm", gm }),
		[dispatch],
	);
	return (
		<Stack gap="md">
			<SectionHeading>{copy.userGm.title}</SectionHeading>
			<GmFields
				gm={state.gm}
				disabled={disableWhileLoadingLeagueFile}
				onChange={setGm}
			/>
		</Stack>
	);
};

const TeamHead = (main: MainScreenProps) => (
	<Cluster spread>
		<SectionHeading>{copy.newLeague.panels.team}</SectionHeading>
		<Cluster gap="sm">
			{main.showLoadingIndicator ? (
				<Text tone="sub">{copy.exhibition.loading}</Text>
			) : null}
			<TeamSectionActions {...teamProps(main)} />
		</Cluster>
	</Cluster>
);

const StartFromSection = (main: MainScreenProps) =>
	main.props.type === "custom" ? (
		<>
			<Divider />
			<Stack gap="md">
				<SectionHeading>{copy.newLeague.startFrom}</SectionHeading>
				<StartFrom
					state={main.state}
					defaultSettings={main.props.defaultSettings}
					dispatch={main.dispatch}
					onLeagueFile={(output) => {
						handleNewLeagueFile({
							output,
							props: main.props,
							importing: main.importing,
							dispatch: main.dispatch,
						});
					}}
				/>
			</Stack>
		</>
	) : null;

// The customized settings and the creation progress sit at the left of the footer, the two buttons at its right
const Footer = (main: MainScreenProps) => (
	<>
		<Divider />
		<Cluster spread>
			<Stack gap="xs">
				<CustomizedSettingsLink
					names={main.customizedSettingNames}
					creating={main.state.creating}
					dispatch={main.dispatch}
				/>
				<CreationProgress
					hasSource={Boolean(main.state.file || main.state.url)}
					leagueCreationID={main.leagueCreationID}
				/>
			</Stack>
			<CreateButtons
				creating={main.state.creating}
				disabled={main.disableWhileLoadingLeagueFile}
				createLeagueText={main.createLeagueText}
				setCurrentScreen={main.setCurrentScreen}
			/>
		</Cluster>
	</>
);

// One decision in order: the team, then the league and the GM side by side, then the source, and the action that creates it at the bottom right
const DecisionPanel = (main: MainScreenProps) => (
	<Panel>
		<Stack gap="lg">
			{main.importing ? <ImportIntro /> : null}
			<Stack gap="md">
				<TeamHead {...main} />
				<TeamSection {...teamProps(main)} />
			</Stack>
			<Divider />
			<FormGrid>
				<LeagueSection {...main} />
				<GmSection {...main} />
			</FormGrid>
			<StartFromSection {...main} />
			<Footer {...main} />
		</Stack>
	</Panel>
);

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

// While another screen is open, take this out of the layout so that screen is not pushed down while they slide past each other
const getFormStyle = (onMainScreen: boolean): CSSProperties | undefined =>
	onMainScreen ? undefined : { position: "absolute", width: "100%" };

export const MainScreen = (mainProps: MainScreenProps) => {
	const { currentScreen } = mainProps;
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
				<DecisionPanel {...mainProps} />
			</m.form>
		</Activity>
	);
};
