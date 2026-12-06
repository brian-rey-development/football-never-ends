import { Button } from "@fne/ui";
import {
	GAME_ACRONYM,
	LEAGUE_DATABASE_VERSION,
} from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { downloadFile } from "../../util/downloadFile.ts";
import { toWorker } from "../../util/toWorker.ts";

const exportDefaults = async () => {
	const settings = await toWorker(
		"main",
		"getDefaultNewLeagueSettings",
		undefined,
	);
	downloadFile(
		`${GAME_ACRONYM}_default_settings.json`,
		JSON.stringify(
			{ version: LEAGUE_DATABASE_VERSION, gameAttributes: settings },
			null,
			2,
		),
		"application/json",
	);
};

const confirmUnsaved = () =>
	confirm(copy.defaultNewLeagueSettings.exportConfirm, {
		okText: copy.defaultNewLeagueSettings.exportConfirmOk,
		cancelText: copy.buttons.cancel,
	});

export const ExportButton = ({ dirty }: { dirty?: boolean }) => (
	<Button
		onClick={async () => {
			if (!dirty || (await confirmUnsaved())) {
				await exportDefaults();
			}
		}}
	>
		{copy.defaultNewLeagueSettings.export}
	</Button>
);
