import type { Dispatch } from "react";
import { OverlayTrigger, Popover } from "react-bootstrap";
import { copy, fill } from "../../copy.ts";
import { ActionButton } from "../../components/ActionButton.tsx";
import { ProgressBarText } from "../../components/ProgressBarText.tsx";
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
	<div className="mt-3 d-flex flex-wrap gap-2">
		<ActionButton
			size="lg"
			type="submit"
			disabled={creating || disabled}
			processing={creating}
		>
			{createLeagueText}
		</ActionButton>

		<button
			className="btn btn-lg btn-secondary"
			type="button"
			disabled={creating || disabled}
			onClick={() => {
				setCurrentScreen("settings");
			}}
		>
			{copy.newLeague.editSettings}
		</button>
	</div>
);

const CustomizedSettingsPopover = ({
	names,
	creating,
	dispatch,
}: {
	names: string[];
	creating: boolean;
	dispatch: Dispatch<Action>;
}) => (
	<Popover>
		<Popover.Body>
			<ul className="ps-3">
				{names.map((name) => (
					<li key={name}>{name}</li>
				))}
			</ul>
			<button
				type="button"
				className="btn btn-danger"
				disabled={creating}
				onClick={() => {
					dispatch({ type: "resetCustomizedSettings" });
				}}
			>
				{copy.newLeague.resetAll}
			</button>
		</Popover.Body>
	</Popover>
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
		<div className="mt-3">
			<OverlayTrigger
				trigger="click"
				placement="auto"
				rootClose
				overlay={
					<CustomizedSettingsPopover
						names={names}
						creating={creating}
						dispatch={dispatch}
					/>
				}
			>
				<button type="button" className="btn btn-link p-0 border-0">
					{fill(
						names.length === 1
							? copy.newLeague.customizedOne
							: copy.newLeague.customizedMany,
						{ count: names.length },
					)}
				</button>
			</OverlayTrigger>
		</div>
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

	return (
		<div className="mt-3">
			<ProgressBarText
				text={leagueCreation?.status ?? ""}
				percent={leagueCreationPercent?.percent ?? 0}
			/>
		</div>
	);
};
