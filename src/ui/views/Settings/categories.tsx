import type { ReactNode } from "react";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richText } from "../../util/richText.tsx";
import type { Category } from "./types.ts";

const T = copy.settings.categoryHelp;

// Specified order for UI
const categories: {
	name: Category;
	helpText?: ReactNode;
	appendNumTeams?: boolean;
}[] = [
	{
		name: "New League",
	},
	{
		name: "General",
	},
	{
		name: "Schedule",
		helpText: richText(T.schedule, {
			link: <a href={helpers.leagueUrl(["danger_zone"])}>{T.scheduleLink}</a>,
		}),
	},
	{
		name: "Standings",
	},
	{
		name: "Playoffs",
		appendNumTeams: true,
	},
	{
		name: "Players",
	},
	{
		name: "Teams",
	},
	{
		name: "Draft",
	},
	{
		name: "Finances",
	},
	{
		name: "All-Star",
	},
	{
		name: "Inflation",
		helpText: richText(T.inflation, {
			link: (
				<a
					href="https://en.wikipedia.org/wiki/Truncated_normal_distribution"
					target="_blank"
				>
					{T.inflationLink}
				</a>
			),
		}),
	},
	{
		name: "Contracts",
	},
	{
		name: "Rookie Contracts",
		helpText: richText(T.rookieContracts),
	},
	{
		name: "Events",
	},
	{
		name: "Team Movement",
	},
	{
		name: "Injuries",
	},
	{
		name: "Game Simulation",
	},
	{
		name: "Tendencies",
	},
	{
		name: "Challenge Modes",
	},
	{
		name: "Game Modes",
	},
	{
		name: "UI",
	},
];

export default categories;
