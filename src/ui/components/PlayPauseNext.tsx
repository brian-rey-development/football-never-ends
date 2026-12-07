import { useCallback } from "react";
import { Cluster, IconButton, Menu } from "@fne/ui";
import type { KeyboardShortcuts } from "../../common/keyboardShortcuts.ts";
import {
	formatKeyboardShortcut,
	useKeyboardShortcuts,
} from "../util/keyboardShortcuts.ts";
import { useLocal } from "../util/local.ts";
import { copy, fill } from "../copy.ts";

export type FastForward = {
	keyboardShortcut?: Exclude<
		keyof KeyboardShortcuts["playPauseNext"],
		"next" | "playPause"
	>;
	onClick: () => void;
	label: string;
};

export const PlayPauseNext = ({
	disabled,
	fastForwards,
	onPlay,
	onPause,
	onNext,
	paused,
	titlePlay = copy.playPauseNext.play,
	titlePause = copy.playPauseNext.pause,
	titleNext = copy.playPauseNext.next,
	ignoreKeyboardShortcuts,
}: {
	disabled?: boolean;
	fastForwards?: FastForward[];
	onPlay: () => void;
	onPause: () => void;
	onNext: () => void;
	paused: boolean;
	titlePlay?: string;
	titlePause?: string;
	titleNext?: string;
	ignoreKeyboardShortcuts?: boolean;
}) => {
	useKeyboardShortcuts({
		category: "playPauseNext",
		callback: useCallback(
			(action) => {
				if (!ignoreKeyboardShortcuts && !disabled) {
					if (paused) {
						const option = fastForwards?.find(
							(option2) => option2.keyboardShortcut === action,
						);

						if (option) {
							option.onClick();
						} else if (action === "playPause") {
							onPlay();
						} else if (action === "next") {
							onNext();
						}
					} else {
						if (action === "playPause") {
							onPause();
						}
					}
				}
			},
			[
				fastForwards,
				disabled,
				ignoreKeyboardShortcuts,
				onPause,
				onNext,
				onPlay,
				paused,
			],
		),
	});

	const { keyboardShortcuts: keyboardShortcutsLocal } = useLocal([
		"keyboardShortcuts",
	]);
	const formattedShortcutPlayPause = formatKeyboardShortcut(
		"playPauseNext",
		"playPause",
		keyboardShortcutsLocal,
	);
	const formattedShortcutNext = formatKeyboardShortcut(
		"playPauseNext",
		"next",
		keyboardShortcutsLocal,
	);

	const withShortcut = (label: string, shortcut: string | undefined) =>
		shortcut === undefined
			? label
			: fill(copy.playPauseNext.withShortcut, { label, shortcut });
	const playPauseTitle = withShortcut(
		paused ? titlePlay : titlePause,
		formattedShortcutPlayPause,
	);

	return (
		<Cluster>
			<IconButton
				icon={paused ? "play" : "pause"}
				label={playPauseTitle}
				disabled={disabled === true}
				reason={copy.playPauseNext.gameOver}
				onClick={paused ? onPlay : onPause}
			/>
			<IconButton
				icon="step"
				label={withShortcut(titleNext, formattedShortcutNext)}
				disabled={disabled === true || !paused}
				reason={
					disabled ? copy.playPauseNext.gameOver : copy.playPauseNext.pauseFirst
				}
				onClick={onNext}
			/>
			{fastForwards ? (
				<Menu
					label={copy.playPauseNext.fastForward}
					trigger={copy.playPauseNext.fastForward}
					disabled={disabled || !paused || fastForwards.length === 0}
					items={fastForwards.map((item, i) => ({
						id: String(i),
						icon: "fastForward",
						label: withShortcut(
							item.label,
							item.keyboardShortcut &&
								formatKeyboardShortcut(
									"playPauseNext",
									item.keyboardShortcut,
									keyboardShortcutsLocal,
								),
						),
						onSelect: item.onClick,
					}))}
				/>
			) : null}
		</Cluster>
	);
};
