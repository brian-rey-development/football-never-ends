import { useEffect } from "react";

const PAGE_CLASS = "ds-canvas";

// Pages built on the profile design system sit on its grey page, the rest of the app keeps its own background
export const usePageBackground = () => {
	useEffect(() => {
		document.body.classList.add(PAGE_CLASS);
		return () => document.body.classList.remove(PAGE_CLASS);
	}, []);
};
