import type { MenuItemLink, MenuItemHeader } from "../../common/types/ui.ts";
import { frivolitiesMenu } from "./menu/frivolitiesMenu.ts";
import { leagueMenu } from "./menu/leagueMenu.ts";
import { playersMenu } from "./menu/playersMenu.ts";
import { statsMenu } from "./menu/statsMenu.ts";
import { teamMenu } from "./menu/teamMenu.ts";
import { toolsMenu } from "./menu/toolsMenu.tsx";
import { topLevelItems } from "./menu/topLevelItems.tsx";

export const menuItems: (MenuItemLink | MenuItemHeader)[] = [
	...topLevelItems,
	leagueMenu,
	teamMenu,
	playersMenu,
	statsMenu,
	toolsMenu,
	frivolitiesMenu,
];
