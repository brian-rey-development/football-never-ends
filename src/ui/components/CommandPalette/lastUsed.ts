import { useEffect } from "react";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import { local } from "../../util/local.ts";
import { formatKeyboardShortcut } from "../../util/keyboardShortcuts.ts";
import { showNotification } from "../../util/showNotification.ts";

const TWO_MONTHS_IN_MILLISECONDS = 2 * 30 * 24 * 60 * 60 * 1000;
const ONE_WEEK_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;

export const saveLastUsed = (init?: boolean) => {
	let now = Date.now();

	// If init, set it up so notification will show in a week
	if (init) {
		now = now - TWO_MONTHS_IN_MILLISECONDS + ONE_WEEK_IN_MILLISECONDS;
	}

	safeLocalStorage.setItem("commandPaletteLastUsed", String(now));
};

const showProTip = () => {
	const formatted = formatKeyboardShortcut(
		"commandPallete",
		"open",
		local.getState().keyboardShortcuts,
	);
	if (formatted !== undefined) {
		showNotification({
			extraClass: "",
			type: "info",
			text: `Pro tip: press ${formatted} to open the command palette, which allows easy keyboard navigation of your league.`,
			persistent: true,
		});
	}
	saveLastUsed();
};

const remindIfUnused = () => {
	if (window.mobile) {
		return;
	}

	const lastUsedOrBugged = safeLocalStorage.getItem("commandPaletteLastUsed");
	if (lastUsedOrBugged === null) {
		saveLastUsed(true);
		return;
	}

	const lastDate = Number.parseInt(lastUsedOrBugged);
	if (Number.isNaN(lastDate)) {
		saveLastUsed();
		return;
	}

	const diff = Date.now() - lastDate;
	if (diff >= TWO_MONTHS_IN_MILLISECONDS) {
		showProTip();
	}
};

export const useProTipReminder = () => {
	useEffect(remindIfUnused, []);
};
