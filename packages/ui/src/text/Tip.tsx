import { fill, uiStrings } from "../host.ts";
import { useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon.tsx";
import { useOverlayRoot } from "../layout/overlayRoot.ts";

// Tables scroll inside overflow containers and panels are size containers, which would capture a fixed element, so the tooltip lives on the body and is fixed to the viewport
const EDGE = 150;

type Pos = { x: number; y: number };

const place = (el: Element): Pos => {
	const r = el.getBoundingClientRect();
	const x = Math.min(
		Math.max(r.left + r.width / 2, EDGE),
		window.innerWidth - EDGE,
	);
	return { x, y: r.top };
};

const useTip = () => {
	const id = useId();
	const [pos, setPos] = useState<Pos | undefined>();
	const show = (e: { currentTarget: Element }) =>
		setPos(place(e.currentTarget));
	const hide = () => setPos(undefined);
	const handlers = {
		"aria-describedby": id,
		onMouseEnter: show,
		onMouseLeave: hide,
		onFocus: show,
		onBlur: hide,
	};
	return { id, pos, handlers };
};

type BubbleProps = {
	id: string;
	pos: Pos | undefined;
	text: ReactNode;
};

const Bubble = ({ id, pos, text }: BubbleProps) => {
	const root = useOverlayRoot();
	return createPortal(
		<span
			role="tooltip"
			id={id}
			className={pos ? "ds-tip ds-tip-on" : "ds-tip"}
			style={pos ? { left: pos.x, top: pos.y } : undefined}
		>
			{text}
		</span>,
		root,
	);
};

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
