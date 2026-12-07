import clsx from "clsx";
import {
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type KeyboardEvent,
	type ReactNode,
	type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "../text/Icon.tsx";
import { useOverlayRoot } from "../layout/overlayRoot.ts";

export type MenuItem = {
	id: string;
	label: string;
	onSelect?: () => void;
	href?: string;
	disabled?: boolean;
	title?: string;
	danger?: boolean;
	// Every action carries an icon, so a menu reads as a column of verbs at a glance
	icon: IconName;
	// A setting that stays on, such as keeping the depth chart sorted, shows a check at the end while it is on
	checked?: boolean;
	// The keys that pick the item without opening the menu, shown muted at the end of the row
	shortcut?: string;
};

const STEP: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

const itemsOf = (list: HTMLElement | null) =>
	list
		? [
				...list.querySelectorAll<HTMLElement>(
					":is([role=menuitem], [role=menuitemcheckbox]):not([aria-disabled=true])",
				),
			]
		: [];

const moveFocus = (e: KeyboardEvent<HTMLElement>, list: HTMLElement | null) => {
	const step = STEP[e.key];
	if (step === undefined) {
		return;
	}
	e.preventDefault();
	const items = itemsOf(list);
	const index = items.indexOf(document.activeElement as HTMLElement);
	items[(index + step + items.length) % items.length]?.focus();
};

// Closes on a click anywhere outside the button and the list, as every popover in the app does. Scrolling or resizing closes it too, since the list is fixed to where the button was
const useOutsideClose = (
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
		document.addEventListener("pointerdown", onDown);
		window.addEventListener("scroll", close, true);
		window.addEventListener("resize", close);
		return () => {
			document.removeEventListener("pointerdown", onDown);
			window.removeEventListener("scroll", close, true);
			window.removeEventListener("resize", close);
		};
	}, [refs, open, close]);
};

const GAP = 4;
const TRIGGER = "[aria-haspopup=menu]";
const VIEWPORT_MARGIN = 8;

// The list is drawn in a portal with fixed coordinates, so a table or panel that scrolls or clips never cuts it. It opens upward when there is no room below
const placeList = (button: HTMLElement, list: HTMLElement): CSSProperties => {
	const rect = button.getBoundingClientRect();
	const right = window.innerWidth - rect.right;
	const roomBelow = window.innerHeight - rect.bottom - GAP - VIEWPORT_MARGIN;
	return list.offsetHeight <= roomBelow || roomBelow >= rect.top
		? { top: rect.bottom + GAP, right }
		: { bottom: window.innerHeight - rect.top + GAP, right };
};

const EntryContent = ({ item }: { item: MenuItem }) => (
	<>
		<Icon name={item.icon} />
		{item.label}
		{item.shortcut === undefined ? null : (
			<span className="ds-menu-shortcut">{item.shortcut}</span>
		)}
		{item.checked ? (
			<span className="ds-menu-check">
				<Icon name="check" />
			</span>
		) : null}
	</>
);

const MenuEntry = ({ item, close }: { item: MenuItem; close: () => void }) => {
	const className = clsx("ds-menu-item", item.danger && "ds-menu-danger");
	const select = () => {
		close();
		item.onSelect?.();
	};
	return item.href && !item.disabled ? (
		<a role="menuitem" className={className} href={item.href} onClick={select}>
			<EntryContent item={item} />
		</a>
	) : (
		<button
			type="button"
			role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
			aria-checked={item.checked}
			className={className}
			aria-disabled={item.disabled || undefined}
			title={item.title}
			onClick={item.disabled ? undefined : select}
		>
			<EntryContent item={item} />
		</button>
	);
};

const MenuList = ({
	id,
	items,
	listRef,
	close,
	style,
}: {
	id: string;
	items: MenuItem[];
	listRef: RefObject<HTMLDivElement | null>;
	close: () => void;
	style: CSSProperties | undefined;
}) => {
	const safe = items.filter((item) => !item.danger);
	const danger = items.filter((item) => item.danger);
	return (
		<div
			className="ds-menu-list"
			role="menu"
			id={id}
			ref={listRef}
			style={style ?? { visibility: "hidden" }}
		>
			{safe.map((item) => (
				<MenuEntry key={item.id} item={item} close={close} />
			))}
			{danger.length > 0 && safe.length > 0 ? (
				<hr className="ds-menu-sep" />
			) : null}
			{danger.map((item) => (
				<MenuEntry key={item.id} item={item} close={close} />
			))}
		</div>
	);
};

const useMenu = () => {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const [refs] = useState(() => [ref, listRef]);
	const [style, setStyle] = useState<CSSProperties>();
	const close = useCallback(() => setOpen(false), []);
	useOutsideClose(refs, open, close);
	useLayoutEffect(() => {
		const button = ref.current?.querySelector<HTMLElement>(TRIGGER);
		setStyle(
			open && button && listRef.current
				? placeList(button, listRef.current)
				: undefined,
		);
	}, [open]);
	useEffect(() => {
		if (open && style) {
			itemsOf(listRef.current)[0]?.focus({ preventScroll: true });
		}
	}, [open, style]);
	const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
		if (e.key === "Escape" && open) {
			// Without this the browser also reads Escape as a request to close the dialog or sheet the menu sits in
			e.preventDefault();
			close();
			ref.current?.querySelector<HTMLElement>(TRIGGER)?.focus();
		}
		moveFocus(e, listRef.current);
	};
	return { open, setOpen, ref, listRef, close, onKeyDown, style };
};

const triggerClass = (trigger: string | undefined, face: boolean) => {
	if (face) {
		return "ds-menu-face";
	}
	return trigger ? "ds-btn ds-btn-secondary" : "ds-menu-button";
};

const MenuTrigger = ({
	label,
	trigger,
	face,
	disabled,
	open,
	controls,
	onToggle,
}: {
	label: string;
	trigger?: string;
	face?: ReactNode;
	disabled?: boolean;
	open: boolean;
	controls: string;
	onToggle: () => void;
}) => (
	<button
		type="button"
		className={triggerClass(trigger, face !== undefined)}
		aria-label={trigger || face !== undefined ? undefined : label}
		disabled={disabled}
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls={open ? controls : undefined}
		onClick={onToggle}
	>
		{face ?? null}
		{face !== undefined ? null : trigger ? (
			<>
				{trigger}
				<Icon name="chevronDown" />
			</>
		) : (
			<Icon name="more" />
		)}
	</button>
);

// Row actions behind one button, so a long list shows data instead of repeated buttons. Destructive items go last, after a separator. Clicks stay inside, so a selectable row under it is not selected
// Opens from a more icon by default. With trigger text it opens from a labeled button, for menus that are a page action rather than a row action. A face replaces the whole button content, for a menu that opens from what it switches, such as the user's team in the sidebar
export const Menu = ({
	label,
	items,
	trigger,
	face,
	disabled,
}: {
	label: string;
	items: MenuItem[];
	trigger?: string;
	face?: ReactNode;
	disabled?: boolean;
}) => {
	const menu = useMenu();
	const id = useId();
	return (
		<div
			className="ds-menu"
			role="presentation"
			ref={menu.ref}
			onKeyDown={menu.onKeyDown}
			onClick={(e) => e.stopPropagation()}
		>
			<MenuTrigger
				label={label}
				trigger={trigger}
				face={face}
				disabled={disabled}
				open={menu.open}
				controls={id}
				onToggle={() => menu.setOpen(!menu.open)}
			/>
			<OpenList id={id} items={items} menu={menu} />
		</div>
	);
};

type MenuState = ReturnType<typeof useMenu>;

type OpenListProps = { id: string; items: MenuItem[]; menu: MenuState };

const OpenList = ({ id, items, menu }: OpenListProps) => {
	const root = useOverlayRoot();
	const list = (
		<MenuList
			id={id}
			items={items}
			listRef={menu.listRef}
			close={menu.close}
			style={menu.style}
		/>
	);
	return menu.open ? createPortal(list, root) : null;
};

const SplitCaret = ({
	id,
	label,
	menu,
}: {
	id: string;
	label: string;
	menu: MenuState;
}) => (
	<button
		type="button"
		className="ds-splitbutton-caret"
		aria-label={label}
		aria-haspopup="menu"
		aria-expanded={menu.open}
		aria-controls={menu.open ? id : undefined}
		onClick={() => menu.setOpen(!menu.open)}
	/>
);

type SplitButtonProps = {
	children: ReactNode;
	title?: string;
	onClick: () => void;
	menuLabel: string;
	items: MenuItem[];
	tone?: "accent" | "alert";
};

const SplitMain = ({ title, onClick, children }: SplitButtonProps) => (
	<button
		type="button"
		className="ds-splitbutton-main"
		title={title}
		onClick={onClick}
	>
		{children}
	</button>
);

// One main action with its alternatives behind a caret, such as Continue and the other ways to play on. The alert tone warns that the action is not the usual one
export const SplitButton = (props: SplitButtonProps) => {
	const menu = useMenu();
	const id = useId();
	const tone = props.tone === "alert" && "ds-splitbutton-alert";
	return (
		<div
			className={clsx("ds-splitbutton", tone)}
			role="presentation"
			ref={menu.ref}
			onKeyDown={menu.onKeyDown}
		>
			<SplitMain {...props} />
			<SplitCaret id={id} label={props.menuLabel} menu={menu} />
			<OpenList id={id} items={props.items} menu={menu} />
		</div>
	);
};
