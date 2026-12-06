import { Button } from "@fne/ui";
import { copy } from "../../copy.ts";
import type { SettingsPageModel } from "./useSettingsPage.ts";

const GOD_MODE = copy.settings.godMode;

export const GodModeButton = ({ page }: { page: SettingsPageModel }) => (
	<Button busy={page.submitting} onClick={page.toggleGodMode}>
		{page.draft.godMode ? GOD_MODE.turnOff : GOD_MODE.turnOn}
	</Button>
);
