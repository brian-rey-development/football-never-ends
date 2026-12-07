import clsx from "clsx";
import { useState } from "react";
import { PHASE } from "../../../common/constants.ts";
import type {
	MenuItemHeader,
	MenuItemLink,
	MenuItemText,
	LocalStateUI,
} from "../../../common/types/ui.ts";
import { helpers } from "../../util/helpers.ts";
import { localActions, useLocal } from "../../util/local.ts";
import { makeAnchorProps } from "../../util/menuItemLinks.ts";
import { menuItems } from "../../util/menuItems.tsx";
import { routeInfos } from "@fne/contract";
import { Icon, Menu, type IconName, type MenuItem } from "@fne/ui";
import { TeamMark } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

const L = copy.leagueNav;

// phases limits a link to the phases where its page exists, since outside them the page redirects into another section
type NavLeaf = { path: string; label: string; phases?: number[] };
// count names the piece of league state shown after the label while it is above zero, such as unread mail
type NavEntry = NavLeaf & {
	icon: IconName;
	children?: NavLeaf[];
	count?: "unreadMessages";
};
type NavSection = { title?: string; entries: NavEntry[] };

const DRAFT_PHASES: number[] = [
	PHASE.DRAFT,
	PHASE.FANTASY_DRAFT,
	PHASE.EXPANSION_DRAFT,
];

const COLLEGE_SECTION: NavSection = {
	title: L.sections.college,
	entries: [
		{ path: "college", label: L.links.collegeFootball, icon: "college" },
		{ path: "college_programs", label: L.links.programs, icon: "stadium" },
		{ path: "college_draft_class", label: L.links.draftClass, icon: "draft" },
	],
};

// The pages a GM opens every week sit at the top level, the rest fold under the entry they belong to
const SECTIONS: NavSection[] = [
	{
		entries: [
			{ path: "", label: L.links.overview, icon: "reports" },
			{ path: "office", label: L.links.office, icon: "gamePlan" },
			{
				path: "inbox",
				label: L.links.inbox,
				icon: "inbox",
				count: "unreadMessages",
			},
			{ path: "news", label: L.links.news, icon: "profile" },
			{ path: "schedule", label: L.links.calendar, icon: "schedule" },
		],
	},
	{
		title: L.sections.footballOperations,
		entries: [
			{ path: "roster", label: L.links.roster, icon: "helmet" },
			{ path: "depth", label: copy.terms.depthChart.label, icon: "playbook" },
			{ path: "staff", label: L.links.staff, icon: "staff" } as const,
			{
				path: "training",
				label: L.links.training,
				icon: "progression",
			} as const,
			{
				path: "scouting_reports",
				label: L.links.scouting,
				icon: "scouting",
				children: [
					{ path: "draft_scouting", label: L.scouting.draftProspects },
					{ path: "draft_board", label: L.scouting.draftRoom },
					{ path: "scouting_reports", label: L.scouting.scoutingReports },
					{ path: "watch_list", label: L.scouting.watchList },
				],
			},
			{
				path: "trade",
				label: copy.terms.transactions.label,
				icon: "trade",
				children: [
					{ path: "trade", label: copy.terms.trade.label },
					{ path: "trading_block", label: copy.terms.tradingBlock.label },
					{ path: "trade_proposals", label: L.transactions.tradeProposals },
					{ path: "free_agents", label: L.transactions.freeAgents },
					{
						path: "upcoming_free_agents",
						label: L.transactions.upcomingFreeAgents,
					},
					{
						path: "draft",
						label: copy.terms.draft.label,
						phases: DRAFT_PHASES,
					},
					{ path: "draft_picks", label: L.transactions.draftPicks },
				],
			},
			{
				path: "team_finances",
				label: L.links.contractsAndCap,
				icon: "finances",
			},
		],
	},
	// College sits beside football operations, since its prospects feed scouting and the draft
	COLLEGE_SECTION,
	{
		title: L.sections.league,
		entries: [
			{ path: "standings", label: L.links.standings, icon: "tiers" },
			{ path: "front_offices", label: L.links.frontOffices, icon: "staff" },
			{ path: "coaches", label: L.links.coaches, icon: "gamePlan" } as const,
			{ path: "daily_schedule", label: L.links.schedule, icon: "stadium" },
			{ path: "playoffs", label: copy.terms.playoffs.label, icon: "trophy" },
			{
				path: "leaders",
				label: L.links.statistics,
				icon: "statistics",
				children: [
					{ path: "leaders", label: L.statistics.leagueLeaders },
					{ path: "player_stats", label: L.statistics.playerStats },
					{ path: "player_ratings", label: L.statistics.playerRatings },
					{ path: "team_stats", label: L.statistics.teamStats },
					{ path: "analytics", label: L.statistics.analytics },
					{ path: "game_log", label: L.statistics.gameLog },
					{ path: "award_races", label: L.statistics.awardRaces },
					{ path: "injuries", label: L.statistics.injuries },
				],
			},
			{
				path: "history_all",
				label: L.links.history,
				icon: "league",
				children: [
					{ path: "history_all", label: L.history.leagueHistory },
					{ path: "team_history", label: L.history.teamHistory },
					{ path: "transactions/all", label: copy.terms.transactions.label },
					{ path: "hall_of_fame", label: L.history.hallOfFame },
					{ path: "team_records", label: L.history.records },
				],
			},
		],
	},
];

const pathKey = (path: MenuItemLink["path"]) =>
	Array.isArray(path) ? path.join("/") : path;

const childLinks = (item: MenuItemLink | MenuItemHeader | MenuItemText) => {
	if (item.type === "header") {
		return item.children.filter(
			(child): child is MenuItemLink => child.type === "link",
		);
	}
	return item.type === "link" ? [item] : [];
};

const LINKS_BY_PATH = new Map(
	menuItems
		.flatMap(childLinks)
		.filter((link) => link.league && Array.isArray(link.path))
		.map((link) => [pathKey(link.path), link] as const),
);

type ClickProps = {
	onMenuItemClick: () => void;
	pageID?: string;
};

const NAV_PATHS = SECTIONS.flatMap((section) =>
	section.entries.flatMap((entry) => [
		entry.path,
		...(entry.children ?? []).map((leaf) => leaf.path),
	]),
);

const ROUTE_PAGE_IDS: Record<string, string> = routeInfos;

const pageIdOf = (path: string) =>
	ROUTE_PAGE_IDS[path === "" ? "/l/:lid" : `/l/:lid/${path}`];

const SIDEBAR_LABELS = new Map(
	SECTIONS.flatMap((section) =>
		section.entries.flatMap((entry) => [entry, ...(entry.children ?? [])]),
	).map((leaf) => [leaf.path, leaf.label]),
);

// The sidebar's name for a URL it links to exactly, so another team's roster or an older season is not one
export const sidebarLabel = (pathname: string) =>
	SIDEBAR_LABELS.get(pathname.replace(/^\/l\/\d+\/?/, ""));

// One link lights up per page. A link whose own page is open wins, and the broader active rules from menuItems, like Draft matching every draft page, only apply to pages the sidebar has no link for
const activePathFor = ({ pageID }: ClickProps) =>
	NAV_PATHS.find((path) => pageIdOf(path) === pageID) ??
	NAV_PATHS.find((path) => LINKS_BY_PATH.get(path)?.active?.(pageID));

const isActive = (path: string, props: ClickProps) =>
	activePathFor(props) === path;

const anchorFor = (path: string, onClick: () => void) => {
	const link = LINKS_BY_PATH.get(path);
	return link ? makeAnchorProps(link, onClick) : undefined;
};

const Leaf = ({ leaf, ...props }: ClickProps & { leaf: NavLeaf }) => {
	const { phase } = useLocal(["phase"]);
	const anchor = anchorFor(leaf.path, props.onMenuItemClick);
	if (!anchor || (leaf.phases && !leaf.phases.includes(phase))) {
		return null;
	}
	return (
		<a
			className={clsx("shell-sublink", { active: isActive(leaf.path, props) })}
			{...anchor}
		>
			{leaf.label}
		</a>
	);
};

const Folder = ({ entry, ...props }: ClickProps & { entry: NavEntry }) => {
	const children = entry.children ?? [];
	const holdsActive = children.some((leaf) => isActive(leaf.path, props));
	const [open, setOpen] = useState(holdsActive);
	return (
		<div className={clsx("shell-folder", { open: open || holdsActive })}>
			<button
				type="button"
				className={clsx("shell-link", { "holds-active": holdsActive })}
				aria-expanded={open || holdsActive}
				onClick={() => setOpen((prev) => !prev)}
			>
				<Icon name={entry.icon} />
				<span>{entry.label}</span>
				<Icon name={open || holdsActive ? "chevronDown" : "chevronRight"} />
			</button>
			{open || holdsActive ? (
				<div className="shell-sublinks">
					{children.map((leaf) => (
						<Leaf key={leaf.path + leaf.label} leaf={leaf} {...props} />
					))}
				</div>
			) : null}
		</div>
	);
};

const EntryCount = ({ count }: { count: NonNullable<NavEntry["count"]> }) => {
	const value = useLocal([count])[count];
	return value > 0 ? (
		<small
			className="shell-count"
			aria-label={fill(L.unread, { count: value })}
		>
			{value}
		</small>
	) : null;
};

const Entry = ({ entry, ...props }: ClickProps & { entry: NavEntry }) => {
	if (entry.children) {
		return <Folder entry={entry} {...props} />;
	}
	const anchor = anchorFor(entry.path, props.onMenuItemClick);
	if (!anchor) {
		return null;
	}
	return (
		<a
			className={clsx("shell-link", { active: isActive(entry.path, props) })}
			{...anchor}
		>
			<Icon name={entry.icon} />
			<span>{entry.label}</span>
			{entry.count ? <EntryCount count={entry.count} /> : null}
		</a>
	);
};

const Section = ({
	section,
	...props
}: ClickProps & { section: NavSection }) => (
	<div className="shell-section">
		{section.title ? (
			<div className="shell-heading">{section.title}</div>
		) : null}
		{section.entries.map((entry) => (
			<Entry key={entry.label} entry={entry} {...props} />
		))}
	</div>
);

type TeamInfo = LocalStateUI["teamInfoCache"][number];

const teamMenuItems = (godMode: boolean, onSelect: () => void): MenuItem[] => [
	...(godMode
		? [
				{
					id: "team",
					label: L.switchTeam,
					icon: "cycle" as const,
					href: helpers.leagueUrl(["new_team"]),
					onSelect,
				},
			]
		: []),
	{ id: "league", label: L.switchLeague, icon: "league", href: "/", onSelect },
];

const TeamFace = ({ team, season }: { team: TeamInfo; season: number }) => (
	<span className="shell-team-toggle">
		<TeamMark
			team={{
				abbrev: team.abbrev,
				imgURL: team.imgURL,
				imgURLSmall: team.imgURLSmall,
				color: team.colors?.[0],
			}}
			size="md"
		/>
		<span className="shell-team-text">
			<b>
				{team.region} {team.name}
			</b>
			<small>
				{team.abbrev} · {season}
			</small>
		</span>
		<Icon name="selector" />
	</span>
);

const TeamSwitcher = ({ onMenuItemClick }: ClickProps) => {
	const { godMode, season, teamInfoCache, userTid } = useLocal([
		"godMode",
		"season",
		"teamInfoCache",
		"userTid",
	]);
	const team = teamInfoCache[userTid];
	if (!team) {
		return null;
	}
	return (
		<div className="shell-team">
			<Menu
				label={L.switchLeague}
				face={<TeamFace team={team} season={season} />}
				items={teamMenuItems(godMode, onMenuItemClick)}
			/>
		</div>
	);
};

const Footer = (props: ClickProps) => {
	const settings = anchorFor("settings", props.onMenuItemClick);
	return (
		<div className="shell-footer">
			{settings ? (
				<a
					className={clsx("shell-link", {
						active: isActive("settings", props),
					})}
					{...settings}
				>
					<Icon name="settings" />
					<span>{L.settings}</span>
				</a>
			) : null}
			<button
				type="button"
				className="shell-link"
				onClick={() => localActions.setSidebarOpen(false)}
			>
				<Icon name="collapse" />
				<span>{L.collapseSidebar}</span>
			</button>
		</div>
	);
};

export const LeagueNav = (props: ClickProps) => (
	<div className="shell-nav">
		<TeamSwitcher {...props} />
		{SECTIONS.map((section) => (
			<Section key={section.title ?? "home"} section={section} {...props} />
		))}
		<Footer {...props} />
	</div>
);
