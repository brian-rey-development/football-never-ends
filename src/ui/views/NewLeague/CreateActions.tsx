import type { Dispatch } from "react";
import { Button, Cluster, Popover, ProgressBar, Stack, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import type { Screen } from "./animation.ts";
import type { Action } from "./newLeagueReducer.ts";

export const CreateButtons = ({
	creating,
	disabled,
	createLeagueText,
	setCurrentScreen,
}: {
	creating: boolean;
	disabled: boolean;
	createLeagueText: string;
	setCurrentScreen: (screen: Screen) => void;
}) => (
	<Cluster gap="sm">
		<Button
			disabled={creating || disabled}
			onClick={() => setCurrentScreen("settings")}
		>
			{copy.newLeague.editSettings}
		</Button>
		<Button variant="primary" type="submit" disabled={creating || disabled}>
			{creating ? copy.newLeague.creating : createLeagueText}
		</Button>
	</Cluster>
);

export const CustomizedSettingsLink = ({
	names,
	creating,
	dispatch,
}: {
	names: string[];
	creating: boolean;
	dispatch: Dispatch<Action>;
}) => {
	if (names.length === 0) {
		return null;
	}

	return (
		<Popover
			label={copy.newLeague.customizedLabel}
			trigger={fill(
				names.length === 1
					? copy.newLeague.customizedOne
					: copy.newLeague.customizedMany,
				{ count: names.length },
			)}
		>
			<Stack gap="sm">
				{names.map((name) => (
					<span key={name}>{name}</span>
				))}
				<Cluster>
					<Button
						disabled={creating}
						onClick={() => dispatch({ type: "resetCustomizedSettings" })}
					>
						{copy.newLeague.resetAll}
					</Button>
				</Cluster>
			</Stack>
		</Popover>
	);
};

export const CreationProgress = ({
	hasSource,
	leagueCreationID,
}: {
	hasSource: boolean;
	leagueCreationID: string;
}) => {
	const { leagueCreation, leagueCreationPercent } = useLocal([
		"leagueCreation",
		"leagueCreationPercent",
	]);

	if (
		!hasSource ||
		!(
			leagueCreationPercent?.id === leagueCreationID ||
			leagueCreation?.id === leagueCreationID
		)
	) {
		return null;
	}

	const status = leagueCreation?.status ?? copy.newLeague.creating;
	return (
		<Stack gap="xs">
			<ProgressBar
				label={status}
				percent={leagueCreationPercent?.percent ?? 0}
				active
			/>
			<Text tone="sub">{status}</Text>
		</Stack>
	);
};
