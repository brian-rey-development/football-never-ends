import {
	Checkbox,
	SearchField,
	SideNav,
	SideNavFooter,
	Tag,
	Text,
	type IconName,
	type SideNavItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { GodModeButton } from "./GodModeButton.tsx";
import type { GroupId, GroupStat } from "./model.ts";
import type { SettingsPageModel } from "./useSettingsPage.ts";

const GROUP_ICON: Record<GroupId, IconName> = {
	season: "schedule",
	teams: "helmet",
	money: "finances",
	games: "playbook",
	events: "stadium",
	modes: "settings",
};

type Filters = SettingsPageModel["filters"];

const GroupCount = ({ stat }: { stat: GroupStat }) =>
	stat.changed > 0 ? (
		<Tag>{fill(copy.settings.nav.changed, { n: stat.changed })}</Tag>
	) : (
		<Text tone="sub">{stat.total}</Text>
	);

const toItem = (stat: GroupStat): SideNavItem<GroupId> => ({
	id: stat.id,
	label: copy.settings.groups[stat.id],
	icon: GROUP_ICON[stat.id],
	end: <GroupCount stat={stat} />,
});

const NavSearch = ({ filters }: { filters: Filters }) => (
	<SearchField
		value={filters.query}
		onChange={filters.setQuery}
		label={copy.settings.search.label}
		placeholder={copy.settings.search.placeholder}
	/>
);

// A new league has no page header, so God mode is switched here, beside where to change the defaults for every league
const NewLeagueFooter = ({ page }: { page: SettingsPageModel }) => (
	<SideNavFooter>
		<GodModeButton page={page} />
		<Text tone="sub" as="p">
			{copy.settings.newLeague.defaults}
		</Text>
	</SideNavFooter>
);

// Search and the setting groups, with how many settings each holds and how many of them the user has changed
export const SettingsNav = ({ page }: { page: SettingsPageModel }) => (
	<SideNav
		label={copy.settings.nav.label}
		search={<NavSearch filters={page.filters} />}
		items={page.view.stats.map(toItem)}
		selected={page.view.selected}
		onSelect={page.filters.select}
	>
		{page.draft.godMode ? null : (
			<Checkbox
				label={copy.settings.showLocked}
				checked={page.filters.showLocked}
				onChange={page.filters.setShowLocked}
			/>
		)}
		{page.isNewLeague ? <NewLeagueFooter page={page} /> : null}
	</SideNav>
);
