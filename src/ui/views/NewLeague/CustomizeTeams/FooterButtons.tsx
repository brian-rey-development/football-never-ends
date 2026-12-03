import { copy, fill } from "../../../copy.ts";
import type { ComponentProps } from "react";
import { Dropdown } from "react-bootstrap";
import { StickyBottomButtons } from "../../../components/StickyBottomButtons.tsx";
import { showNotification } from "../../../util/showNotification.ts";

const MIN_TEAMS = 2;

type ValidateArgs = {
	abbrevsUsedMultipleTimes: string[];
	teamCount: number;
};

const validate = ({ abbrevsUsedMultipleTimes, teamCount }: ValidateArgs) => {
	if (abbrevsUsedMultipleTimes.length > 0) {
		showNotification({
			type: "error",
			text: fill(copy.manageConfs.duplicateAbbrevs, {
				abbrevs: abbrevsUsedMultipleTimes.join(", "),
			}),
		});
		return false;
	}

	if (teamCount < MIN_TEAMS) {
		showNotification({
			type: "error",
			text: copy.customizeTeams.minTeams,
		});
		return false;
	}

	return true;
};

const ResetDropdown = ({
	disabled,
	resetClear,
	resetDefault,
}: {
	disabled: boolean;
	resetClear: () => void;
	resetDefault: () => void;
}) => (
	<Dropdown>
		<Dropdown.Toggle
			variant="danger"
			id="customize-teams-reset"
			disabled={disabled}
		>
			{copy.customizeTeams.reset}
		</Dropdown.Toggle>
		<Dropdown.Menu>
			<Dropdown.Item onClick={resetClear}>
				{copy.customizeTeams.clear}
			</Dropdown.Item>
			<Dropdown.Item onClick={resetDefault}>
				{copy.customizeTeams.default}
			</Dropdown.Item>
		</Dropdown.Menu>
	</Dropdown>
);

const SaveForm = ({
	modalOpen,
	onCancel,
	onSave,
	abbrevsUsedMultipleTimes,
	teamCount,
}: {
	modalOpen: boolean;
	onCancel: () => void;
	onSave: () => void;
} & ValidateArgs) => (
	<form
		className="ms-auto"
		onSubmit={(event) => {
			event.preventDefault();

			if (validate({ abbrevsUsedMultipleTimes, teamCount })) {
				onSave();
			}
		}}
	>
		<button
			className="btn btn-secondary"
			type="button"
			onClick={onCancel}
			disabled={modalOpen}
		>
			{copy.buttons.cancel}
		</button>
		<button className="btn btn-primary mx-2" type="submit" disabled={modalOpen}>
			{copy.buttons.save}
			<span className="d-none d-sm-inline">
				{" "}
				{copy.customizeTeams.teamsSuffix}
			</span>
		</button>
	</form>
);

export const FooterButtons = ({
	resetClear,
	resetDefault,
	onRandomize,
	...saveProps
}: {
	resetClear: () => void;
	resetDefault: () => void;
	onRandomize: () => void;
} & ComponentProps<typeof SaveForm>) => (
	<StickyBottomButtons>
		<ResetDropdown
			disabled={saveProps.modalOpen}
			resetClear={resetClear}
			resetDefault={resetDefault}
		/>
		<button className="btn btn-secondary ms-2" onClick={onRandomize}>
			{copy.customizeTeams.randomize}
		</button>
		<SaveForm {...saveProps} />
	</StickyBottomButtons>
);
