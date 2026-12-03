import { router } from "../../router/index.ts";
import type { ResultGroup } from "./types.ts";

export const activateResult = (
	resultsGrouped: ResultGroup[],
	activeIndex: number | undefined,
) => {
	if (activeIndex === undefined) {
		return;
	}

	const result = resultsGrouped.flatMap((group) => group.results)[activeIndex];
	if (!result) {
		return;
	}

	if (result.anchorProps.onClick) {
		result.anchorProps.onClick();
	}

	if (result.anchorProps.href) {
		if (result.anchorProps.target) {
			window.open(result.anchorProps.href);
		} else {
			void router.navigate(result.anchorProps.href, {
				scrollToTop: true,
			});
		}
	}
};
