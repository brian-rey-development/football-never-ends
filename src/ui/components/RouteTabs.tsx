import { navigateLeague, type UrlParts } from "../util/links.ts";
import { Tabs } from "@fne/ui";

// Tabs that are pages: choosing one navigates, so the tab survives a reload and a shared link
export const RouteTabs = <Id extends string>({
	items,
	value,
	label,
	route,
}: {
	items: { id: Id; label: string }[];
	value: Id;
	label: string;
	route: (id: Id) => UrlParts;
}) => (
	<Tabs
		items={items}
		value={value}
		label={label}
		onChange={(id) => navigateLeague(route(id))}
	/>
);
