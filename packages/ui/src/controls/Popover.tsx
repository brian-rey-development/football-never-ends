import {
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type ReactNode,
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

const useOpenPopover = () => {
	const [open, setOpen] = useState(false);
	const [style, setStyle] = useState<CSSProperties>();
	const triggerRef = useRef<HTMLButtonElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const close = useCallback(() => setOpen(false), []);
	useLayoutEffect(() => {
		const [trigger, content] = [triggerRef.current, contentRef.current];
		setStyle(open && trigger && content ? place(trigger, content) : undefined);
	}, [open]);
	useEffect(() => {
		if (!open) {
			return;
		}
		const onDown = (event: PointerEvent) => {
			const target = event.target as Node;
			if (
				!triggerRef.current?.contains(target) &&
				!contentRef.current?.contains(target)
			) {
				close();
			}
		};
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				close();
				triggerRef.current?.focus();
			}
		};
		document.addEventListener("pointerdown", onDown);
		document.addEventListener("keydown", onKey);
		window.addEventListener("resize", close);
		return () => {
			document.removeEventListener("pointerdown", onDown);
			document.removeEventListener("keydown", onKey);
			window.removeEventListener("resize", close);
		};
	}, [open, close]);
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

// A small panel opened by a click and closed by a click elsewhere or Escape, for help or a short list that a page would not otherwise have room for. Hover tips explain terms, while this holds text the user reads on purpose
export const Popover = ({ label, trigger, title, children }: PopoverProps) => {
	const { open, setOpen, style, triggerRef, contentRef } = useOpenPopover();
	const id = useId();
	const root = useOverlayRoot();
	return (
		<>
			<button
				type="button"
				ref={triggerRef}
				className={trigger ? "ds-link" : "ds-help"}
				aria-label={trigger ? undefined : label}
				aria-expanded={open}
				aria-controls={open ? id : undefined}
				onClick={() => setOpen(!open)}
			>
				{trigger ?? <Icon name="info" />}
			</button>
			{open
				? createPortal(
						<div
							id={id}
							ref={contentRef}
							role="dialog"
							aria-label={label}
							className="ds-popover"
							style={style ?? { visibility: "hidden" }}
						>
							{title ? <h3 className="ds-popover-title">{title}</h3> : null}
							{children}
						</div>,
						root,
					)
				: null}
		</>
	);
};
