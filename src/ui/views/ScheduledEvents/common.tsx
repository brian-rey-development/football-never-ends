import { copy } from "../../copy.ts";
import type { ReactNode } from "react";
import { getField } from "../../../common/utils.ts";
import { PHASE_TEXT } from "../../../common/constants.ts";
import type { ScheduledEventsTeam } from "../../../common/scheduledEvents.ts";
import type {
	GameAttributesLeague,
	ScheduledEvent,
} from "../../../common/types/gameAttributes.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";
import { settings } from "../Settings/settings.tsx";

export type AugmentedScheduledEvent =
	View<"scheduledEvents">["scheduledEvents"][number];

// Props for the component for each type of scheduled event. onSave is only called with valid info, otherwise setError is called.
export type EditProps<Type extends ScheduledEvent["type"]> = {
	confs: GameAttributesLeague["confs"];
	divs: GameAttributesLeague["divs"];

	// Undefined when creating a new event
	event: Extract<AugmentedScheduledEvent, { type: Type }> | undefined;

	onCancel: () => void;
	onSave: (
		info: Extract<ScheduledEvent, { type: Type }>["info"],
	) => Promise<void>;
	saving: boolean;

	// When the season/phase of the event is not valid, it can't be saved
	seasonPhaseInvalid: boolean;

	setError: (error: string | undefined) => void;

	// State of the teams right before this event will be processed
	teams: ScheduledEventsTeam[];
};

const godModeOptions: Partial<
	Record<(typeof settings)[number]["key"], (typeof settings)[number]>
> = {};
for (const option of settings) {
	godModeOptions[option.key] = option;
}

export const gameAttributeName = (key: string) => {
	const option = getField(godModeOptions, key) as
		| (typeof settings)[number]
		| undefined;

	return option ? option.name : key;
};

export const formatPhase = (phase: number) => {
	const text = (PHASE_TEXT as Record<number, string | undefined>)[phase];
	return text === undefined ? "???" : helpers.upperCaseFirstLetter(text);
};

export const formatType = (type: ScheduledEvent["type"]) => {
	if (type === "awards") {
		return copy.scheduledEvents.types.awards;
	}

	if (type === "confsDivs") {
		return copy.scheduledEvents.types.confsDivs;
	}

	if (type === "contraction") {
		return copy.scheduledEvents.types.contraction;
	}

	if (type === "expansionDraft") {
		return copy.scheduledEvents.types.expansionDraft;
	}

	if (type === "gameAttributes") {
		return copy.scheduledEvents.types.gameAttributes;
	}

	if (type === "teamInfo") {
		return copy.scheduledEvents.types.teamInfo;
	}

	if (type === "retirePlayer") {
		return copy.scheduledEvents.types.retirePlayer;
	}

	if (type === "unretirePlayer") {
		return copy.scheduledEvents.types.unretirePlayer;
	}

	throw new Error("Invalid type");
};

export const formatTeamOption = (t: ScheduledEventsTeam) => {
	let text = `${t.region} ${t.name}`;
	if (t.future) {
		text += ` ${copy.scheduledEvents.futureExpansionTeam}`;
	}
	if (!t.active) {
		text += ` ${copy.scheduledEvents.inactive}`;
	}
	return text;
};

// For awards and confsDivs events, the form starts with the settings from right before the event. Those change when the season/phase of the event changes, so then the form should start over. That happens automatically for a new event with no edits yet, otherwise it is up to the user, because it deletes whatever was entered.
export const ReloadSettingsBefore = ({
	onReload,
	saving,
	text,
}: {
	onReload: () => void;
	saving: boolean;
	text: string;
}) => {
	return (
		<div className="d-flex align-items-center gap-2 mb-3">
			<div className="text-warning">{text}</div>
			<button
				className="btn btn-secondary flex-shrink-0"
				type="button"
				disabled={saving}
				onClick={onReload}
			>
				{copy.scheduledEvents.startOver}
			</button>
		</div>
	);
};

export const FormButtons = ({
	children,
	disabled,
	onCancel,
	saving,
}: {
	children?: ReactNode;
	disabled?: boolean;
	onCancel: () => void;
	saving: boolean;
}) => {
	return (
		<div className="d-flex align-items-center gap-2 mt-3">
			{children}
			<button
				className="btn btn-secondary ms-auto"
				type="button"
				disabled={saving}
				onClick={onCancel}
			>
				{copy.buttons.cancel}
			</button>
			<button
				className="btn btn-primary"
				type="submit"
				disabled={disabled || saving}
			>
				{copy.buttons.save}
			</button>
		</div>
	);
};
