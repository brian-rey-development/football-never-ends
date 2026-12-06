import { AnimatePresence, m } from "framer-motion";
import { Page, PageHeader, teamAccentVars } from "@fne/ui";
import type { View } from "@fne/contract";
import { SUB_PAGE_MOTION } from "./animation.ts";
import { MainScreen } from "./MainScreen.tsx";
import { SettingsSubPage, TeamsSubPage } from "./SubPages.tsx";
import { useNewLeagueState } from "./useNewLeagueState.ts";

const SLIDING_AREA = { position: "relative", overflowX: "clip" } as const;

const NewLeague = (props: View<"newLeague">) => {
	const newLeague = useNewLeagueState(props);
	const { pageTitle, currentScreen, displayedTeams, state } = newLeague;
	const colors = displayedTeams.find((t) => t.tid === state.tid)?.colors;

	return (
		<Page
			narrow={currentScreen === "default"}
			accent={teamAccentVars(colors ?? [])}
		>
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
