import type { ReactNode } from "react";
import { Dropdown } from "../Dropdown.tsx";
import DropdownLinks from "../DropdownLinks.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { copy } from "../../copy.ts";
import type { MenuItemHeader } from "../../../common/types/ui.ts";
import { useCallback } from "react";
import type { LeagueUrlParts } from "@fne/contract";

type Props = {
	parts?: LeagueUrlParts;
};

const NewWindowLink = ({ parts }: Props) => {
	const handleClick = useCallback(() => {
		const url = parts ? helpers.leagueUrl(parts) : document.URL;

		// Window name is set to the current time, so each window has a unique name and thus a new window is always opened
		window.open(
			`${url}?w=popup`,
			String(Date.now()),
			"height=600,width=800,scrollbars=yes",
		);
	}, [parts]);
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="13"
			height="13"
			viewBox="0 0 272.8 272.9"
			className="new_window ms-2"
			onClick={handleClick}
		>
			<title>{copy.titleBar.openInNewWindow}</title>
			<path fill="none" strokeWidth="20" d="M60 10h203v203H60z" />
			<path
				d="M107 171L216 55v75-75h-75"
				fill="none"
				strokeWidth="30"
				strokeLinejoin="bevel"
			/>
			<path d="M205 40h26v15h-26z" />
			<path d="M10 50v223" strokeWidth="20" />
			<path d="M10 263h213M1 60h60M213 220v46" strokeWidth="20" />
		</svg>
	);
};

export const TitleBar = ({ back }: { back: ReactNode }) => {
	const {
		title,
		customMenu,
		hideNewWindow,
		jumpTo,
		jumpToSeason,
		dropdown,
		moreInfoSeason,
		moreInfoTid,
		lid,
	} = useLocal([
		"title",
		"customMenu",
		"hideNewWindow",
		"jumpTo",
		"jumpToSeason",
		"dropdown",
		"moreInfoSeason",
		"moreInfoTid",
		"lid",
	]);

	if (title === undefined) {
		return null;
	}

	const menuItems: MenuItemHeader[] = [];

	if (jumpTo) {
		// Sometimes the season will be some nonsense like "all", in which case we can't generally use
		// it (although maybe it would be good to in some cases).
		const season =
			typeof jumpToSeason === "number" ? String(jumpToSeason) : undefined;
		menuItems.push({
			type: "header",
			long: "Jump to",
			short: "Jump to",
			league: true,
			children: [
				{
					type: "link",
					league: true,
					path: ["standings", season],
					text: "Standings",
				},
				{
					type: "link",
					league: true,
					path: ["playoffs", season],
					text: "Playoffs",
				},
				{
					type: "link",
					league: true,
					path: ["history", season],
					text: "Season summary",
				},
				{
					type: "link",
					league: true,
					path: ["league_finances", season],
					text: "Finances",
				},
				{
					type: "link",
					league: true,
					path: ["news", "all", season],
					text: "News feed",
				},
				{
					type: "link",
					league: true,
					path: ["draft_history", season],
					text: "Draft",
				},
				{
					type: "link",
					league: true,
					path: ["leaders", season],
					text: "Leaders",
				},
				{
					type: "link",
					league: true,
					path: ["team_stats", season],
					text: "Team stats",
				},
				{
					type: "link",
					league: true,
					path: ["player_ratings", "all", season],
					text: "Player ratings",
				},
				{
					type: "link",
					league: true,
					path: ["player_stats", "all", season],
					text: "Player stats",
				},
				{
					type: "link",
					league: true,
					path: ["player_bios", "all", season],
					text: "Player bios",
				},
			],
		});
	}

	if (moreInfoSeason !== undefined && moreInfoTid !== undefined) {
		const team = helpers.getTeamUrlPart(moreInfoTid);
		menuItems.push({
			type: "header",
			long: "More info",
			short: "More",
			league: true,
			children: [
				{
					type: "link",
					league: true,
					path: ["player_ratings", team, moreInfoSeason],
					text: "Player ratings",
				},
				{
					type: "link",
					league: true,
					path: ["player_stats", team, moreInfoSeason],
					text: "Player stats",
				},
				{
					type: "link",
					league: true,
					path: ["player_bios", team, moreInfoSeason],
					text: "Player bios",
				},
			],
		});
	}

	if (customMenu) {
		menuItems.push(customMenu);
	}

	return (
		<aside className="navbar navbar-border navbar-light justify-content-start title-bar flex-shrink-0  py-0">
			{back ? <span className="title-bar-back me-3">{back}</span> : null}
			<h1>
				{title}
				{!hideNewWindow ? <NewWindowLink /> : null}
			</h1>
			{dropdown ? <Dropdown dropdown={dropdown} /> : null}
			<DropdownLinks
				className="ms-auto title-bar-right-links"
				hideTitle
				inLeague
				lid={lid}
				menuItems={menuItems}
			/>
		</aside>
	);
};
