import { VisuallyHidden } from "@fne/ui";
import type { MenuItemLink } from "../../../common/types/ui.ts";
import { copy } from "../../copy.ts";

export const topLevelItems: MenuItemLink[] = [
	{
		type: "link",
		active: (pageID) => pageID === "dashboard",
		nonLeague: true,
		commandPalette: true,
		path: "/",
		text: "Leagues",
	},
	{
		type: "link",
		active: (pageID) => pageID === "newLeague",
		nonLeague: true,
		commandPalette: true,
		path: "/new_league",
		text: "New league",
	},
	{
		type: "link",
		active: (pageID) =>
			typeof pageID === "string" && pageID.startsWith("exhibition"),
		nonLeague: true,
		commandPalette: true,
		path: "/exhibition",
		text: "Exhibition game",
	},
	{
		type: "link",
		active: (pageID) => pageID === "dashboard",
		league: true,
		path: "/",
		text: "Switch league",
	},
	{
		type: "link",
		active: (pageID) => pageID === "leagueDashboard",
		league: true,
		path: [],
		text: {
			side: "Dashboard",
			top: (
				<>
					<span className="glyphicon glyphicon-home" />
					<VisuallyHidden>{copy.menuItems.leagueDashboard}</VisuallyHidden>
				</>
			),
		},
	},
];
