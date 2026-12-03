import { frivolities } from "../frivolities.ts";
import type { MenuItemHeader } from "../../../common/types/ui.ts";

export const frivolitiesMenu: MenuItemHeader = {
	type: "header",
	long: "Frivolities",
	short: "F",
	league: true,
	commandPalette: true,
	commandPaletteOnly: true,
	children: Object.entries(frivolities).flatMap(([category, rows]) =>
		rows.map((row) => ({
			type: "link",
			league: true,
			commandPalette: true,
			commandPaletteOnly: true,
			path: ["frivolities", ...row.urlParts],
			text: `${category} > ${row.name}`,
		})),
	),
};
