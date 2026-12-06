import { AnimatePresence, m } from "framer-motion";
import { Page, PageHeader } from "@fne/ui";
import type { View } from "@fne/contract";
import { SUB_PAGE_MOTION } from "./animation.ts";
import { MainScreen } from "./MainScreen.tsx";
import { SettingsSubPage, TeamsSubPage } from "./SubPages.tsx";
import { useNewLeagueState } from "./useNewLeagueState.ts";

const SLIDING_AREA = { position: "relative", overflowX: "clip" } as const;

const NewLeague = (props: View<"newLeague">) => {
	const newLeague = useNewLeagueState(props);
	const { pageTitle, currentScreen } = newLeague;

	return (
		<Page>
			<PageHeader title={pageTitle} />
			<div style={SLIDING_AREA}>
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
