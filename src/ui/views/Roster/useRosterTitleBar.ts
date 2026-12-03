import { copy } from "../../copy.ts";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { View } from "@fne/contract";

// The football workspace puts the same team and season choice in its own header, so it hides the bar
export const useRosterTitleBar = ({
	tid,
	season,
	playoffs,
	hideBar,
}: Pick<View<"roster">, "tid" | "season" | "playoffs"> & {
	hideBar?: boolean;
}) =>
	useTitleBar({
		title: copy.roster.pageTitle,
		hideBar,
		dropdown: {
			fields: [
				{ key: "team", options: { type: "teams" }, value: tid },
				{ key: "season", options: { type: "seasons" }, value: season },
				{
					key: "playoffs",
					options: dropdownOptions.playoffsCombined,
					value: playoffs,
				},
			],
			view: "roster",
		},
		moreInfoSeason: season,
		moreInfoTid: tid,
	});
