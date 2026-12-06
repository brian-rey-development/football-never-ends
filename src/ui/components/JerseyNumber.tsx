import { useRef } from "react";
import { Tooltip } from "@fne/ui";
import { DEFAULT_TEAM_COLORS } from "../../common/constants.ts";
import { onEnterOrSpace } from "../util/onEnterOrSpace.ts";

const RETIRED_BORDER = "4px double #ffc107";
const JERSEY_WIDTH = 55;
const JERSEY_HEIGHT = 50;

const getValidTeamColors = (t?: { colors: unknown }) => {
	const colors: [string, string, string] = [...DEFAULT_TEAM_COLORS];
	if (t && t.colors && Array.isArray(t.colors)) {
		for (let i = 0; i < 3; i++) {
			if (typeof t.colors[i] === "string") {
				colors[i] = t.colors[i];
			}
		}
	}
	return colors;
};

export const JerseyNumber = ({
	className,
	number,
	onClick,
	extraText,
	start,
	end,
	t,
	retired,
}: {
	className?: string;
	number: string;
	onClick?: () => void;
	extraText?: string;
	start: number;
	end: number;
	t?: {
		colors: [string, string, string];
		name: string;
		region: string;
	};
	retired?: boolean;
}) => {
	const colors = getValidTeamColors(t);

	let text = "";
	if (t) {
		text = `${t.region} ${t.name}, `;
	}

	if (start === end) {
		text += start;
	} else {
		text += `${start}-${end}`;
	}

	if (retired) {
		text += ` (retired${extraText ? `, ${extraText}` : ""})`;
	} else if (extraText) {
		text += ` (${extraText})`;
	}

	const border = retired ? RETIRED_BORDER : `2px solid ${colors[2]}`;

	let fontSize = 32;
	const numDigits = number.length;
	if (numDigits === 3) {
		fontSize = 26;
	} else if (numDigits === 4) {
		fontSize = 20;
	} else if (numDigits > 4) {
		fontSize = 17;
	}

	// On mobile, we show the tooltip on tap, because there is no way to hover like on desktop. This means any onClick action (like toggling retirement) should happen only on subsequent taps, while it's already open from the first tap. That gets handled with onShow, which fires before the click that follows the tap, and gives us a chance to set preventNextClick.
	const preventNextClick = useRef(false);

	return (
		<Tooltip
			tip={text}
			onShow={
				window.mobile
					? () => {
							preventNextClick.current = true;
						}
					: undefined
			}
		>
			<div
				className={className}
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					width: JERSEY_WIDTH,
					height: JERSEY_HEIGHT,
					border,
					backgroundColor: colors[0],
					color: colors[1],
					cursor: onClick ? "pointer" : undefined,
					fontSize,
				}}
				role={onClick ? "button" : undefined}
				tabIndex={onClick ? 0 : undefined}
				onClick={
					onClick
						? () => {
								if (preventNextClick.current) {
									preventNextClick.current = false;
								} else {
									onClick();
								}
							}
						: undefined
				}
				onKeyDown={onClick ? onEnterOrSpace(onClick) : undefined}
			>
				{number}
			</div>
		</Tooltip>
	);
};
