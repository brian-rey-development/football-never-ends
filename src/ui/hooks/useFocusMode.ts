import { useEffect } from "react";
import { localActions, useLocal } from "../util/local.ts";

const leaveFullscreen = async () => {
	if (document.fullscreenElement) {
		await document.exitFullscreen().catch(() => undefined);
	}
};

const exitFocusMode = () => {
	localActions.setFocusMode(false);
	void leaveFullscreen();
};

// Browsers refuse fullscreen in some contexts, such as an iframe, and focus mode still works without it
const enterFocusMode = () => {
	localActions.setFocusMode(true);
	void document.documentElement.requestFullscreen?.().catch(() => undefined);
};

// Esc leaves native fullscreen before any key event reaches the page, so the fullscreenchange event is what ends focus mode there
const useExitOnEscape = (focusMode: boolean) => {
	useEffect(() => {
		if (!focusMode) {
			return;
		}
		const onFullscreenChange = () => {
			if (!document.fullscreenElement) {
				localActions.setFocusMode(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				exitFocusMode();
			}
		};
		document.addEventListener("fullscreenchange", onFullscreenChange);
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("fullscreenchange", onFullscreenChange);
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [focusMode]);
};

export const useFocusMode = () => {
	const { focusMode } = useLocal(["focusMode"]);
	useExitOnEscape(focusMode);

	// Leaving the page must always bring the app chrome back
	useEffect(() => exitFocusMode, []);

	return {
		focusMode,
		toggleFocusMode: focusMode ? exitFocusMode : enterFocusMode,
	};
};
