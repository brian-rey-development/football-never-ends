import type { PageTitleReporter } from "@fne/ui";
import { rememberPage, trailEntry } from "../../util/backTrail.ts";

export const pageTitleReporter: PageTitleReporter = {
	page: trailEntry,
	report: (title) => {
		document.title = title;
		rememberPage(title);
	},
};
