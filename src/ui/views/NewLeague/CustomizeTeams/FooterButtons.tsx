import { Button, Menu, SaveBar, type MenuItem } from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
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

const resetItems = (
	resetClear: () => void,
	resetDefault: () => void,
): MenuItem[] => [
	{
		id: "clear",
		label: copy.customizeTeams.clear,
		icon: "eraser",
		onSelect: resetClear,
	},
	{
		id: "default",
		label: copy.customizeTeams.default,
		icon: "undo",
		onSelect: resetDefault,
	},
];

export const FooterButtons = ({
	modalOpen,
	resetClear,
	resetDefault,
	onRandomize,
	onCancel,
	onSave,
	confCount,
	...checks
}: {
	modalOpen: boolean;
	resetClear: () => void;
	resetDefault: () => void;
	onRandomize: () => void;
	onCancel: () => void;
	onSave: () => void;
	confCount: number;
} & ValidateArgs) => (
	<form
		onSubmit={(event) => {
			event.preventDefault();
			if (validate(checks)) {
				onSave();
			}
		}}
	>
		<SaveBar
			status={fill(copy.customizeTeams.status, {
				n: checks.teamCount,
				confs: confCount,
			})}
		>
			<Menu
				label={copy.customizeTeams.resetLabel}
				trigger={copy.customizeTeams.reset}
				disabled={modalOpen}
				items={resetItems(resetClear, resetDefault)}
			/>
			<Button
				disabled={modalOpen}
				reason={copy.customizeTeams.unavailable.modalOpen}
				onClick={onRandomize}
			>
				{copy.customizeTeams.randomize}
			</Button>
			<Button
				disabled={modalOpen}
				reason={copy.customizeTeams.unavailable.modalOpen}
				onClick={onCancel}
			>
				{copy.buttons.cancel}
			</Button>
			<Button
				variant="primary"
				type="submit"
				disabled={modalOpen}
				reason={copy.customizeTeams.unavailable.modalOpen}
			>
				{copy.customizeTeams.saveTeams}
			</Button>
		</SaveBar>
	</form>
);
