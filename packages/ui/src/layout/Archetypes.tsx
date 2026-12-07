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
import { PaneContext } from "./paneContext.ts";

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

type ShellProps = { header: LayoutHeader; kind: string; children: ReactNode };

const Shell = ({ header, kind, children }: ShellProps) => {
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

// The rows an overview and a profile share under their header. A lead is a row of surfaces that belong on the canvas rather than in a panel, such as a game board. Main and side are the wide panel beside the narrow one, and a page with one of them gives it the whole width
type Body = {
	lead?: ReactNode;
	main?: ReactNode;
	side?: ReactNode;
};

const OverviewBody = ({ main, side }: Pick<Body, "main" | "side">) => {
	if (!main && !side) {
		return null;
	}
	return (
		<div className={clsx(main && side && "ds-split-main")}>
			{main ? <div className="ds-layout-main">{main}</div> : null}
			{side ? <div className="ds-layout-side">{side}</div> : null}
		</div>
	);
};

// Overview: understand a domain. Three or four key figures, then a wide panel beside a narrow one, then any further rows
export const OverviewLayout = ({
	header,
	figures,
	lead,
	main,
	side,
	children,
}: Body & {
	header: LayoutHeader;
	figures?: ReactNode;
	children?: ReactNode;
}) => (
	<Shell header={header} kind="overview">
		{figures ? (
			<div className="ds-figures">
				{Children.map(figures, (figure) => (
					<div className="ds-figure">{figure}</div>
				))}
			</div>
		) : null}
		{lead}
		<OverviewBody main={main} side={side} />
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
export const WorkspacePane = (props: PaneProps) => {
	const { media, title, sub, actions, toolbar, footer, children } = props;
	const body = useRef<HTMLDivElement>(null);
	useScrollMemory(`pane:${title}`, body);
	return (
		<Panel media={media} title={title} sub={sub} actions={actions} flush>
			{toolbar ? (
				<div className="ds-pane-toolbar">
					<PaneContext value>{toolbar}</PaneContext>
				</div>
			) : null}
			<div ref={body} className="ds-pane-body">
				{children}
			</div>
			{footer ? <div className="ds-pane-foot">{footer}</div> : null}
		</Panel>
	);
};

export type ProfileIdentity = {
	// A game's scoreboard. It takes the place of the identity block under a compact header, because a scoreboard is already a surface and cannot sit inside the identity band
	board?: ReactNode;
	media?: ReactNode;
	context?: ReactNode;
	name: string;
	facts?: PairRows;
	extra?: ReactNode;
	actions?: ReactNode;
	summary?: ReactNode;
	tabs?: ReactNode;
	brand?: EntityBrand;
};

const ProfileBody = ({ main, side }: Pick<Body, "main" | "side">) => (
	<div className={clsx(main && side && "ds-split-side")}>
		{side ? <div className="ds-layout-side">{side}</div> : null}
		{main ? <div className="ds-layout-main">{main}</div> : null}
	</div>
);

const IdentityBand = ({ identity }: { identity: ProfileIdentity }) => {
	const { name, board, ...entity } = identity;
	if (!board) {
		return <EntityHeader title={name} {...entity} />;
	}
	const { context, media, facts, actions, tabs } = entity;
	return (
		<>
			<PageHeader {...{ title: name, context, media, facts, actions }} />
			{board}
			{tabs}
		</>
	);
};

// Entity profile: understand one player, coach, team or program. The identity band is the page's header, then a narrow panel of who and what beside a wide panel of how well
export const ProfileLayout = ({
	identity,
	accent,
	lead,
	side,
	main,
	children,
}: Body & {
	identity: ProfileIdentity;
	accent?: CSSProperties;
	children?: ReactNode;
}) => {
	useScrollMemory("page");
	return (
		<Page accent={accent}>
			<div className="ds-layout" data-archetype="profile">
				<IdentityBand identity={identity} />
				{lead}
				<ProfileBody main={main} side={side} />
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
// The foot of a decision: its actions on one line at the bottom right, after the consequences they act on, with the primary last
export const FlowActions = ({ children }: { children: ReactNode }) => (
	<div className="ds-flow-actions">{children}</div>
);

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
					{actions ? <FlowActions>{actions}</FlowActions> : null}
				</Panel>
			</div>
		)}
	</Shell>
);
