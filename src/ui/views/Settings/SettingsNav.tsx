import { Icon, SearchField, Tag, type IconName, Text } from "@fne/ui";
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

const NavItemBody = ({ stat }: { stat: GroupStat }) => (
	<>
		<Icon name={GROUP_ICON[stat.id]} />
		<span className="ds-settings-navname">{copy.settings.groups[stat.id]}</span>
		<GroupCount stat={stat} />
	</>
);

const NavItem = ({
	stat,
	selected,
	onSelect,
}: {
	stat: GroupStat;
	selected: boolean;
	onSelect: (id: GroupId) => void;
}) => (
	<li>
		<button
			type="button"
			className="ds-settings-navitem"
			aria-current={selected ? "page" : undefined}
			onClick={() => onSelect(stat.id)}
		>
			<NavItemBody stat={stat} />
		</button>
	</li>
);

const NavList = ({ page }: { page: SettingsPageModel }) => (
	<ul className="ds-settings-navlist">
		{page.view.stats.map((stat) => (
			<NavItem
				key={stat.id}
				stat={stat}
				selected={stat.id === page.view.selected}
				onSelect={page.filters.select}
			/>
		))}
	</ul>
);

const NavSearch = ({ filters }: { filters: Filters }) => (
	<SearchField
		value={filters.query}
		onChange={filters.setQuery}
		label={copy.settings.search.label}
		placeholder={copy.settings.search.placeholder}
	/>
);

const ShowLocked = ({ filters }: { filters: Filters }) => (
	<label className="ds-check">
		<input
			type="checkbox"
			checked={filters.showLocked}
			onChange={(event) => filters.setShowLocked(event.target.checked)}
		/>
		{copy.settings.showLocked}
	</label>
);

// A new league has no page header, so God mode is switched here, beside where to change the defaults for every league
const NewLeagueFooter = ({ page }: { page: SettingsPageModel }) => (
	<div className="ds-settings-navfoot">
		<GodModeButton page={page} />
		<Text tone="sub" as="p">
			{copy.settings.newLeague.defaults}
		</Text>
	</div>
);

// Search and the setting groups, with how many settings each holds and how many of them the user has changed
export const SettingsNav = ({ page }: { page: SettingsPageModel }) => (
	<nav className="ds-settings-nav" aria-label={copy.settings.nav.label}>
		<NavSearch filters={page.filters} />
		<NavList page={page} />
		{page.draft.godMode ? null : <ShowLocked filters={page.filters} />}
		{page.isNewLeague ? <NewLeagueFooter page={page} /> : null}
	</nav>
);
