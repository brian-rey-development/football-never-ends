import { toWorker } from "../toWorker.ts";
import { autoPlayDialog } from "../autoPlayDialog.tsx";
import { confirmDeleteAllLeagues } from "../confirmDeleteAllLeagues.tsx";
import { takeScreenshot } from "../takeScreenshot.ts";
import type { MenuItemHeader } from "../../../common/types/ui.ts";

export const toolsMenu: MenuItemHeader = {
	type: "header",
	long: "Tools",
	short: "X",
	league: true,
	nonLeague: true,
	commandPalette: true,
	children: [
		{
			type: "link",
			active: (pageID) => pageID === "achievements",
			league: true,
			nonLeague: true,
			commandPalette: true,
			path: "/achievements",
			text: "Achievements",
		},
		{
			type: "link",
			league: true,
			commandPalette: true,

			async onClick() {
				const info = await toWorker(
					"toolsMenu",
					"getAutoPlayDialogInfo",
					undefined,
				);
				if (!info) {
					return false;
				}

				const choice = await autoPlayDialog(
					info.season,
					info.forceHistoricalRosters,
					info.repeatSeason,
				);
				if (!choice) {
					return false;
				}

				return toWorker("toolsMenu", "autoPlaySeasons", choice);
			},

			text: "Auto play",
		},
		{
			type: "link",
			active: (pageID) => pageID === "customizePlayer",
			godMode: true,
			league: true,
			commandPalette: true,
			path: ["customize_player"],
			text: "Create a player",
		},
		{
			type: "link",
			active: (pageID) => pageID === "deleteOldData",
			league: true,
			commandPalette: true,
			path: ["delete_old_data"],
			text: "Delete old data",
		},
		{
			type: "link",
			active: (pageID) => pageID === "editAwardWinners",
			godMode: true,
			league: true,
			commandPalette: true,
			path: ["edit_award_winners"],
			text: "Edit award winners",
		},
		{
			type: "link",
			active: (pageID) => pageID === "exportLeague",
			league: true,
			commandPalette: true,
			path: ["export_league"],
			text: "Export league",
		},
		{
			type: "link",
			active: (pageID) => pageID === "exportStats",
			league: true,
			commandPalette: true,
			path: ["export_stats"],
			text: "Export stats",
		},
		{
			type: "link",
			active: (pageID) => pageID === "expansionDraft",
			league: true,
			commandPalette: true,
			path: ["expansion_draft"],
			text: "Expansion draft",
		},
		{
			type: "link",
			active: (pageID) => pageID === "fantasyDraft",
			league: true,
			commandPalette: true,
			path: ["fantasy_draft"],
			text: "Fantasy draft",
		},
		{
			type: "link",
			active: (pageID) => pageID === "frivolities",
			league: true,
			commandPalette: true,
			path: ["frivolities"],
			text: "Frivolities",
		},
		{
			type: "link",
			active: (pageID) => pageID === "godMode",
			league: true,
			commandPalette: true,
			path: ["god_mode"],
			text: "God mode",
		},
		{
			type: "link",
			active: (pageID) => pageID === "exportPlayers",
			league: true,
			commandPalette: true,
			path: ["export_players"],
			text: "Import/export players",
		},
		{
			type: "link",
			active: (pageID) => pageID === "manageConfs",
			league: true,
			commandPalette: true,
			path: ["manage_confs"],
			text: "Manage confs",
		},
		{
			type: "link",
			active: (pageID) => pageID === "manageTeams",
			league: true,
			commandPalette: true,
			path: ["manage_teams"],
			text: "Manage teams",
		},
		{
			type: "link",
			active: (pageID) => pageID === "multiTeamMode",
			league: true,
			commandPalette: true,
			godMode: true,
			path: ["multi_team_mode"],
			text: "Multi team mode",
		},
		{
			type: "link",
			active: (pageID) => pageID === "scheduleEditor",
			league: true,
			commandPalette: true,
			path: ["schedule_editor"],
			text: "Schedule editor",
		},
		{
			type: "link",
			active: (pageID) => pageID === "scheduledEvents",
			league: true,
			commandPalette: true,
			path: ["scheduled_events"],
			text: "Scheduled events",
		},
		{
			type: "link",
			league: true,
			nonLeague: true,
			commandPalette: true,

			onClick() {
				takeScreenshot();
			},

			prefix: <span className="glyphicon glyphicon-camera app-icon-gap" />,
			text: "Screenshot",
		},
		{
			type: "link",
			active: (pageID) => pageID === "newTeam",
			league: true,
			commandPalette: true,
			godMode: true,
			path: ["new_team"],
			text: "Switch team",
		},
		{
			type: "link",
			nonLeague: true,
			commandPalette: true,

			async onClick(): Promise<false> {
				const type = await confirmDeleteAllLeagues();

				if (type) {
					await toWorker("toolsMenu", "resetDb", type);
					window.location.reload();
				}

				return false;
			},

			text: "Delete all leagues",
		},
		{
			type: "link",
			active: (pageID) =>
				pageID === "globalSettings" ||
				pageID === "defaultNewLeagueSettings" ||
				pageID === "keyboardShortcuts",
			league: true,
			nonLeague: true,
			commandPalette: true,
			path: "/settings",
			text: "Global settings",
		},
		{
			type: "link",
			league: true,
			nonLeague: true,
			commandPalette: true,
			commandPaletteOnly: true,
			path: "/settings/default",
			text: "Default new league settings",
		},
		{
			type: "link",
			league: true,
			nonLeague: true,
			commandPalette: true,
			commandPaletteOnly: true,
			path: "/settings/keyboard",
			text: "Keyboard shortcuts",
		},
		{
			type: "link",
			active: (pageID) => pageID === "settings",
			league: true,
			commandPalette: true,
			path: ["settings"],
			text: "League settings",
		},
		{
			type: "link",
			active: (pageID) => pageID === "awardSettings",
			league: true,
			commandPalette: true,
			path: ["award_settings"],
			text: "Award settings",
		},
		{
			type: "link",
			active: (pageID) => pageID === "dangerZone",
			league: true,
			commandPalette: true,
			path: ["danger_zone"],
			text: "Danger zone",
		},
	],
};
