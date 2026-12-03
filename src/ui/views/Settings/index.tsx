import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { View } from "@fne/contract";
import type { Settings as SettingsData } from "../../../common/settingsTypes.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { EmptyState, Page, PageHeader, Sheet } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { GodModeButton } from "./GodModeButton.tsx";
import { SaveBar } from "./SaveBar.tsx";
import { SettingsNav } from "./SettingsNav.tsx";
import { SettingsSection } from "./SettingsSection.tsx";
import {
	useSettingsPage,
	type PageProps,
	type SettingsPageModel,
} from "./useSettingsPage.ts";

const GOD_MODE = copy.settings.godMode;

type ModelProps = { page: SettingsPageModel };

const SettingsHeader = ({ page }: ModelProps) => (
	<PageHeader
		title={copy.settings.title}
		meta={page.draft.godMode ? GOD_MODE.on : GOD_MODE.off}
		actions={<GodModeButton page={page} />}
	/>
);

const NoMatches = ({ query }: { query: string }) => (
	<EmptyState>{fill(copy.settings.empty, { query: query.trim() })}</EmptyState>
);

const SettingsSheet = ({ page }: ModelProps) => (
	<Sheet>
		{page.view.sections.length === 0 ? (
			<NoMatches query={page.filters.query} />
		) : (
			page.view.sections.map((section) => (
				<SettingsSection key={section.category} section={section} page={page} />
			))
		)}
	</Sheet>
);

const SettingsMain = ({ page }: ModelProps) => (
	<form onSubmit={page.submit}>
		<SettingsSheet page={page} />
		<SaveBar page={page} />
	</form>
);

const SettingsWorkspace = ({ page }: ModelProps) => (
	<div className="ds-settings-layout">
		<SettingsNav page={page} />
		<SettingsMain page={page} />
	</div>
);

// The settings of a league about to be created, inside the new league screen that already draws the page and its header
export const NewLeagueSettings = (props: PageProps) => (
	<SettingsWorkspace page={useSettingsPage(props)} />
);

const useSaveSettings =
	(setDirty: (dirty: boolean) => void) => async (settings: SettingsData) => {
		await toWorker("main", "updateGameAttributesGodMode", settings);

		setDirty(false);

		showNotification({
			type: "success",
			text: copy.settings.saved,
		});
	};

const useSettingsTitle = () => {
	useTitleBar({
		title: copy.settings.title,
		hideBar: true,
	});
};

const Settings = ({ initialSettings }: View<"settings">) => {
	useSettingsTitle();
	const { setDirty } = useBlocker();
	const onSave = useSaveSettings(setDirty);
	const page = useSettingsPage({
		initialSettings,
		onSave,
		onDirtyChange: setDirty,
	});
	return (
		<Page>
			<SettingsHeader page={page} />
			<SettingsWorkspace page={page} />
		</Page>
	);
};

export default Settings;
