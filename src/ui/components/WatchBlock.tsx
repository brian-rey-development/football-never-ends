import clsx from "clsx";
import { Button, type ButtonVariant } from "@fne/ui";
import { memo, useEffect, useState, type SyntheticEvent } from "react";
import { toWorker } from "../util/toWorker.ts";
import { crossTabEmitter } from "../util/crossTabEmitter.ts";
import { useLocal } from "../util/local.ts";
import { copy } from "../copy.ts";

type Props = {
	pid: number;

	// Render a text button ("Watch" / "Watching") with the flag inside, for pages where a bare flag icon is unclear
	labeled?: boolean;
	variant?: ButtonVariant;
} & (
	| {
			// Do we want to make this controlled or not? Similar to defaultValue vs value in React, except "uncontrolled" means it's actually controlled by crossTabEmitter. Because of crossTabEmitter onChange is not required (since some reaction to state change will happen automatically) but it is required if you want this to work in exhibition games or if you want to respond a tick faster than waiting for crossTabEmitter.
			defaultWatch?: undefined;
			watch: number;
			onChange?: (watch: number) => void;
	  }
	| {
			defaultWatch: number;
			watch?: undefined;
			onChange?: undefined;
	  }
);

export const Flag = ({
	className,
	watch,
	onClick,
	title,
}: {
	className?: string;
	watch?: number | undefined;
	onClick?: (event: SyntheticEvent) => void;
	title?: string;
}) => {
	const flagClassName = clsx(
		"glyphicon glyphicon-flag watch",
		watch !== undefined && watch > 0 ? `watch-active-${watch}` : undefined,
		className,
	);

	if (onClick) {
		return (
			<button
				type="button"
				className={clsx("icon-button", flagClassName)}
				onClick={onClick}
				title={title}
				aria-label={title}
			/>
		);
	}

	return <span className={flagClassName} title={title} />;
};

export const WatchBlock = memo(
	({
		defaultWatch,
		labeled,
		onChange,
		pid,
		variant = "quiet",
		watch,
	}: Props) => {
		const { numWatchColors } = useLocal(["numWatchColors"]);

		const [localWatch, setLocalWatch] = useState(defaultWatch ?? 0);
		const actualWatch = watch ?? localWatch;

		const handleClick = async (event: SyntheticEvent) => {
			event.preventDefault();
			const newWatch = (actualWatch + 1) % (numWatchColors + 1);

			// Update locally first, both for responsiveness and so it works in exhibition games
			setLocalWatch(newWatch);
			if (onChange) {
				onChange(newWatch);
			}

			await toWorker("main", "updatePlayerWatch", { pid, watch: newWatch });
		};

		useEffect(() => {
			if (defaultWatch !== undefined) {
				// Need to listen for bulk action updates
				const unbind = crossTabEmitter.on("updateWatch", (watchByPid) => {
					const newWatch = watchByPid[pid];
					if (newWatch !== undefined) {
						setLocalWatch(newWatch);
					}
				});
				return unbind;
			}
		}, [defaultWatch, pid]);

		const title =
			actualWatch !== undefined && actualWatch > 0
				? numWatchColors > 1
					? copy.watchBlock.cycle
					: copy.watchBlock.remove
				: copy.watchBlock.add;

		if (labeled) {
			return (
				<Button
					variant={variant}
					onClick={handleClick}
					title={title}
					aria-pressed={actualWatch > 0}
				>
					<Flag watch={actualWatch} />
					{actualWatch > 0 ? copy.watchBlock.watching : copy.watchBlock.watch}
				</Button>
			);
		}

		return <Flag onClick={handleClick} title={title} watch={actualWatch} />;
	},
);
