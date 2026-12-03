import { GAME_NAME, PHASE, PHASE_TEXT } from "../../../common/constants.ts";
import { BrandBadge } from "../Brand.tsx";
import { ContinueMenu } from "../PlayMenu.tsx";
import { openCommandPalette } from "../CommandPalette/usePaletteVisibility.ts";
import { Icon } from "@fne/ui";
import { useUserTeamAccent } from "./useTeamAccent.ts";
import { helpers } from "../../util/helpers.ts";
import { localActions, useLocal } from "../../util/local.ts";
import { useViewData } from "../../util/viewManager.tsx";
import { setTheme, useTheme } from "../../util/theme.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { LeagueUrlParts } from "@fne/contract";
import { copy, fill } from "../../copy.ts";

const phaseUrl = (phase: Phase, phaseText: string): LeagueUrlParts => {
	const urls: Record<Phase, LeagueUrlParts> = {
		[PHASE.EXPANSION_DRAFT]: ["draft"],
		[PHASE.FANTASY_DRAFT]: ["draft"],
		[PHASE.PRESEASON]: ["roster"],
		[PHASE.REGULAR_SEASON]: ["roster"],
		[PHASE.AFTER_TRADE_DEADLINE]: ["roster"],
		[PHASE.PLAYOFFS]: ["playoffs"],
		// Hack because we don't know repeatSeason and draftType, see updatePhase
		[PHASE.DRAFT_LOTTERY]: phaseText.includes("after playoffs")
			? ["draft_scouting"]
			: ["draft_lottery"],
		[PHASE.DRAFT]: ["draft"],
		[PHASE.AFTER_DRAFT]: ["draft_history"],
		[PHASE.RESIGN_PLAYERS]: ["negotiation"],
		[PHASE.FREE_AGENCY]: ["free_agents"],
	};
	return urls[phase];
};

const IDLE = "Idle";

const phaseLine = (phase: Phase, statusText: string) => {
	const name = helpers.upperCaseFirstLetter(PHASE_TEXT[phase]);
	return statusText && statusText !== IDLE ? `${name} · ${statusText}` : name;
};

// Hides the phase during a live game, so a finished series is not spoiled before the sim reaches it
const ShellPhase = () => {
	const { liveGameInProgress, phase, phaseText, season, statusText } = useLocal(
		["liveGameInProgress", "phase", "phaseText", "season", "statusText"],
	);
	return (
		<a
			className="shell-phase"
			href={helpers.leagueUrl(phaseUrl(phase, phaseText))}
		>
			<small>{fill(copy.navBar.season, { season })}</small>
			<span>
				{liveGameInProgress
					? copy.navBar.liveGameInProgress
					: phaseLine(phase, statusText)}
			</span>
		</a>
	);
};

const ShellBar = ({ updating }: { updating: boolean }) => {
	const accent = useUserTeamAccent();
	const { playMenuOptions, spectator, workerBusy } = useLocal([
		"playMenuOptions",
		"spectator",
		"workerBusy",
	]);
	return (
		<header className="shell-bar fixed-top" style={accent}>
			<SidebarToggle />
			<a className="shell-brand" href="/" title={GAME_NAME}>
				<BrandBadge busy={updating || workerBusy} />
			</a>
			<span className="shell-divider" />
			<ShellPhase />
			<div className="flex-grow-1" />
			<ShellActions inLeague />
			<ContinueMenu options={playMenuOptions} spectator={spectator} />
		</header>
	);
};

const ThemeToggle = () => {
	const theme = useTheme();
	const next = theme === "dark" ? "light" : "dark";
	const label = copy.navBar.themeToggle[next];
	return (
		<button
			type="button"
			className="shell-icon-btn"
			aria-label={label}
			title={label}
			onClick={() => setTheme(next)}
		>
			<Icon name={theme === "dark" ? "sun" : "moon"} />
		</button>
	);
};

const ShellActions = ({ inLeague }: { inLeague: boolean }) => (
	<div className="shell-actions">
		<button
			type="button"
			className="shell-icon-btn"
			aria-label={copy.navBar.search}
			title={copy.navBar.search}
			onClick={openCommandPalette}
		>
			<Icon name="search" />
		</button>
		<ThemeToggle />
		{inLeague ? (
			<a
				className="shell-icon-btn"
				href={helpers.leagueUrl(["news"])}
				aria-label={copy.navBar.newsFeed}
				title={copy.navBar.newsFeed}
			>
				<Icon name="news" />
			</a>
		) : null}
	</div>
);

const SidebarToggle = () => {
	const { sidebarOpen } = useLocal(["sidebarOpen"]);
	return (
		<button
			type="button"
			className="shell-icon-btn"
			aria-label={copy.navBar.toggleNavigation}
			onClick={() => localActions.setSidebarOpen(!sidebarOpen)}
		>
			<Icon name="menu" />
		</button>
	);
};

// Outside a league there is no user team, season or Continue, and the sidebar already lists the site pages, so the bar keeps only the brand and the shell actions
const HomeBar = ({ updating }: { updating: boolean }) => {
	const { workerBusy } = useLocal(["workerBusy"]);
	return (
		<header className="shell-bar shell-bar-home fixed-top">
			<SidebarToggle />
			<a className="shell-brand" href="/" title={GAME_NAME}>
				<BrandBadge busy={updating || workerBusy} />
			</a>
			<div className="flex-grow-1" />
			<ShellActions inLeague={false} />
		</header>
	);
};

export const NavBar = ({ updating }: { updating: boolean }) => {
	const { lid, popup } = useLocal(["lid", "popup"]);
	const viewInfo = useViewData();

	// Checking lid too helps with some flicker
	const inLeague = viewInfo?.inLeague && lid !== undefined;

	if (popup) {
		return <div />;
	}

	return inLeague ? (
		<ShellBar updating={updating} />
	) : (
		<HomeBar updating={updating} />
	);
};
