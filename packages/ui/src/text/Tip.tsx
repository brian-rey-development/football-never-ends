import { fill, uiStrings } from "../host.ts";
import type { ReactNode } from "react";
import { Icon } from "./Icon.tsx";
import { Bubble, useTip } from "./bubble.tsx";

// A term with a definition: dotted underline, definition on hover or focus. Every explanation in the game goes through this or InfoTip
export const Tip = ({
	children,
	tip,
}: {
	children: ReactNode;
	tip: ReactNode;
}) => {
	const { id, pos, handlers } = useTip();
	return (
		<span className="ds-term">
			<button type="button" {...handlers}>
				{children}
			</button>
			<Bubble id={id} pos={pos} text={tip} />
		</span>
	);
};

// For a block whose title has no single term to underline, such as a chart that needs a reading key
export const InfoTip = ({ tip, label }: { tip: ReactNode; label: string }) => {
	const { id, pos, handlers } = useTip();
	return (
		<span className="ds-info">
			<button
				type="button"
				aria-label={fill(uiStrings().tip.about, { label })}
				{...handlers}
			>
				<Icon name="info" />
			</button>
			<Bubble id={id} pos={pos} text={tip} />
		</span>
	);
};

const firstChildOf = (el: Element) => el.firstElementChild ?? el;

// A tooltip around something that is not a term, such as a jersey or a swatch. It adds no button and no box of its own, so the child keeps its place in the layout, and onShow runs once each time the bubble opens
export const Tooltip = ({
	children,
	tip,
	onShow,
}: {
	children: ReactNode;
	tip: ReactNode;
	onShow?: () => void;
}) => {
	const { id, pos, handlers } = useTip({ anchorOf: firstChildOf, onShow });
	return (
		<span className="ds-tooltip" {...handlers}>
			{children}
			<Bubble id={id} pos={pos} text={tip} />
		</span>
	);
};
