import { AnimatePresence, m } from "framer-motion";
import { GAME_NAME } from "../../../common/constants.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { EntityHeader, Page } from "@fne/ui";
import type { View } from "@fne/contract";
import { SUB_PAGE_MOTION } from "./animation.ts";
import { MainScreen } from "./MainScreen.tsx";
import { SettingsSubPage, TeamsSubPage } from "./SubPages.tsx";
import { useNewLeagueState } from "./useNewLeagueState.ts";

const NewLeague = (props: View<"newLeague">) => {
	const newLeague = useNewLeagueState(props);
	const { pageTitle, currentScreen } = newLeague;

	useTitleBar({
		title: pageTitle,
		hideNewWindow: true,
		hideBar: true,
	});

	return (
		<Page>
			<EntityHeader context={GAME_NAME} title={pageTitle} />
			<div className="ds-form-panel ds-settings">
				<MainScreen {...newLeague} />
				<AnimatePresence mode="popLayout" initial={false}>
					{currentScreen === "teams" ? (
						<m.div key="screen-teams" {...SUB_PAGE_MOTION}>
							<TeamsSubPage {...newLeague} />
						</m.div>
					) : null}
					{currentScreen === "settings" ? (
						<m.div key="screen-settings" {...SUB_PAGE_MOTION}>
							<SettingsSubPage {...newLeague} />
						</m.div>
					) : null}
				</AnimatePresence>
			</div>
		</Page>
	);
};

export default NewLeague;
