import { useCallback } from "react";
import { Icon, SplitButton, type IconName, type MenuItem } from "@fne/ui";
import { runPlayMenuOption } from "../util/runPlayMenuOption.ts";
import { router } from "../router/index.ts";
import { local, useLocal } from "../util/local.ts";
import type { Option } from "../../common/types/ui.ts";
import {
	formatKeyboardShortcut,
	useKeyboardShortcuts,
} from "../util/keyboardShortcuts.ts";
import { confirm } from "../util/confirm.tsx";
import { copy } from "../copy.ts";

const runOption = (option: Option) => {
	if (option.url) {
		// Same as clicking the link in the menu
		void router.navigate(option.url, {
			scrollToTop: true,
		});
	} else {
		void runPlayMenuOption(option.id);
	}
};

const usePlayMenuShortcuts = (options: Option[]) => {
	useKeyboardShortcuts({
		category: "playMenu",
		callback: useCallback(
			async (action) => {
				const option = options.find(
					(option2) => option2.keyboardShortcut === action,
				);

				if (!option) {
					return;
				}

				if (window.location.pathname.includes("/live_game")) {
					const liveGameInProgress = local.getState().liveGameInProgress;
					if (liveGameInProgress) {
						const proceed = await confirm(
							"Are you sure you meant to press a Play Menu keyboard shortcut while watching a live sim?",
							{
								okText: "Yes",
								cancelText: "Cancel",
							},
						);
						if (!proceed) {
							return;
						}
					}
				}

				runOption(option);
			},
			[options],
		),
	});
};

const STOP_ID = "stop";

const iconOf = (option: Option): IconName => {
	if (option.id === STOP_ID) {
		return "pause";
	}
	return option.url ? "arrowRight" : "fastForward";
};

const useMenuItems = (options: Option[]): MenuItem[] => {
	const { keyboardShortcuts } = useLocal(["keyboardShortcuts"]);
	return options.map((option) => ({
		id: option.id,
		label: option.label,
		icon: iconOf(option),
		href: option.url,
		onSelect: option.url ? undefined : () => runOption(option),
		shortcut: option.keyboardShortcut
			? formatKeyboardShortcut(
					"playMenu",
					option.keyboardShortcut,
					keyboardShortcuts,
				)
			: undefined,
	}));
};

// The first play option is always the natural next step, so it gets the button and the rest sit behind the caret
// Spectators play no team of their own, so the button takes the alert color the old Play button used to warn them
export const ContinueMenu = ({
	options,
	spectator,
}: {
	options: Option[];
	spectator: boolean;
}) => {
	usePlayMenuShortcuts(options);
	const items = useMenuItems(options);
	const first = options[0];
	if (!first) {
		return null;
	}
	return (
		<SplitButton
			title={first.label}
			onClick={() => runOption(first)}
			menuLabel={copy.playMenu.moreWays}
			items={items}
			tone={spectator ? "alert" : "accent"}
		>
			{first.id === STOP_ID ? first.label : copy.playMenu.continue}
			<Icon name="arrowRight" />
		</SplitButton>
	);
};
