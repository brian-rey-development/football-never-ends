import {
	Children,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type ReactNode,
} from "react";
import clsx from "clsx";
import { useScrollMemory } from "../state/viewState.ts";
import { EntityHeader, type EntityBrand } from "../identity/EntityHeader.tsx";
import { Page } from "./Layout.tsx";
import { PageHeader } from "./PageHeader.tsx";
import { Panel } from "./Panel.tsx";
import type { PairRows } from "../text/Pairs.tsx";

// The compact header every archetype opens with: the title, the one state that limits the page, labeled facts, the selectors and actions, and tabs under it
export type LayoutHeader = {
	title: string;
	context?: ReactNode;
	media?: ReactNode;
	meta?: ReactNode;
	facts?: PairRows;
	actions?: ReactNode;
	tabs?: ReactNode;
	accent?: CSSProperties;
};

const Shell = ({
	header,
	kind,
	children,
}: {
	header: LayoutHeader;
	kind: string;
	children: ReactNode;
}) => {
	const { tabs, accent, ...head } = header;
	useScrollMemory("page");
	return (
		<Page accent={accent}>
			<div className="ds-layout" data-archetype={kind}>
				<PageHeader {...head} />
				{tabs}
				{children}
			</div>
		</Page>
	);
};

// Overview: understand a domain. Three or four key figures, then a wide panel beside a narrow one, then any further rows
export const OverviewLayout = ({
	header,
	figures,
	main,
	side,
	children,
}: {
	header: LayoutHeader;
	figures: ReactNode;
	main: ReactNode;
	side: ReactNode;
	children?: ReactNode;
}) => (
	<Shell header={header} kind="overview">
		<div className="ds-figures">
			{Children.map(figures, (figure) => (
				<div className="ds-figure">{figure}</div>
			))}
		</div>
		<div className="ds-split-main">
			<div className="ds-layout-main">{main}</div>
			<div className="ds-layout-side">{side}</div>
		</div>
		{children}
	</Shell>
);

// Explorer: find and compare entities. The filters stay pinned under the top bar while the one full-width list scrolls, so they are always in reach
export const ExplorerLayout = ({
	header,
	filters,
	children,
}: {
	header: LayoutHeader;
	filters?: ReactNode;
	children: ReactNode;
}) => (
	<Shell header={header} kind="explorer">
		{filters ? <div className="ds-explorer-filters">{filters}</div> : null}
		{children}
	</Shell>
);

// The panes fill the window under their own top edge, measured, so a header of any height leaves them the rest. Fonts arriving late or a strip that grows push the edge down, so it is measured again then
const useFillViewport = () => {
	const ref = useRef<HTMLDivElement>(null);
	const [top, setTop] = useState(0);
	useLayoutEffect(() => {
		const el = ref.current;
		const measure = () => {
			if (el) {
				setTop(el.getBoundingClientRect().top + window.scrollY);
			}
		};
		measure();
		void document.fonts.ready.then(measure);
		const observer = new ResizeObserver(measure);
		if (el?.parentElement) {
			observer.observe(el.parentElement);
		}
		window.addEventListener("resize", measure);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, []);
	const style: CSSProperties = {
		height: `calc(100dvh - ${top}px - var(--space-4))`,
	};
	return { ref, style };
};

// Workspace: continuous work on two lists. The panes take the window's remaining height and each scrolls on its own, so a long list never sets the page's height. The primary pane is the wider one
export const WorkspaceLayout = ({
	header,
	strip,
	primary,
	secondary,
	even,
}: {
	header: LayoutHeader;
	strip?: ReactNode;
	primary: ReactNode;
	secondary: ReactNode;
	// Two sides of equal standing, such as the two teams of a trade, get equal widths
	even?: boolean;
}) => {
	const { tabs, accent, ...head } = header;
	const fill = useFillViewport();
	return (
		<Page accent={accent}>
			<div className="ds-layout" data-archetype="workspace">
				<PageHeader {...head} />
				{tabs}
				{strip ? <div className="ds-workspace-strip">{strip}</div> : null}
				<div
					ref={fill.ref}
					className="ds-panes"
					data-split={even ? "even" : undefined}
					style={fill.style}
				>
					{primary}
					{secondary}
				</div>
			</div>
		</Page>
	);
};

type PaneProps = {
	media?: ReactNode;
	title: string;
	sub?: string;
	actions?: ReactNode;
	toolbar?: ReactNode;
	footer?: ReactNode;
	children: ReactNode;
};

// One pane of a workspace: its title and filters stay put, its rows scroll under them, and its pager sits at the foot. The scroll position survives leaving the route
export const WorkspacePane = ({
	media,
	title,
	sub,
	actions,
	toolbar,
	footer,
	children,
}: PaneProps) => {
	const body = useRef<HTMLDivElement>(null);
	useScrollMemory(`pane:${title}`, body);
	return (
		<Panel media={media} title={title} sub={sub} actions={actions} flush>
			{toolbar ? <div className="ds-pane-toolbar">{toolbar}</div> : null}
			<div ref={body} className="ds-pane-body">
				{children}
			</div>
			{footer ? <div className="ds-pane-foot">{footer}</div> : null}
		</Panel>
	);
};

export type ProfileIdentity = {
	media?: ReactNode;
	context?: ReactNode;
	name: string;
	facts?: PairRows;
	// What the entity band shows beyond the facts: the team's colors behind it, a note under the facts and the figures that sum the entity up
	brand?: EntityBrand;
	extra?: ReactNode;
	summary?: ReactNode;
	actions?: ReactNode;
	tabs?: ReactNode;
};

const ProfileBody = ({ side, main }: { side: ReactNode; main: ReactNode }) =>
	side ? (
		<div className="ds-split-side">
			<div className="ds-layout-side">{side}</div>
			<div className="ds-layout-main">{main}</div>
		</div>
	) : (
		<div className="ds-layout-main">{main}</div>
	);

// Entity profile: understand one player, coach, team or program. The identity band is the page's header, then a narrow panel of who and what beside a wide panel of how well
export const ProfileLayout = ({
	identity,
	accent,
	side,
	main,
	children,
}: {
	identity: ProfileIdentity;
	accent?: CSSProperties;
	// A tab with nothing to say about who the entity is leaves the side out, and the main panel takes the full width
	side?: ReactNode;
	main: ReactNode;
	children?: ReactNode;
}) => {
	useScrollMemory("page");
	const { name, ...entity } = identity;
	return (
		<Page accent={accent}>
			<div className="ds-layout" data-archetype="profile">
				<EntityHeader title={name} {...entity} />
				<ProfileBody side={side} main={main} />
				{children}
			</div>
		</Page>
	);
};

// Analytics: analyze a trend. The controls that pick the measure, the chart across the full width, then the table of the same numbers under it
export const AnalyticsLayout = ({
	header,
	controls,
	chart,
	children,
}: {
	header: LayoutHeader;
	controls?: ReactNode;
	chart: ReactNode;
	children: ReactNode;
}) => (
	<Shell header={header} kind="analytics">
		{controls ? <div className="ds-explorer-filters">{controls}</div> : null}
		{chart}
		{children}
	</Shell>
);

type Steps = { labels: readonly string[]; current: number };

const StepList = ({ labels, current }: Steps) => (
	<ol className="ds-steps">
		{labels.map((label, i) => (
			<li
				key={label}
				className={clsx(
					i === current && "ds-step-now",
					i < current && "ds-step-done",
				)}
				aria-current={i === current ? "step" : undefined}
			>
				{label}
			</li>
		))}
	</ol>
);

// Decision flow: make one decision, step by step when it has steps. One centered panel holds the form, and its primary action sits at the bottom right, last in reading order. A page whose actions sit beside their content, such as a list of independent actions, leaves actions out. A form that brings its own surfaces, such as a nav beside a sheet, sets wide, so it fills the page width with no panel around it
export const DecisionFlowLayout = ({
	header,
	title,
	steps,
	actions,
	wide,
	children,
}: {
	header: LayoutHeader;
	title?: string;
	steps?: Steps;
	actions?: ReactNode;
	wide?: boolean;
	children: ReactNode;
}) => (
	<Shell header={header} kind="decisionFlow">
		{wide ? (
			<div className="ds-flow-wide">{children}</div>
		) : (
			<div className="ds-flow">
				<Panel title={title}>
					{steps ? <StepList {...steps} /> : null}
					{children}
					{actions ? <div className="ds-flow-actions">{actions}</div> : null}
				</Panel>
			</div>
		)}
	</Shell>
);
