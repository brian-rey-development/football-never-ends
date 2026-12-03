import { clamp } from "@fne/kernel";
import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "../text/Icon.tsx";
import type { MenuItem } from "../controls/Menu.tsx";
import { useOverlayRoot } from "../layout/overlayRoot.ts";

export type PointAnchor = { x: number; y: number };

type Props = {
	label: string;
	items: MenuItem[];
	anchor: PointAnchor;
	onClose: (restoreFocus: boolean) => void;
};

const GAP = 10;
const VIEWPORT_MARGIN = 8;
const STEP: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

const place = (anchor: PointAnchor, list: HTMLElement): CSSProperties => {
	const roomBelow = window.innerHeight - anchor.y - GAP - VIEWPORT_MARGIN;
	const below = list.offsetHeight <= roomBelow;
	const maxLeft = window.innerWidth - list.offsetWidth - VIEWPORT_MARGIN;
	return {
		top: below ? anchor.y + GAP : anchor.y - GAP - list.offsetHeight,
		left: clamp(anchor.x - list.offsetWidth / 2, VIEWPORT_MARGIN, maxLeft),
	};
};

const entries = (list: HTMLElement | null) => [
	...(list?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []),
];

const useDismiss = (
	listRef: { current: HTMLElement | null },
	onClose: Props["onClose"],
) => {
	useEffect(() => {
		const onDown = (e: PointerEvent) => {
			if (!listRef.current?.contains(e.target as Node)) {
				onClose(false);
			}
		};
		const dismiss = () => onClose(false);
		document.addEventListener("pointerdown", onDown);
		window.addEventListener("scroll", dismiss, true);
		window.addEventListener("resize", dismiss);
		return () => {
			document.removeEventListener("pointerdown", onDown);
			window.removeEventListener("scroll", dismiss, true);
			window.removeEventListener("resize", dismiss);
		};
	}, [listRef, onClose]);
};

const onKeys = (
	e: KeyboardEvent<HTMLElement>,
	list: HTMLElement | null,
	onClose: Props["onClose"],
) => {
	if (e.key === "Escape" || e.key === "Tab") {
		e.preventDefault();
		onClose(true);
		return;
	}
	const step = STEP[e.key];
	if (step === undefined) {
		return;
	}
	e.preventDefault();
	const items = entries(list);
	const index = items.indexOf(document.activeElement as HTMLElement);
	items[(index + step + items.length) % items.length]?.focus();
};

// The design system menu opens from its own button, so a dot gets the same list drawn at the dot. It is fixed to the viewport, so a panel that clips or scrolls never cuts it
export const PointMenu = ({ label, items, anchor, onClose }: Props) => {
	const listRef = useRef<HTMLDivElement>(null);
	const root = useOverlayRoot();
	const [style, setStyle] = useState<CSSProperties>();
	useDismiss(listRef, onClose);
	useLayoutEffect(() => {
		if (listRef.current) {
			setStyle(place(anchor, listRef.current));
		}
	}, [anchor]);
	useEffect(() => {
		if (style) {
			entries(listRef.current)[0]?.focus({ preventScroll: true });
		}
	}, [style]);
	return createPortal(
		<div
			className="ds-menu-list"
			role="menu"
			tabIndex={-1}
			aria-label={label}
			ref={listRef}
			style={style ?? { visibility: "hidden" }}
			onKeyDown={(e) => onKeys(e, listRef.current, onClose)}
		>
			{items.map((item) => (
				<a
					key={item.id}
					role="menuitem"
					className="ds-menu-item"
					href={item.href}
					onClick={() => onClose(false)}
				>
					<Icon name={item.icon} />
					{item.label}
				</a>
			))}
		</div>,
		root,
	);
};
