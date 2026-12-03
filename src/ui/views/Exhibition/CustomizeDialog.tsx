import { DEFAULT_CONFS } from "../../../common/nflDefaults.ts";
import { EXHIBITION_GAME_SETTINGS } from "../../../common/constants.ts";
import type { ExhibitionGameAttributes } from "../../../common/exhibitionTypes.ts";
import type { View } from "@fne/contract";
import { Dialog } from "@fne/ui";
import { copy } from "../../copy.ts";
import SettingsForm from "../Settings/SettingsForm.tsx";
import { getGameAttributes } from "./getGameAttributes.ts";
import type { ExhibitionState } from "./useExhibitionState.ts";

export const CustomizeDialog = ({
	state,
	defaultSettings,
}: {
	state: ExhibitionState;
	defaultSettings: View<"exhibition">["defaultSettings"];
}) => {
	const onHide = () => {
		state.setShowCustomizeModal(false);
	};

	return (
		<Dialog
			size="xl"
			open={state.showCustomizeModal}
			onClose={onHide}
			label={copy.dialogLabels.customizeGame}
		>
			<SettingsForm
				onSave={(settings) => {
					state.setGameAttributesInfo({
						type: "custom",
						// getGameAttributes call should not be necessary, but let's just be save
						custom: getGameAttributes(settings as ExhibitionGameAttributes),
					});
					onHide();
				}}
				onCancel={onHide}
				initialSettings={{
					...defaultSettings,
					...state.currentGameAttributes(),
					confs: DEFAULT_CONFS,
					godMode: true,
				}}
				settingsShown={EXHIBITION_GAME_SETTINGS}
				hideShortcuts
				isInsideModal
				hideGodModeToggle
			/>
		</Dialog>
	);
};
