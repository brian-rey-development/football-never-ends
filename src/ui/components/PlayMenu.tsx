import { useCallback, type MouseEvent } from "react";
import { ButtonGroup, Dropdown } from "react-bootstrap";
import { Icon } from "@fne/ui";
import { runPlayMenuOption } from "../util/runPlayMenuOption.ts";
import { router } from "../router/index.ts";
import { local, useLocal } from "../util/local.ts";
import type { Option } from "../../common/types/ui.ts";
import clsx from "clsx";
import {
	formatKeyboardShortcut,
	useKeyboardShortcuts,
} from "../util/keyboardShortcuts.ts";
import { confirm } from "../util/confirm.tsx";
import { copy } from "../copy.ts";

const handleOptionClick = (option: Option, event: MouseEvent) => {
	if (!option.url) {
		event.preventDefault();
		void runPlayMenuOption(option.id);
	}
};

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

const OptionItems = ({ options }: { options: Option[] }) => {
	const { keyboardShortcuts } = useLocal(["keyboardShortcuts"]);
	return options.map((option, i) => (
		<Dropdown.Item
			key={i}
			href={option.url}
			onClick={(event: MouseEvent) => handleOptionClick(option, event)}
			className="kbd-parent"
		>
			{option.label}
			{option.keyboardShortcut ? (
				<span className="text-body-secondary kbd">
					{formatKeyboardShortcut(
						"playMenu",
						option.keyboardShortcut,
						keyboardShortcuts,
					)}
				</span>
			) : null}
		</Dropdown.Item>
	));
};

const STOP_ID = "stop";

// The first play option is always the natural next step, so it gets the button and the rest sit behind the caret
// Spectators play no team of their own, so the button takes the danger color the old Play button used to warn them
export const ContinueMenu = ({
	options,
	spectator,
}: {
	options: Option[];
	spectator: boolean;
}) => {
	usePlayMenuShortcuts(options);
	const first = options[0];
	if (!first) {
		return null;
	}
	return (
		<Dropdown
			as={ButtonGroup}
			align="end"
			className={clsx("shell-continue", { spectator })}
		>
			<button
				type="button"
				className="shell-continue-main"
				title={first.label}
				onClick={() => runOption(first)}
			>
				{first.id === STOP_ID ? first.label : copy.playMenu.continue}
				<Icon name="arrowRight" />
			</button>
			<Dropdown.Toggle
				split
				className="shell-continue-caret"
				aria-label={copy.playMenu.moreWays}
			/>
			<Dropdown.Menu>
				<OptionItems options={options} />
			</Dropdown.Menu>
		</Dropdown>
	);
};
