import type { ReactNode } from "react";
import {
	ANALYTICS_TABS,
	BOX_SCORE_TABS,
	type AnalyticsTab,
	type FootballAnalytics as Data,
} from "@fne/football";
import type { View } from "@fne/contract";
import { EmptyState, Grid, Page, Panel, Tabs } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { teamUrl } from "./format.ts";
import { AnalyticsHeader } from "./Header.tsx";
import { CompareTab } from "./CompareTab.tsx";
import { GamesTab } from "./GamesTab.tsx";
import { LeagueTab } from "./LeagueTab.tsx";
import { PlayersTab } from "./PlayersTab.tsx";
import { TeamTab } from "./TeamTab.tsx";
import { copy } from "../../copy.ts";

const TAB_LABEL: Record<AnalyticsTab, string> = {
	team: copy.terms.team.label,
	league: copy.footballAnalytics.tabs.league,
	players: copy.terms.players.label,
	compare: copy.footballAnalytics.tabs.compare,
	games: copy.terms.games.label,
};

const TAB_BODY: Partial<Record<AnalyticsTab, (data: Data) => ReactNode>> = {
	team: (data) =>
		data.teamTab ? <TeamTab data={data} tab={data.teamTab} /> : null,
	compare: (data) =>
		data.compare ? <CompareTab data={data} compare={data.compare} /> : null,
	games: (data) =>
		data.games ? <GamesTab data={data} games={data.games} /> : null,
	players: (data) =>
		data.players ? <PlayersTab data={data} players={data.players} /> : null,
	league: (data) =>
		data.league ? <LeagueTab data={data} league={data.league} /> : null,
};

const NotPlayed = () => (
	<Panel span={12}>
		<EmptyState>{copy.footballAnalytics.notPlayed}</EmptyState>
	</Panel>
);

const bodyOf = (data: Data) => {
	const body = TAB_BODY[data.tab];
	return data.played && body ? body(data) : <NotPlayed />;
};

const tabsOf = (data: Data) =>
	(data.tracked ? ANALYTICS_TABS : BOX_SCORE_TABS).map((id) => ({
		id,
		label: TAB_LABEL[id],
	}));

const FootballAnalytics = (props: View<"footballAnalytics">) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	useTitleBar({ title: copy.footballAnalytics.title, hideBar: true });
	const info = teamInfoCache[props.team.tid];
	return (
		<Page accent={teamAccentVars(props.team.colors ?? info?.colors ?? [])}>
			<AnalyticsHeader
				data={props}
				mark={{
					abbrev: props.team.abbrev,
					imgURL: info?.imgURL,
					imgURLSmall: info?.imgURLSmall,
					color: props.team.colors?.[0],
				}}
				actions={
					<>
						<TeamSelect
							value={props.team.tid}
							onChange={(tid, slug) =>
								void realtimeUpdate(
									[],
									helpers.leagueUrl([
										"analytics",
										props.tab,
										slug,
										props.season,
									]),
								)
							}
						/>
						<SeasonSelect
							value={props.season}
							onChange={(season) =>
								void realtimeUpdate([], teamUrl(props.tab, props.team, season))
							}
						/>
					</>
				}
				tabs={
					props.played ? (
						<Tabs
							label={copy.footballAnalytics.viewsLabel}
							items={tabsOf(props)}
							value={props.tab}
							onChange={(tab) =>
								realtimeUpdate([], teamUrl(tab, props.team, props.season))
							}
						/>
					) : null
				}
			/>
			<Grid>{bodyOf(props)}</Grid>
		</Page>
	);
};

export default FootballAnalytics;
