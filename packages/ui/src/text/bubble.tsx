import { useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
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

export const useTip = (options: TipOptions = {}) => {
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

export const Bubble = ({ id, pos, text }: BubbleProps) => {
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
