import { fill, uiStrings } from "../host.ts";
import { useId, useRef, useState, type ReactNode } from "react";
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

type TipOptions = {
	anchorOf?: (el: Element) => Element;
	onShow?: () => void;
};

type SetPos = (pos: Pos | undefined) => void;

const useReveal = ({ anchorOf, onShow }: TipOptions, setPos: SetPos) => {
	const visible = useRef(false);
	const show = (e: { currentTarget: Element }) => {
		if (!visible.current) {
			visible.current = true;
			onShow?.();
		}
		setPos(place(anchorOf ? anchorOf(e.currentTarget) : e.currentTarget));
	};
	const hide = () => {
		visible.current = false;
		setPos(undefined);
	};
	return { show, hide };
};

const useTip = (options: TipOptions = {}) => {
	const id = useId();
	const [pos, setPos] = useState<Pos | undefined>();
	const { show, hide } = useReveal(options, setPos);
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
