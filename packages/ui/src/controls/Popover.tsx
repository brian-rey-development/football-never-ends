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
import { Icon } from "../text/Icon.tsx";
import { useOverlayRoot } from "../layout/overlayRoot.ts";

const GAP = 6;
const VIEWPORT_MARGIN = 8;

// Drawn in a portal with fixed coordinates, so a panel or table that clips never cuts it. It opens below the trigger, or above when there is no room
const place = (trigger: HTMLElement, content: HTMLElement): CSSProperties => {
	const rect = trigger.getBoundingClientRect();
	const maxLeft = window.innerWidth - content.offsetWidth - VIEWPORT_MARGIN;
	const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, maxLeft));
	const roomBelow = window.innerHeight - rect.bottom - GAP - VIEWPORT_MARGIN;
	return content.offsetHeight <= roomBelow || roomBelow >= rect.top
		? { left, top: rect.bottom + GAP }
		: { left, bottom: window.innerHeight - rect.top + GAP };
};

type Refs = RefObject<HTMLElement | null>[];

const outsidePress =
	(refs: Refs, close: () => void) => (event: PointerEvent) => {
		if (!refs.some((ref) => ref.current?.contains(event.target as Node))) {
			close();
		}
	};

const escapeKey =
	(close: () => void, returnFocus: () => void) => (event: KeyboardEvent) => {
		if (event.key === "Escape") {
			event.preventDefault();
			close();
			returnFocus();
		}
	};

const subscribe = (
	onDown: (event: PointerEvent) => void,
	onKey: (event: KeyboardEvent) => void,
	onResize: () => void,
) => {
	document.addEventListener("pointerdown", onDown);
	document.addEventListener("keydown", onKey);
	window.addEventListener("resize", onResize);
	return () => {
		document.removeEventListener("pointerdown", onDown);
		document.removeEventListener("keydown", onKey);
		window.removeEventListener("resize", onResize);
	};
};

const useDismiss = (
	open: boolean,
	close: () => void,
	refs: Refs,
	returnFocus: () => void,
) => {
	useEffect(
		() =>
			open
				? subscribe(
						outsidePress(refs, close),
						escapeKey(close, returnFocus),
						close,
					)
				: undefined,
		[open, close, refs, returnFocus],
	);
};

const useOpenPopover = () => {
	const [open, setOpen] = useState(false);
	const [style, setStyle] = useState<CSSProperties>();
	const triggerRef = useRef<HTMLButtonElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const [refs] = useState(() => [triggerRef, contentRef]);
	const close = useCallback(() => setOpen(false), []);
	const returnFocus = useCallback(() => triggerRef.current?.focus(), []);
	useLayoutEffect(() => {
		const [trigger, content] = [triggerRef.current, contentRef.current];
		setStyle(open && trigger && content ? place(trigger, content) : undefined);
	}, [open]);
	useDismiss(open, close, refs, returnFocus);
	return { open, setOpen, style, triggerRef, contentRef };
};

type PopoverProps = {
	// Names the trigger for screen readers when it is an icon
	label: string;
	// The words of the trigger. Without them the trigger is a question mark that opens help
	trigger?: ReactNode;
	title?: ReactNode;
	children: ReactNode;
};

type PanelProps = {
	id: string;
	label: string;
	title: ReactNode;
	panelRef: RefObject<HTMLDivElement | null>;
	style: CSSProperties | undefined;
	children: ReactNode;
};

const PopoverPanel = (props: PanelProps) => (
	<div
		id={props.id}
		ref={props.panelRef}
		role="dialog"
		aria-label={props.label}
		className="ds-popover"
		style={props.style ?? { visibility: "hidden" }}
	>
		{props.title ? <h3 className="ds-popover-title">{props.title}</h3> : null}
		{props.children}
	</div>
);

type TriggerProps = {
	id: string;
	label: string;
	open: boolean;
	words: ReactNode;
	triggerRef: RefObject<HTMLButtonElement | null>;
	onToggle: () => void;
};

const PopoverTrigger = (props: TriggerProps) => (
	<button
		type="button"
		ref={props.triggerRef}
		className={props.words ? "ds-link" : "ds-help"}
		aria-label={props.words ? undefined : props.label}
		aria-expanded={props.open}
		aria-controls={props.open ? props.id : undefined}
		onClick={props.onToggle}
	>
		{props.words ?? <Icon name="info" />}
	</button>
);

type PortalProps = Omit<PanelProps, "panelRef" | "style"> & {
	pop: ReturnType<typeof useOpenPopover>;
};

const PopoverPortal = ({ pop, ...panel }: PortalProps) => {
	const root = useOverlayRoot();
	return pop.open
		? createPortal(
				<PopoverPanel {...panel} panelRef={pop.contentRef} style={pop.style} />,
				root,
			)
		: null;
};

// A small panel opened by a click and closed by a click elsewhere or Escape, for help or a short list that a page would not otherwise have room for. Hover tips explain terms, while this holds text the user reads on purpose
export const Popover = ({ label, trigger, title, children }: PopoverProps) => {
	const pop = useOpenPopover();
	const id = useId();
	return (
		<>
			<PopoverTrigger
				id={id}
				label={label}
				open={pop.open}
				words={trigger}
				triggerRef={pop.triggerRef}
				onToggle={() => pop.setOpen(!pop.open)}
			/>
			<PopoverPortal pop={pop} id={id} label={label} title={title}>
				{children}
			</PopoverPortal>
		</>
	);
};
