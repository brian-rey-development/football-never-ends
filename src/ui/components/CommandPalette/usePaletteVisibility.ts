import { useCallback, useEffect, useState } from "react";
import { useKeyboardShortcuts } from "../../util/keyboardShortcuts.ts";

const KEYBOARD_SHORTCUT_KEYS_OPEN = ["open"] as const;

let openPalette: (() => void) | undefined;

// Lets a visible control open the palette, which otherwise only answers its keyboard shortcut
export const openCommandPalette = () => {
	openPalette?.();
};

export const useCommandPalette = () => {
	const [show, setShow] = useState(false);

	useEffect(() => {
		openPalette = () => setShow(true);
		return () => {
			openPalette = undefined;
		};
	}, []);

	useKeyboardShortcuts({
		category: "commandPallete",
		actions: KEYBOARD_SHORTCUT_KEYS_OPEN,
		callback: useCallback(() => {
			setShow((current) => !current);
		}, []),
	});

	const onHide = useCallback(() => {
		setShow(false);
	}, []);

	return {
		show,
		onHide,
	};
};
