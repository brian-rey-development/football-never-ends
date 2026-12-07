import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseButton } from "./Dialog.tsx";
import { usePageAccent } from "./Layout.tsx";

type SideSheetProps = {
	open: boolean;
	onClose: () => void;
	label: string;
	// A small heading in the bar, such as "Prospect details", when the content does not open with its own
	title?: string;
	actions?: ReactNode;
	// The element that gets focus back when the sheet closes, usually the row that opened it
	returnFocus?: () => HTMLElement | null | undefined;
	children: ReactNode;
};

const useEscape = (open: boolean, close: () => void) => {
	useEffect(() => {
		if (!open) {
			return;
		}
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !event.defaultPrevented) {
				close();
			}
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [open, close]);
};

// Focus moves into the sheet once when it opens, and not again when its content follows a new selection, so a keyboard user keeps their place in the list
const useFocusOnOpen = (open: boolean) => {
	const ref = useRef<HTMLElement>(null);
	useEffect(() => {
		if (open) {
			ref.current?.focus({ preventScroll: true });
		}
	}, [open]);
	return ref;
};

const SheetBar = ({
	title,
	actions,
	onClose,
}: Pick<SideSheetProps, "title" | "actions" | "onClose">) => (
	<div className="ds-sidesheet-bar">
		{title ? <h2 className="ds-sidesheet-title">{title}</h2> : null}
		{actions}
		<CloseButton onClose={onClose} className="ds-sidesheet-close" />
	</div>
);

// Quick inspection beside the work: docked to the right edge at the viewport's full height, with no backdrop, so the list behind it stays readable and clickable. It wears the page's team accent, and on a wide screen the page narrows by its width so no column hides under it. Choosing another row changes the content without closing it, Escape or the close button closes it, and focus goes back to the row. The page behind keeps its filters, scroll and selection
export const SideSheet = ({
	open,
	onClose,
	label,
	title,
	actions,
	returnFocus,
	children,
}: SideSheetProps) => {
	const close = () => {
		onClose();
		returnFocus?.()?.focus();
	};
	useEscape(open, close);
	const focusRef = useFocusOnOpen(open);
	const accent = usePageAccent();
	if (!open) {
		return null;
	}
	return createPortal(
		<section
			ref={focusRef}
			role="dialog"
			aria-label={label}
			tabIndex={-1}
			className="ds-sidesheet ds-accent"
			style={accent}
		>
			<SheetBar title={title} actions={actions} onClose={close} />
			<div className="ds-sidesheet-body">{children}</div>
		</section>,
		document.body,
	);
};
