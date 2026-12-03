import { useLayoutEffect, useRef } from "react";

// Room under the tables for the panel's bottom padding and the page's own margin
const BOTTOM_GAP = 48;
const MIN_HEIGHT = 320;

const SCROLLERS = ".ds-table-scroll";

const fit = (root: HTMLElement) => {
	const tops = [...root.querySelectorAll<HTMLElement>(SCROLLERS)].map(
		(el) => el.getBoundingClientRect().top + window.scrollY,
	);
	if (tops.length === 0) {
		return;
	}
	const height = Math.max(
		MIN_HEIGHT,
		window.innerHeight - Math.max(...tops) - BOTTOM_GAP,
	);
	root.style.setProperty("--table-scroll-height", `${Math.round(height)}px`);
};

// Scrolling tables under a block of controls end at the bottom of the window, so the page itself never scrolls and the blocks above stay in sight. Anything that moves the tables, such as a deal growing, refits them
export const useFillViewport = <T extends HTMLElement>() => {
	const ref = useRef<T>(null);
	useLayoutEffect(() => {
		const root = ref.current;
		if (!root) {
			return;
		}
		const update = () => fit(root);
		update();
		const observer = new ResizeObserver(update);
		observer.observe(document.body);
		window.addEventListener("resize", update);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", update);
		};
	}, []);
	return ref;
};
