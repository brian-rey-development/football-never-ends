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

const focusTrigger = (anchor: HTMLElement | null) =>
	anchor?.querySelector<HTMLElement>("button, a, [tabindex]")?.focus();

const usePlacement = (
	open: boolean,
	anchorRef: RefObject<HTMLElement | null>,
	contentRef: RefObject<HTMLElement | null>,
) => {
	const [style, setStyle] = useState<CSSProperties>();
	useLayoutEffect(() => {
		const [anchor, content] = [anchorRef.current, contentRef.current];
		setStyle(open && anchor && content ? place(anchor, content) : undefined);
	}, [open, anchorRef, contentRef]);
	return style;
};

const useOpenPopover = (onOpen: (() => void) | undefined) => {
	const [open, setOpen] = useState(false);
	const anchorRef = useRef<HTMLSpanElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const [refs] = useState(() => [anchorRef, contentRef]);
	const close = useCallback(() => setOpen(false), []);
	const returnFocus = useCallback(() => focusTrigger(anchorRef.current), []);
	const style = usePlacement(open, anchorRef, contentRef);
	useDismiss(open, close, refs, returnFocus);
	const toggle = () => {
		if (!open) {
			onOpen?.();
		}
		setOpen(!open);
	};
	return { open, toggle, style, anchorRef, contentRef };
};

export type PopoverTriggerProps = {
	onClick: () => void;
	"aria-haspopup": "dialog";
	"aria-expanded": boolean;
	"aria-controls": string | undefined;
};

type PopoverProps = {
	// Names the panel, and the trigger for screen readers when it is an icon
	label: string;
	// The words of the trigger, or a render function for any control of the caller's own, such as a color swatch. Without it the trigger is an icon that opens help
	trigger?: ReactNode | ((props: PopoverTriggerProps) => ReactNode);
	title?: ReactNode;
	onOpen?: () => void;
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
	label: string;
	trigger: PopoverProps["trigger"];
	props: PopoverTriggerProps;
};

const PopoverTrigger = ({ label, trigger, props }: TriggerProps) =>
	typeof trigger === "function" ? (
		trigger(props)
	) : (
		<button
			type="button"
			className={trigger ? "ds-link" : "ds-help"}
			aria-label={trigger ? undefined : label}
			{...props}
		>
			{trigger ?? <Icon name="info" />}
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

// A small panel opened by a click and closed by a click elsewhere or Escape, for help, a short list or a picker that a page would not otherwise have room for. Hover tips explain terms, while this holds what the user opens on purpose
const triggerPropsOf = (
	pop: ReturnType<typeof useOpenPopover>,
	id: string,
): PopoverTriggerProps => ({
	onClick: pop.toggle,
	"aria-haspopup": "dialog",
	"aria-expanded": pop.open,
	"aria-controls": pop.open ? id : undefined,
});

export const Popover = (props: PopoverProps) => {
	const pop = useOpenPopover(props.onOpen);
	const id = useId();
	return (
		<>
			<span className="ds-popover-anchor" ref={pop.anchorRef}>
				<PopoverTrigger
					label={props.label}
					trigger={props.trigger}
					props={triggerPropsOf(pop, id)}
				/>
			</span>
			<PopoverPortal pop={pop} id={id} label={props.label} title={props.title}>
				{props.children}
			</PopoverPortal>
		</>
	);
};
