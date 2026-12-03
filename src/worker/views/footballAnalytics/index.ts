import {
	ANALYTICS_TABS,
	BOX_SCORE_TABS,
	type AnalyticsTab,
	type AnalyticsTabs,
} from "@fne/football";
import type { RouteParams } from "@fne/contract";
import { defineView } from "../../util/defineView.ts";
import g from "../../util/g.ts";
import {
	validateOption,
	validateSeason,
	validateTeam,
} from "../../util/processInputs.ts";
import { compareTab } from "./compareTab.ts";
import { gamesTab } from "./gamesTab.ts";
import { leagueTab } from "./leagueTab.ts";
import { loadSeason, type SeasonData } from "./load.ts";
import { playersTab, validateGroup } from "./playersTab.ts";
import { teamHeader, teamTab } from "./teamTab.ts";

type TabContext = {
	tracked: boolean;
	tid: number;
	season: number;
	data: SeasonData;
	detail: string | undefined;
	extra: string | undefined;
};

const TAB_DATA: Record<AnalyticsTab, (ctx: TabContext) => AnalyticsTabs> = {
	team: ({ tid, season, data, tracked }) => ({
		teamTab: teamTab(tid, season, data, tracked),
	}),
	league: ({ data, tracked }) => ({ league: leagueTab(data, tracked) }),
	players: ({ season, data, detail }) => ({
		players: playersTab(validateGroup(detail), data, season),
	}),
	compare: ({ tid, season, data, detail, extra }) => ({
		compare: compareTab({
			id: validateGroup(detail),
			pids: extra,
			tid,
			season,
			data,
		}),
	}),
	games: ({ tid, data, detail }) => ({
		games: gamesTab(
			tid,
			data,
			detail === undefined ? undefined : Number(detail),
		),
	}),
};

const PLAYER_TABS: ReadonlySet<AnalyticsTab> = new Set([
	"team",
	"players",
	"compare",
]);

const trackingOf = (data: SeasonData) => ({
	tracked: data.totals.some((t) => (t.totals.advGp ?? 0) > 0),
	played: data.totals.some((t) => (t.totals.gp ?? 0) > 0),
});

// A box score season sent to a tab it can't fill, as from a link made in a tracked season, lands on the team view
const tabFor = (tab: AnalyticsTab, tracked: boolean) =>
	tracked || BOX_SCORE_TABS.includes(tab) ? tab : "team";

const clampSeason = (season: number) =>
	Math.min(Math.max(season, g.get("startingSeason")), g.get("season"));

const processInputs = (params: RouteParams<"footballAnalytics">) => ({
	tab: validateOption(params.tab, ANALYTICS_TABS, "team"),
	tid: validateTeam(params.team),
	season: clampSeason(validateSeason(params.season)),
	detail: params.detail,
	extra: params.extra,
});

const seasonsList = () => {
	const first = g.get("startingSeason");
	return Array.from(
		{ length: g.get("season") - first + 1 },
		(_, i) => g.get("season") - i,
	);
};

export default defineView({
	id: "footballAnalytics",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		const current = inputs.season === g.get("season");
		if (
			!updateEvents.has("firstRun") &&
			!(current && updateEvents.has("gameSim")) &&
			JSON.stringify(inputs) === JSON.stringify(prevInputs)
		) {
			return;
		}
		const data = await loadSeason(inputs.season, PLAYER_TABS.has(inputs.tab));
		const team = data.teams.find((t) => t.tid === inputs.tid) ?? data.teams[0]!;
		const tracking = trackingOf(data);
		const tab = tabFor(inputs.tab, tracking.tracked);
		return {
			tab,
			season: inputs.season,
			seasons: seasonsList(),
			team,
			teams: data.teams,
			userTid: g.get("userTid"),
			...tracking,
			header: teamHeader(team.tid, data),
			detail: inputs.detail,
			...TAB_DATA[tab]({
				tracked: tracking.tracked,
				tid: team.tid,
				season: inputs.season,
				data,
				detail: inputs.detail,
				extra: inputs.extra,
			}),
		};
	},
});
