import { DEPTH_CHART_NAME } from "../../../common/constants.ts";
import type { MenuItemHeader, MenuItemLink } from "../../../common/types/ui.ts";

const depthChart: MenuItemLink[] =
	DEPTH_CHART_NAME !== undefined
		? [
				{
					type: "link",
					active: (pageID) => pageID === "depth",
					league: true,
					commandPalette: true,
					path: ["depth"],
					text: DEPTH_CHART_NAME,
				},
			]
		: [];

export const teamMenu: MenuItemHeader = {
	type: "header",
	long: "Team",
	short: "T",
	league: true,
	commandPalette: true,
	children: [
		{
			type: "link",
			active: (pageID) => pageID === "roster",
			league: true,
			commandPalette: true,
			path: ["roster"],
			text: "Roster",
		},
		...depthChart,
		{
			type: "link",
			active: (pageID) => pageID === "schedule",
			league: true,
			commandPalette: true,
			path: ["schedule"],
			text: "Schedule",
		},
		{
			type: "link",
			active: (pageID) => pageID === "teamFinances",
			league: true,
			commandPalette: true,
			path: ["team_finances"],
			text: "Finances",
		},
		{
			type: "link",
			active: (pageID) => pageID === "teamHistory",
			league: true,
			commandPalette: true,
			path: ["team_history"],
			text: "History",
		},
		{
			type: "link",
			active: (pageID) => pageID === "gmHistory",
			league: true,
			commandPalette: true,
			path: ["gm_history"],
			text: "GM history",
		},
		{
			type: "link",
			league: true,
			commandPalette: true,
			commandPaletteOnly: true,
			path: ["head2head"],
			text: "Head-to-Head",
		},
	],
};
