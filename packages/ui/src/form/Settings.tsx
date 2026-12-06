import clsx from "clsx";
import { useState, type ReactNode } from "react";
import { Icon, type IconName } from "../text/Icon.tsx";
import { TextButton } from "../controls/Controls.tsx";

// A group nav beside one sheet of settings, collapsing to one column on a narrow page
export const SettingsLayout = ({ children }: { children: ReactNode }) => (
	<div className="ds-settings-layout">{children}</div>
);

export type SideNavItem<T extends string> = {
	id: T;
	label: string;
	icon: IconName;
	// What sits at the item's end, such as a count
	end: ReactNode;
};

type SideNavProps<T extends string> = {
	label: string;
	// A search field above the list
	search?: ReactNode;
	items: SideNavItem<T>[];
	selected: T | undefined;
	onSelect: (id: T) => void;
	// Controls under the list, set apart by a hairline
	children?: ReactNode;
};

type SideNavButtonProps<T extends string> = {
	item: SideNavItem<T>;
	selected: boolean;
	onSelect: (id: T) => void;
};

const SideNavButton = <T extends string>(props: SideNavButtonProps<T>) => (
	<li>
		<button
			type="button"
			className="ds-settings-navitem"
			aria-current={props.selected ? "page" : undefined}
			onClick={() => props.onSelect(props.item.id)}
		>
			<Icon name={props.item.icon} />
			<span className="ds-settings-navname">{props.item.label}</span>
			{props.item.end}
		</button>
	</li>
);

const SideNavList = <T extends string>({
	items,
	selected,
	onSelect,
}: Pick<SideNavProps<T>, "items" | "selected" | "onSelect">) => (
	<ul className="ds-settings-navlist">
		{items.map((item) => (
			<SideNavButton
				key={item.id}
				item={item}
				selected={item.id === selected}
				onSelect={onSelect}
			/>
		))}
	</ul>
);

// The groups of a long form, one open at a time. Sticks beside the sheet while it scrolls
export const SideNav = <T extends string>({
	label,
	search,
	children,
	...list
}: SideNavProps<T>) => (
	<nav className="ds-settings-nav" aria-label={label}>
		{search}
		<SideNavList {...list} />
		{children}
	</nav>
);

// Controls under the list of a SideNav
export const SideNavFooter = ({ children }: { children: ReactNode }) => (
	<div className="ds-settings-navfoot">{children}</div>
);

export const SettingList = ({ children }: { children: ReactNode }) => (
	<ul className="ds-settings-list">{children}</ul>
);

type SettingItemProps = {
	name: ReactNode;
	htmlFor: string;
	notes?: ReactNode;
	wide?: boolean;
	locked?: boolean;
	children: ReactNode;
};

const settingClass = ({
	locked,
	wide,
}: Pick<SettingItemProps, "locked" | "wide">) =>
	clsx("ds-setting", locked && "ds-setting-locked", wide && "ds-setting-wide");

// One setting: its name and explanation on the left, its control on the shared right edge. A wide control takes the whole row under the name, and a locked one reads as unavailable
export const SettingItem = (props: SettingItemProps) => (
	<li className={settingClass(props)}>
		<div className="ds-setting-text">
			<label htmlFor={props.htmlFor}>{props.name}</label>
			{props.notes}
		</div>
		<div className="ds-setting-control">{props.children}</div>
	</li>
);

// A setting made of several rules, listed as sub-rows on the same columns as the settings around it
export const SubSettings = ({ children }: { children: ReactNode }) => (
	<ul className="ds-subsettings">{children}</ul>
);

export const SubSetting = ({
	label,
	htmlFor,
	children,
}: {
	label: string;
	htmlFor: string;
	children: ReactNode;
}) => (
	<li className="ds-subsetting">
		<label htmlFor={htmlFor}>{label}</label>
		<div className="ds-setting-control">{children}</div>
	</li>
);

// Controls side by side on one setting row, such as a menu and the field a custom value goes in
export const ControlRow = ({ children }: { children: ReactNode }) => (
	<div className="ds-setting-pair">{children}</div>
);

// The value a slider is at, kept at a fixed width so the slider does not shift while dragging
export const ControlFigure = ({ children }: { children: ReactNode }) => (
	<span className="ds-setting-figure">{children}</span>
);

// An editor with its own layout, such as a table of rows, taking the full width of the setting row
export const ControlBlock = ({ children }: { children: ReactNode }) => (
	<div className="ds-setting-legacy">{children}</div>
);

type DisclosureProps = {
	closedLabel: string;
	openLabel: string;
	children: ReactNode;
};

// A text button that shows a longer explanation under it, for help that most visits do not need
export const Disclosure = (props: DisclosureProps) => {
	const [open, setOpen] = useState(false);
	return (
		<>
			<TextButton
				className="ds-setting-more"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				{open ? props.openLabel : props.closedLabel}
			</TextButton>
			{open ? (
				<div className="ds-setting-help ds-sub">{props.children}</div>
			) : null}
		</>
	);
};

// Sticks to the bottom of the form, so saving is always one click away however far down the user is. The status tells what saving would do
export const SaveBar = ({
	status,
	children,
}: {
	status: ReactNode | undefined;
	children: ReactNode;
}) => (
	<div className="ds-savebar">
		<span className="ds-savebar-status" role="status">
			{status}
		</span>
		{children}
	</div>
);
