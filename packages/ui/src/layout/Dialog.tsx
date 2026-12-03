import { uiStrings } from "../host.ts";
import {
	createContext,
	useContext,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
	type MouseEvent,
	type SyntheticEvent,
	type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "../text/Icon.tsx";
import { OverlayRootContext } from "./overlayRoot.ts";

const FOCUSABLE =
	'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

// The native dialog opens in a layout effect and the content mounts only after it is open, so a ref callback or an effect that focuses a field works, and a closed dialog holds no state
const useShowModal = (open: boolean) => {
	const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
	const [shown, setShown] = useState(false);
	useLayoutEffect(() => {
		if (!dialog) {
			return;
		}
		if (open && !dialog.open) {
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
		setShown(open);
	}, [dialog, open]);
	return { dialog, setDialog, shown };
};

// The native dialog has no light dismiss, so a click that lands on the dialog itself, outside its content, is a click on the backdrop. A drag that starts in a field and ends on the backdrop also clicks the dialog, so the press has to start there too
const useBackdropDismiss = (onClose: () => void, enabled: boolean) => {
	const pressedBackdrop = useRef(false);
	return {
		onMouseDown: (event: MouseEvent<HTMLDialogElement>) => {
			pressedBackdrop.current = event.target === event.currentTarget;
		},
		onClick: (event: MouseEvent<HTMLDialogElement>) => {
			if (
				enabled &&
				pressedBackdrop.current &&
				event.target === event.currentTarget
			) {
				onClose();
			}
		},
	};
};

const CloseButton = ({
	onClose,
	className,
}: {
	onClose: () => void;
	className: string;
}) => (
	<button type="button" className={className} onClick={onClose}>
		<Icon name="close" label={uiStrings().dialog.close} />
	</button>
);

// Focus starts on the first control of the content, and on the close button only when the content has none. A caller that focuses its own control on mount, in the content or the footer, keeps it
const DialogBody = ({ children }: { children: ReactNode }) => {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const body = ref.current;
		const active = document.activeElement;
		const focusIsSettled =
			body?.closest("dialog")?.contains(active) &&
			!active?.classList.contains("ds-dialog-close");
		if (body && !focusIsSettled) {
			body.querySelector<HTMLElement>(FOCUSABLE)?.focus();
		}
	}, []);
	return (
		<div ref={ref} className="ds-dialog-body">
			{children}
		</div>
	);
};

const FooterContext = createContext<HTMLElement | null>(null);

// Actions rendered by a component deep inside the dialog's content, such as one editor among several that share a dialog, still land in the footer under the scrolling body
export const DialogFooter = ({ children }: { children: ReactNode }) => {
	const footer = useContext(FooterContext);
	return footer ? createPortal(children, footer) : null;
};

export type DialogSize = "sm" | "md" | "lg" | "xl";

type DialogProps = {
	open: boolean;
	onClose: () => void;
	size?: DialogSize;
	// Escape, a click on the backdrop and the close button all call onClose. A dialog that must finish its work first sets this to false
	dismissible?: boolean;
	// Actions, pinned under the scrolling content
	footer?: ReactNode;
	// The content draws its own header and spacing, so the body has no padding and no close button floats over it. Escape and the backdrop still close
	bare?: boolean;
	children: ReactNode;
} & (
	| { title: ReactNode; label?: undefined }
	| { label: string; title?: undefined }
);

const Header = ({
	id,
	title,
	closeButton,
}: {
	id: string;
	title: ReactNode;
	closeButton: ReactNode;
}) => (
	<header className="ds-dialog-head">
		<h2 id={id} className="ds-dialog-title">
			{title}
		</h2>
		{closeButton}
	</header>
);

// Escape asks to cancel, which a handler can refuse, but the browser does not let a second Escape in a row be refused, so it closes the native dialog anyway. A native close that React did not ask for is either the request to close, for a dismissible dialog, or is undone, so a dialog that must finish its work stays open
const useNativeDismiss = ({
	open,
	onClose,
	dismissible,
}: {
	open: boolean;
	onClose: () => void;
	dismissible: boolean;
}) => ({
	onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
		event.preventDefault();
		if (dismissible) {
			onClose();
		}
	},
	onClose: (event: SyntheticEvent<HTMLDialogElement>) => {
		if (!open) {
			return;
		}
		if (dismissible) {
			onClose();
		} else {
			event.currentTarget.showModal();
		}
	},
});

const DialogClose = ({
	hasTitle,
	dismissible,
	bare,
	onClose,
}: {
	hasTitle: boolean;
	dismissible: boolean;
	bare: boolean;
	onClose: () => void;
}) =>
	dismissible && !bare ? (
		<CloseButton
			onClose={onClose}
			className={
				hasTitle ? "ds-dialog-close" : "ds-dialog-close ds-dialog-close-float"
			}
		/>
	) : null;

type DialogInnerProps = DialogProps & { titleId: string; shown: boolean };

const DialogHead = ({
	title,
	titleId,
	closeButton,
}: {
	title: ReactNode | undefined;
	titleId: string;
	closeButton: ReactNode;
}) =>
	title === undefined ? (
		closeButton
	) : (
		<Header id={titleId} title={title} closeButton={closeButton} />
	);

const DialogInner = ({
	onClose,
	dismissible = true,
	footer,
	bare = false,
	title,
	titleId,
	shown,
	children,
}: DialogInnerProps) => {
	const [footerEl, setFooterEl] = useState<HTMLElement | null>(null);
	const closeButton = (
		<DialogClose
			hasTitle={title !== undefined}
			dismissible={dismissible}
			bare={bare}
			onClose={onClose}
		/>
	);
	return (
		<>
			<FooterContext value={footerEl}>
				<DialogHead title={title} titleId={titleId} closeButton={closeButton} />
				{shown ? <DialogBody>{children}</DialogBody> : null}
			</FooterContext>
			<footer ref={setFooterEl} className="ds-dialog-footer">
				{shown ? footer : null}
			</footer>
		</>
	);
};

const dialogAttributes = (props: DialogProps, titleId: string) => ({
	className: `ds-dialog ds-dialog-${props.size ?? "md"}${props.bare ? " ds-dialog-bare" : ""}`,
	"aria-modal": true,
	"aria-label": props.label,
	"aria-labelledby": props.title === undefined ? undefined : titleId,
});

// A modal on the native dialog element, so focus trapping, the return of focus to the opener and the backdrop come from the browser. It renders under the body, so a colored header that opens it cannot restyle its buttons. A title adds a header, and without one label names the dialog for assistive technology
export const Dialog = (props: DialogProps) => {
	const { open, onClose, dismissible = true } = props;
	const titleId = useId();
	const { dialog, setDialog, shown } = useShowModal(open);
	const nativeDismiss = useNativeDismiss({ open, onClose, dismissible });
	const backdrop = useBackdropDismiss(onClose, dismissible);
	return createPortal(
		<dialog
			ref={setDialog}
			{...dialogAttributes(props, titleId)}
			{...nativeDismiss}
			{...backdrop}
		>
			<OverlayRootContext value={dialog}>
				<DialogInner {...props} titleId={titleId} shown={shown} />
			</OverlayRootContext>
		</dialog>,
		document.body,
	);
};

const SheetBar = ({
	actions,
	onClose,
}: {
	actions: ReactNode;
	onClose: () => void;
}) => (
	<div className="ds-sidesheet-bar">
		{actions}
		<CloseButton onClose={onClose} className="ds-sidesheet-close" />
	</div>
);

type SideSheetProps = {
	open: boolean;
	onClose: () => void;
	label: string;
	actions?: ReactNode;
	children: ReactNode;
};

// Detail docked to the right edge over the page, so a full-width table keeps its columns and one row opens in depth. actions sit in the top bar beside the close button
export const SideSheet = ({
	open,
	onClose,
	label,
	actions,
	children,
}: SideSheetProps) => {
	const { dialog, setDialog, shown } = useShowModal(open);
	const nativeDismiss = useNativeDismiss({ open, onClose, dismissible: true });
	const backdrop = useBackdropDismiss(onClose, true);
	return createPortal(
		<dialog
			ref={setDialog}
			className="ds-sidesheet"
			aria-label={label}
			{...nativeDismiss}
			{...backdrop}
		>
			<OverlayRootContext value={dialog}>
				<SheetBar actions={actions} onClose={onClose} />
				{shown ? <div className="ds-sidesheet-body">{children}</div> : null}
			</OverlayRootContext>
		</dialog>,
		document.body,
	);
};
