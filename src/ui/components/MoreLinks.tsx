import { Fragment } from "react";
import { NO_LOTTERY_DRAFT_TYPES } from "../../common/constants.ts";
import type { DraftType } from "../../common/types/gameAttributes.ts";
import type { PlayerStatType } from "../../common/types/playerFormat.ts";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import type { LeagueUrlParts } from "@fne/contract";
import { copy } from "../copy.ts";

export const MoreLinks = (
	props: (
		| {
				type: "team";
				tid: number;
				season?: number;
		  }
		| {
				type: "draft";
				draftType: DraftType | "dummy" | undefined;
				tid?: number;
				season?: number;
		  }
		| {
				type: "playerRatings";
				season: number;
		  }
		| {
				type: "playerStats";
				season?: number;
				statType?: string;
		  }
		| {
				type: "teamStats";
				season: number;
		  }
		| {
				type: "freeAgents";
		  }
		| {
				type: "league";
		  }
		| {
				type: "importExport";
		  }
		| {
				type: "awards";
				season?: number;
		  }
		| {
				type: "schedule";
		  }
		| {
				type: "globalSettings";
		  }
		| {
				type: "leaders";
				playoffs: "playoffs" | "regularSeason" | "combined";
				season: number | "career" | "all";
				statType: PlayerStatType;
		  }
		| {
				type: "playerNotes";
		  }
	) & {
		page: string;
		keepSelfLink?: boolean;
	},
) => {
	const { keepSelfLink, page } = props;

	const { godMode, season: currentSeason } = useLocal(["godMode", "season"]);

	let links: {
		url: string | Readonly<LeagueUrlParts>;
		name: string;
		className?: string;
	}[];
	if (props.type === "team") {
		const { season, tid } = props;
		const team = helpers.getTeamUrlPart(tid);

		links = [
			{
				url: ["roster", team, season],
				name: "Roster",
			},
			{
				url: ["team_finances", team],
				name: "Finances",
			},
			{
				url: ["game_log", team, season],
				name: "Game log",
			},
			{ url: ["draft_picks", team], name: "Draft picks" },
			{
				url: ["team_history", team],
				name: "History",
			},
			{
				url:
					season !== undefined && season !== currentSeason
						? ["head2head", team, season]
						: ["head2head", team],
				name: "Head-to-Head",
			},
			{
				url: ["schedule", team],
				name: "Schedule",
			},
			{
				url: ["transactions", team, season],
				name: "Transactions",
			},
			{
				url: ["news", team, season],
				name: "News feed",
			},
		];

		links.unshift({
			url: ["depth", "QB", team],
			name: "Depth Chart",
		});

		if (page === "team_history") {
			links.push({
				url: ["player_stats", team, "career", "passing"],
				name: "Franchise leaders",
			});
		}
	} else if (props.type === "draft") {
		const { draftType, season, tid } = props;
		const team = tid === undefined ? undefined : helpers.getTeamUrlPart(tid);

		links = [
			// { url: ["draft"], name: "Draft", },
			{
				url: ["draft_scouting"],
				name:
					draftType === "freeAgents" ? "Upcoming Prospects" : "Draft Scouting",
			},
			{
				url: team === undefined ? ["draft_picks"] : ["draft_picks", team],
				name: "Draft picks",
			},
			{
				url: ["draft_lottery", season],
				name:
					draftType !== undefined &&
					draftType !== "dummy" &&
					NO_LOTTERY_DRAFT_TYPES.has(draftType)
						? "Draft Order"
						: "Draft Lottery",
			},
			{
				url: ["draft_history", season],
				name:
					draftType === "freeAgents" ? "Prospects History" : "Draft History",
			},
			{
				url:
					team === undefined
						? ["draft_team_history"]
						: ["draft_team_history", team],
				name: "Team history",
			},
			{
				url: ["notes", "draftPick"],
				name: "Draft pick notes",
			},
		];
	} else if (props.type === "awards") {
		const { season } = props;

		links = [
			{
				url: ["award_races", season],
				name: "Award races",
			},
			{
				url: ["award_settings"],
				name: "Award settings",
			},
		];

		if (godMode) {
			links.push({
				url: ["edit_award_winners", season],
				name: "Edit award winners",
				className: "god-mode",
			});
		}
	} else if (props.type === "playerRatings") {
		const { season } = props;

		links = [
			{
				url: ["player_ratings", season],
				name: "Main ratings",
			},
			{
				url: ["player_rating_dists", season],
				name: "Rating distributions",
			},
		];
	} else if (props.type === "playerStats") {
		const { season, statType } = props;
		links = [
			{
				url: ["player_stat_dists", season],
				name: "Stat distributions",
			},
		];

		if (season === undefined || page !== "player_stats") {
			links.unshift({
				url: ["player_stats", season],
				name: page === "player_stats" ? "Per Game" : "Main Stats",
			});
		} else {
			links.unshift({
				url: [
					"player_stats",
					"all",
					"career",
					statType === undefined ? "totals" : statType,
				],
				name: "Career totals",
			});
		}
	} else if (props.type === "teamStats") {
		const { season } = props;

		links = [
			{
				url: ["team_stats", season],
				name: "Main stats",
			},
			{
				url: ["team_stat_dists", season],
				name: "Stat distributions",
			},
			{ url: ["league_stats"], name: "League stats" },
		];
	} else if (props.type === "freeAgents") {
		links = [
			{
				url: ["free_agents"],
				name: "Current free agents",
			},
			{
				url: ["upcoming_free_agents"],
				name: "Upcoming free agents",
			},
		];
	} else if (props.type === "league") {
		links = [
			{ url: ["league_stats"], name: "League stats" },
			{ url: ["head2head_all"], name: "Head-to-Head" },
			{ url: ["history_all"], name: "League history" },
			{ url: ["team_records"], name: "Team records" },
			{ url: ["awards_records"], name: "Awards records" },
			{
				url: ["all_star", "history"],
				name: "All-Star history",
			},
			{ url: ["season_preview"], name: "Season previews" },
			{ url: ["notes", "teamSeason"], name: "Team notes" },
		];
	} else if (props.type === "importExport") {
		links = [
			{ url: ["import_players"], name: "Import players" },
			{ url: ["export_players"], name: "Export players" },
			{ url: ["export_league"], name: "Export league" },
		];
	} else if (props.type === "schedule") {
		links = [{ url: ["schedule"], name: "Team schedule" }];
	} else if (props.type === "globalSettings") {
		links = [
			{ url: "/settings", name: "Global settings" },
			{ url: "/settings/default", name: "Default new league settings" },
			...(window.mobile
				? []
				: [{ url: "/settings/keyboard", name: "Keyboard shortcuts" }]),
		];
	} else if (props.type === "leaders") {
		const { playoffs, season, statType } = props;

		const defaultStat = "pssYds";

		links = [
			{
				url: ["leaders", season, statType, playoffs],
				name: "League leaders",
			},
			{
				url: ["leaders_years", defaultStat, statType, playoffs],
				name: "Yearly leaders",
			},
			{
				url: ["leaders_progressive", defaultStat, statType, playoffs],
				name: "Progressive leaders",
			},
			{
				url: ["player_stats", "all", season, "passing", playoffs],
				name: "Player stats",
			},
		];
	} else if (props.type === "playerNotes") {
		links = [
			{ url: ["notes", "player"], name: "Player notes" },
			{ url: ["watch_list"], name: "Watchlist" },
		];
	} else {
		throw new Error("Invalid MoreLinks type");
	}

	if (links.length === 0) {
		return null;
	}

	return (
		<p>
			{copy.moreLinks.label}{" "}
			{links
				.filter(({ url }) => {
					if (keepSelfLink) {
						return true;
					}
					const key = typeof url === "string" ? url : url[0];
					return key !== page;
				})
				.map(({ className, url, name }, i) => {
					return (
						<Fragment key={url[0] + String(i)}>
							{i > 0 ? " | " : null}
							<a
								className={className}
								href={typeof url === "string" ? url : helpers.leagueUrl(url)}
							>
								{name}
							</a>
						</Fragment>
					);
				})}
		</p>
	);
};
