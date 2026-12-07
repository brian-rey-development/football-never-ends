import { uiGuardsEnabled } from "../host.ts";
import clsx from "clsx";
import {
	Children,
	createContext,
	use,
	type CSSProperties,
	type ReactNode,
	type Ref,
} from "react";
import { usePageBackground } from "./usePageBackground.ts";

export type Span = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 12;

// Literal class names, so PurgeCSS finds every span in the bundle
const SPAN_CLASS: Record<Span, string> = {
	3: "ds-span-3",
	4: "ds-span-4",
	5: "ds-span-5",
	6: "ds-span-6",
	7: "ds-span-7",
	8: "ds-span-8",
	9: "ds-span-9",
	12: "ds-span-12",
};

export const spanClass = (span: Span | undefined) =>
	span === undefined ? undefined : SPAN_CLASS[span];

export type Gap = "xs" | "sm" | "md" | "lg";

const STACK_GAP: Record<Gap, string> = {
	xs: "ds-stack ds-gap-xs",
	sm: "ds-stack ds-gap-sm",
	md: "ds-stack ds-gap-md",
	lg: "ds-stack ds-gap-lg",
};

const CLUSTER_GAP: Record<Gap, string> = {
	xs: "ds-cluster ds-gap-xs",
	sm: "ds-cluster ds-gap-sm",
	md: "ds-cluster ds-gap-md",
	lg: "ds-cluster ds-gap-lg",
};

const AccentContext = createContext<CSSProperties | undefined>(undefined);

// A side sheet or dialog renders in a portal outside the page, so it reads the page's team accent from here to wear the same colour
export const usePageAccent = () => use(AccentContext);

// The shell already sets the view width, so a page only stacks its blocks and scopes the team accent
// Panels are white on a grey canvas, so the page owns that background and no screen can forget it
export const Page = ({
	accent,
	narrow,
	children,
}: {
	accent?: CSSProperties;
	narrow?: boolean;
	children: ReactNode;
}) => {
	usePageBackground();
	return (
		<div
			className={clsx("ds-page ds-accent", narrow && "ds-page-narrow")}
			style={accent}
		>
			<AccentContext value={accent}>{children}</AccentContext>
		</div>
	);
};

// Twelve columns with one gutter. Every block on a page sits in this grid, so edges line up across rows
export const Grid = ({
	children,
	ref,
}: {
	children: ReactNode;
	ref?: Ref<HTMLDivElement>;
}) => (
	<div className="ds-grid" ref={ref}>
		{children}
	</div>
);

// A grid cell holding several panels stacked, for a side column. Sticky keeps it in view beside a long table, such as an inspector
export const GridColumn = ({
	span,
	sticky,
	children,
}: {
	span?: Span;
	sticky?: boolean;
	children: ReactNode;
}) => (
	<div className={clsx("ds-column", spanClass(span), sticky && "ds-sticky")}>
		{children}
	</div>
);

// Vertical rhythm inside a panel. Spacing comes only from this scale, never from margins on the children
export const Stack = ({
	gap = "md",
	children,
}: {
	gap?: Gap;
	children: ReactNode;
}) => <div className={STACK_GAP[gap]}>{children}</div>;

// Two equal columns inside one surface, such as metric groups side by side. They stack on narrow screens. With flow the groups fill one column and then the other at an even height, so three groups of unequal length do not leave a hole beside the short one
export const Split = ({
	flow,
	children,
}: {
	flow?: boolean;
	children: ReactNode;
}) => (
	<div className={flow ? "ds-split-flow" : "ds-split-cols"}>{children}</div>
);

type ClusterProps = {
	gap?: Gap;
	spread?: boolean;
	nowrap?: boolean;
	children: ReactNode;
};

const clusterClass = ({ gap = "sm", spread, nowrap }: ClusterProps) =>
	clsx(
		CLUSTER_GAP[gap],
		spread && "ds-cluster-spread",
		nowrap && "ds-cluster-nowrap",
	);

// A wrapping row of controls, marks or tags. With nowrap the row keeps one line and its text wraps inside instead, for a name beside the icons that act on it
export const Cluster = (props: ClusterProps) => (
	<div className={clusterClass(props)}>{props.children}</div>
);

// One line of form controls where the first one takes the room the others leave, such as a player picker beside its season and a remove button
export const FieldRow = ({ children }: { children: ReactNode }) => (
	<div className="ds-field-row">{children}</div>
);

const SurfaceContext = createContext<string | undefined>(undefined);

// A surface inside another surface reads as a card in a card, which the design forbids. Development builds fail loudly so it never ships
export const useSurfaceGuard = (name: string) => {
	const parent = use(SurfaceContext);
	if (parent !== undefined && uiGuardsEnabled()) {
		throw new Error(
			`${name} cannot be placed inside ${parent}. Use Stack, SectionHeading or a separator inside one surface instead`,
		);
	}
};

export const Surface = ({
	name,
	children,
}: {
	name: string;
	children: ReactNode;
}) => <SurfaceContext value={name}>{children}</SurfaceContext>;

export type RowSplit = "full" | "primary" | "even" | "thirds";

const SPLIT_BY_COUNT: Record<number, RowSplit> = {
	1: "full",
	2: "primary",
	3: "thirds",
};

// A page of modules in rows, laid out by the width of the content rather than the window, since the sidebar takes a different share of every window. A module never owns its column: the row places it, so the same module can sit full width on one page and beside another on the next
export const Composition = ({ children }: { children: ReactNode }) => (
	<div className="ds-comp">{children}</div>
);

// One row of a Composition. With no split, the number of modules picks it: one runs full width, two split 7 to 5 with the first as the primary, three split in thirds. A module left out (null) gives its room to the others, and a row with none renders nothing. Every module is a size container, so it can change shape with the room the row gives it
export const CompositionRow = ({
	split,
	children,
}: {
	split?: RowSplit;
	children: ReactNode;
}) => {
	const modules = Children.toArray(children);
	if (modules.length === 0) {
		return null;
	}
	return (
		<div
			className="ds-comp-row"
			data-split={split ?? SPLIT_BY_COUNT[modules.length] ?? "thirds"}
		>
			{modules}
		</div>
	);
};
