import { useEffect, useState } from "react";
import { safeLocalStorage } from "./safeLocalStorage.ts";

export type Theme = "dark" | "light";

const STORAGE_KEY = "theme";

// The storage event only reaches other tabs, so this tab announces its own changes
const THEME_EVENT = "bbgm-theme";

export const applyTheme = () => {
	if (window.themeCSSLink) {
		window.themeCSSLink.href = window.getThemeFilename(window.getTheme());
	}
	window.dispatchEvent(new Event(THEME_EVENT));
};

export const setTheme = (theme: Theme | "default") => {
	if (theme === "default") {
		safeLocalStorage.removeItem(STORAGE_KEY);
	} else {
		safeLocalStorage.setItem(STORAGE_KEY, theme);
	}
	applyTheme();
};

export const useTheme = () => {
	const [theme, setState] = useState<Theme>(() => window.getTheme());
	useEffect(() => {
		const sync = () => setState(window.getTheme());
		window.addEventListener(THEME_EVENT, sync);
		window.addEventListener("storage", sync);
		return () => {
			window.removeEventListener(THEME_EVENT, sync);
			window.removeEventListener("storage", sync);
		};
	}, []);
	return theme;
};
