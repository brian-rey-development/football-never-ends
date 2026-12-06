import {
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type ReactNode,
	type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useOverlayRoot } from "../layout/overlayRoot.ts";

const GAP = 4;
const VIEWPORT_MARGIN = 8;

type Placement = Pick<CSSProperties, "top" | "bottom" | "left">;

const insideWindow = (left: number, width: number) =>
	Math.max(
		VIEWPORT_MARGIN,
		Math.min(left, window.innerWidth - width - VIEWPORT_MARGIN),
	);

// Fixed to the viewport so a panel or table that scrolls never clips it. It opens upward when there is no room below, and keeps inside the window sideways
const placeBelow = (anchor: HTMLElement, panel: HTMLElement): Placement => {
	const rect = anchor.getBoundingClientRect();
	const left = insideWindow(rect.left, panel.offsetWidth);
	const roomBelow = window.innerHeight - rect.bottom - GAP - VIEWPORT_MARGIN;
	return panel.offsetHeight <= roomBelow || roomBelow >= rect.top
		? { top: rect.bottom + GAP, left }
		: { bottom: window.innerHeight - rect.top + GAP, left };
};

type Refs = RefObject<HTMLElement | null>[];

const useDocumentListener = (
	type: string,
	active: boolean,
	handler: (e: Event) => void,
) => {
	useEffect(() => {
		if (!active) {
			return;
		}
		document.addEventListener(type, handler);
		return () => document.removeEventListener(type, handler);
	}, [type, active, handler]);
};

const isOutside = (refs: Refs, target: EventTarget | null) =>
	target instanceof Node && !refs.some((ref) => ref.current?.contains(target));

const useDismiss = (refs: Refs, open: boolean, close: () => void) => {
	useDocumentListener(
		"pointerdown",
		open,
		(e) => isOutside(refs, e.target) && close(),
	);
	useDocumentListener(
		"keydown",
		open,
		(e) => e instanceof KeyboardEvent && e.key === "Escape" && close(),
	);
	useEffect(() => {
		window.addEventListener("resize", close);
		return () => window.removeEventListener("resize", close);
	}, [close]);
};

export type PopoverTriggerProps = {
	onClick: () => void;
	"aria-haspopup": "dialog";
	"aria-expanded": boolean;
	"aria-controls": string;
};

const usePlacement = (
	open: boolean,
	anchorRef: RefObject<HTMLElement | null>,
	panelRef: RefObject<HTMLElement | null>,
) => {
	const [style, setStyle] = useState<CSSProperties>();
	useLayoutEffect(() => {
		if (open && anchorRef.current && panelRef.current) {
			setStyle(placeBelow(anchorRef.current, panelRef.current));
		}
	}, [open, anchorRef, panelRef]);
	return style;
};

const usePopover = (onOpen: (() => void) | undefined) => {
	const id = useId();
	const [open, setOpen] = useState(false);
	const anchorRef = useRef<HTMLSpanElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const close = useCallback(() => setOpen(false), []);
	useDismiss([anchorRef, panelRef], open, close);
	const style = usePlacement(open, anchorRef, panelRef);
	const toggle = () => {
		if (!open) {
			onOpen?.();
		}
		setOpen(!open);
	};
	return { id, open, style, anchorRef, panelRef, toggle };
};

type PanelProps = {
	id: string;
	panelRef: RefObject<HTMLDivElement | null>;
	style: CSSProperties | undefined;
	children: ReactNode;
};

const PopoverPanel = ({ id, panelRef, style, children }: PanelProps) => {
	const root = useOverlayRoot();
	return createPortal(
		<div
			id={id}
			role="dialog"
			className="ds-popover"
			ref={panelRef}
			style={style}
		>
			{children}
		</div>,
		root,
	);
};

type PopoverProps = {
	trigger: (props: PopoverTriggerProps) => ReactNode;
	children: ReactNode;
	onOpen?: () => void;
};

// A panel of content that opens beside the control that asked for it, such as a color picker, and closes on a click outside or Escape. The trigger is a render prop so any button can open it
export const Popover = ({ trigger, children, onOpen }: PopoverProps) => {
	const { id, open, style, anchorRef, panelRef, toggle } = usePopover(onOpen);
	return (
		<>
			<span className="ds-popover-anchor" ref={anchorRef}>
				{trigger({
					onClick: toggle,
					"aria-haspopup": "dialog",
					"aria-expanded": open,
					"aria-controls": id,
				})}
			</span>
			{open ? (
				<PopoverPanel id={id} panelRef={panelRef} style={style}>
					{children}
				</PopoverPanel>
			) : null}
		</>
	);
};
