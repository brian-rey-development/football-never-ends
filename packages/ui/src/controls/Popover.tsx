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

type Placement = Pick<CSSProperties, "top" | "bottom" | "left" | "right">;

// Fixed to the viewport so a panel or table that scrolls never clips it. It opens upward when there is no room below, and keeps inside the window sideways
const placeBelow = (anchor: HTMLElement, panel: HTMLElement): Placement => {
	const rect = anchor.getBoundingClientRect();
	const roomBelow = window.innerHeight - rect.bottom - GAP - VIEWPORT_MARGIN;
	const left = Math.max(
		VIEWPORT_MARGIN,
		Math.min(
			rect.left,
			window.innerWidth - panel.offsetWidth - VIEWPORT_MARGIN,
		),
	);
	return panel.offsetHeight <= roomBelow || roomBelow >= rect.top
		? { top: rect.bottom + GAP, left }
		: { bottom: window.innerHeight - rect.top + GAP, left };
};

const useDismiss = (
	refs: RefObject<HTMLElement | null>[],
	open: boolean,
	close: () => void,
) => {
	useEffect(() => {
		if (!open) {
			return;
		}
		const onDown = (e: PointerEvent) => {
			if (!refs.some((ref) => ref.current?.contains(e.target as Node))) {
				close();
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				close();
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
	}, [refs, open, close]);
};

export type PopoverTriggerProps = {
	onClick: () => void;
	"aria-haspopup": "dialog";
	"aria-expanded": boolean;
	"aria-controls": string;
};

// A panel of content that opens beside the control that asked for it, such as a color picker, and closes on a click outside or Escape. The trigger is a render prop so any button can open it
export const Popover = ({
	trigger,
	children,
	onOpen,
}: {
	trigger: (props: PopoverTriggerProps) => ReactNode;
	children: ReactNode;
	onOpen?: () => void;
}) => {
	const id = useId();
	const root = useOverlayRoot();
	const [open, setOpen] = useState(false);
	const [style, setStyle] = useState<CSSProperties>();
	const anchorRef = useRef<HTMLSpanElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const refs = [anchorRef, panelRef];
	const close = useCallback(() => setOpen(false), []);
	useDismiss(refs, open, close);
	useLayoutEffect(() => {
		if (open && anchorRef.current && panelRef.current) {
			setStyle(placeBelow(anchorRef.current, panelRef.current));
		}
	}, [open]);
	return (
		<>
			<span className="ds-popover-anchor" ref={anchorRef}>
				{trigger({
					onClick: () => {
						if (!open) {
							onOpen?.();
						}
						setOpen(!open);
					},
					"aria-haspopup": "dialog",
					"aria-expanded": open,
					"aria-controls": id,
				})}
			</span>
			{open
				? createPortal(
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
					)
				: null}
		</>
	);
};
