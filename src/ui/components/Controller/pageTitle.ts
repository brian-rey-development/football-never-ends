import { useCallback, useRef } from "react";
import { rememberPage, trailEntry } from "../../util/backTrail.ts";

// The header of each screen reports its title after every render, so a repeat on the same history entry is skipped
export const usePageTitleReporter = () => {
	const last = useRef("");
	return useCallback((title: string) => {
		const key = `${trailEntry()}\n${title}`;
		if (key === last.current) {
			return;
		}
		last.current = key;
		document.title = title;
		rememberPage(title);
	}, []);
};
