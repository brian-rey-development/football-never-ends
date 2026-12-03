import { fill, uiNavigate, uiStrings } from "../host.ts";
import {
	useState,
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
} from "react";
import {
	Frame,
	ChartTooltip,
	XAxis,
	YGrid,
	padDomain,
	type ChartTip,
	type Plot,
	RefLine,
} from "./Chart.tsx";
import type { MenuItem } from "../controls/Menu.tsx";
import { PointMenu, type PointAnchor } from "./PointMenu.tsx";
import { linear, niceDomain, ticks, type Domain } from "./scale.ts";

export type ScatterPoint = {
	id: number;
	name: string;
	// The team the dot stands for, shown beside the name on hover
	abbrev?: string;
	x: number;
	y: number;
	mine: boolean;
	subject: boolean;
	// Opens the team or player the dot stands for
	href?: string;
	// A short name drawn beside the dot when every dot is labeled, such as a team abbreviation
	tag?: string;
	// Replaces the formatted x in the tooltip, for a dot placed at the middle of a scouted range
	xText?: string;
};

type Axis = {
	label: string;
	format: (v: number) => string;
	median: number;
	invert?: boolean;
};

type Props = {
	points: ScatterPoint[];
	x: Axis;
	y: Axis;
	region?: string;
	height: number;
	label: string;
	labelAll?: boolean;
	// Actions a click on a dot opens in a menu, so a dot with none keeps linking to its href
	menu?: (p: ScatterPoint) => MenuItem[];
	// Headroom above the plot, so a chart beside this one can start at the same height
	top?: number;
};

type OpenMenu = {
	point: ScatterPoint;
	anchor: PointAnchor;
	opener: SVGElement | null;
};

const DOMAIN_PAD = 0.04;
const MARGIN = { top: 16, right: 16, bottom: 46, left: 56 };
const FOCUS_RING = 11;
const R_OTHER = 3.5;
const R_MINE = 4.5;
const R_SUBJECT = 6.5;
const PICK_RADIUS = 12;
const TAG_GAP = 7;

const Tag = ({ p, cx, cy }: { p: ScatterPoint; cx: number; cy: number }) => (
	<text
		className={p.subject ? "ds-em" : "ds-tick"}
		x={cx + TAG_GAP}
		y={cy}
		dy="0.32em"
	>
		{p.tag}
	</text>
);

const Linked = ({
	href,
	children,
}: {
	href: string | undefined;
	children: ReactNode;
}) => (href ? <a href={href}>{children}</a> : <>{children}</>);

const Dot = ({ p, cx, cy }: { p: ScatterPoint; cx: number; cy: number }) => {
	if (p.subject) {
		return (
			<circle
				cx={cx}
				cy={cy}
				r={R_SUBJECT}
				fill="var(--accent)"
				stroke="var(--surface)"
				strokeWidth={2}
			/>
		);
	}
	if (p.mine) {
		return (
			<circle
				cx={cx}
				cy={cy}
				r={R_MINE}
				fill="var(--surface)"
				stroke="var(--ink-2)"
				strokeWidth={2}
			/>
		);
	}
	return <circle cx={cx} cy={cy} r={R_OTHER} fill="var(--mark-grey)" />;
};

const drawOrder = (p: ScatterPoint) => (p.subject ? 2 : p.mine ? 1 : 0);

const ascending = (dom: Domain): Domain =>
	dom[0] <= dom[1] ? dom : [dom[1], dom[0]];

const domainOf = (values: number[], invert: boolean | undefined): Domain => {
	const dom = padDomain(niceDomain(values), DOMAIN_PAD);
	return invert ? [dom[1], dom[0]] : dom;
};

// The shaded corner is where both axes are better than the median, which is always the top left once axes are oriented
const Region = ({ x, y, text }: { x: number; y: number; text: string }) => (
	<g>
		<rect
			width={Math.max(0, x)}
			height={Math.max(0, y)}
			fill="var(--accent-soft)"
		/>
		<text className="ds-label" x={8} y={16}>
			{text}
		</text>
	</g>
);

type Hit = { point: ScatterPoint; cx: number; cy: number };

// Ties go to the later hit, which is the dot drawn on top
const nearestHit = (hits: Hit[], px: number, py: number): Hit | undefined =>
	hits.reduce<{ hit?: Hit; dist: number }>(
		(best, hit) => {
			const dist = (hit.cx - px) ** 2 + (hit.cy - py) ** 2;
			return dist <= best.dist ? { hit, dist } : best;
		},
		{ dist: PICK_RADIUS ** 2 },
	).hit;

const cursorHit = (event: MouseEvent<SVGRectElement>, hits: Hit[]) => {
	const box = event.currentTarget.getBoundingClientRect();
	return nearestHit(hits, event.clientX - box.left, event.clientY - box.top);
};

type PickLayerProps = {
	hits: Hit[];
	width: number;
	height: number;
	pickable: boolean;
	onHover: (hit: Hit | undefined) => void;
	onActivate: (event: MouseEvent<SVGRectElement>, hit: Hit | undefined) => void;
};

// One transparent layer picks the dot nearest the cursor, so overlapping dots never depend on which was drawn last, and its radius is the hit area, wider than any dot. The dots stay real links or buttons for the keyboard
const PickLayer = ({
	hits,
	width,
	height,
	pickable,
	onHover,
	onActivate,
}: PickLayerProps) => (
	<rect
		width={width}
		height={height}
		fill="transparent"
		className={pickable ? "ds-pickable" : undefined}
		onMouseMove={(event) => onHover(cursorHit(event, hits))}
		onMouseLeave={() => onHover(undefined)}
		onClick={(event) => onActivate(event, cursorHit(event, hits))}
		onAuxClick={(event) => onActivate(event, cursorHit(event, hits))}
	/>
);

const MIDDLE_BUTTON = 1;

// The layer sits over the links, so it keeps their new-tab gestures
const openHit = (event: MouseEvent, href: string | undefined) => {
	if (!href) {
		return;
	}
	const newTab =
		event.metaKey || event.ctrlKey || event.button === MIDDLE_BUTTON;
	if (newTab) {
		window.open(href, "_blank", "noopener");
	} else {
		uiNavigate(href);
	}
};

const OPEN_KEYS = new Set(["Enter", " "]);

type ActionDotProps = {
	p: ScatterPoint;
	cx: number;
	cy: number;
	labelAll: boolean | undefined;
	onOpen: (element: SVGElement) => void;
	onShow: (shown: boolean) => void;
};

// A dot with a menu is a button for the keyboard, since the mouse is served by the pick layer above it
const ActionDot = ({ p, cx, cy, labelAll, onOpen, onShow }: ActionDotProps) => (
	<g
		className="viz-dot"
		tabIndex={0}
		role="button"
		aria-haspopup="menu"
		aria-label={fill(uiStrings().scatter.dotMenu, { name: p.name })}
		onKeyDown={(e: KeyboardEvent<SVGGElement>) => {
			if (OPEN_KEYS.has(e.key)) {
				e.preventDefault();
				onOpen(e.currentTarget);
			}
		}}
		onFocus={() => onShow(true)}
		onBlur={() => onShow(false)}
	>
		<circle className="viz-dot-focus" cx={cx} cy={cy} r={FOCUS_RING} />
		<Dot p={p} cx={cx} cy={cy} />
		{labelAll && p.tag ? <Tag p={p} cx={cx} cy={cy} /> : null}
	</g>
);

const centerOf = (element: SVGElement): PointAnchor => {
	const box = element.getBoundingClientRect();
	return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

const nameOf = (p: ScatterPoint) =>
	p.abbrev
		? fill(uiStrings().scatter.dotName, { name: p.name, team: p.abbrev })
		: p.name;

const tipFor = (p: ScatterPoint, x: Axis, y: Axis) => (
	<>
		<b>{nameOf(p)}</b>
		{x.label} {p.xText ?? x.format(p.x)}
		<br />
		{y.label} {y.format(p.y)}
	</>
);

const Axes = ({
	plot,
	x,
	y,
	xDom,
	yDom,
	xAxis,
	yAxis,
}: {
	plot: Plot;
	x: (v: number) => number;
	y: (v: number) => number;
	xDom: Domain;
	yDom: Domain;
	xAxis: Axis;
	yAxis: Axis;
}) => (
	<>
		<YGrid
			values={ticks(ascending(yDom), 4)}
			y={y}
			width={plot.inner.width}
			format={yAxis.format}
		/>
		<XAxis
			values={ticks(ascending(xDom), 5)}
			x={x}
			height={plot.inner.height}
			width={plot.inner.width}
			format={xAxis.format}
		/>
		<RefLine x1={x(xAxis.median)} y2={plot.inner.height} />
		<RefLine y1={y(yAxis.median)} x2={plot.inner.width} />
		<text
			className="ds-label"
			x={plot.inner.width / 2}
			y={plot.inner.height + 40}
			textAnchor="middle"
		>
			{xAxis.label}
		</text>
		<text
			className="ds-label"
			transform={`translate(${-44},${plot.inner.height / 2}) rotate(-90)`}
			textAnchor="middle"
		>
			{yAxis.label}
		</text>
	</>
);

type Hover = { tip: ChartTip; point: ScatterPoint };

type ScatterModel = {
	xAxis: Axis;
	yAxis: Axis;
	xDom: Domain;
	yDom: Domain;
	sorted: ScatterPoint[];
	subject: ScatterPoint | undefined;
};

type Interaction = {
	hover: Hover | undefined;
	setHover: (hover: Hover | undefined) => void;
	open: OpenMenu | undefined;
	setOpen: (open: OpenMenu | undefined) => void;
	closeMenu: (restoreFocus: boolean) => void;
	actionsOf: (p: ScatterPoint) => MenuItem[];
};

type ScatterLayersProps = {
	plot: Plot;
	model: ScatterModel;
	interaction: Interaction;
	region: string | undefined;
	labelAll: boolean | undefined;
	margin: typeof MARGIN;
};

const makeShow =
	(
		setHover: (hover: Hover | undefined) => void,
		margin: typeof MARGIN,
		xAxis: Axis,
		yAxis: Axis,
	) =>
	(hit: Hit | undefined) =>
		setHover(
			hit && {
				point: hit.point,
				tip: {
					left: hit.cx + margin.left,
					top: hit.cy + margin.top,
					content: tipFor(hit.point, xAxis, yAxis),
				},
			},
		);

const makeActivate =
	(
		actionsOf: (p: ScatterPoint) => MenuItem[],
		setOpen: (open: OpenMenu | undefined) => void,
	) =>
	(event: MouseEvent<SVGRectElement>, hit: Hit | undefined) => {
		if (!hit) {
			return;
		}
		if (actionsOf(hit.point).length === 0) {
			openHit(event, hit.point.href);
		} else if (event.type === "click") {
			const box = event.currentTarget.getBoundingClientRect();
			setOpen({
				point: hit.point,
				anchor: { x: box.left + hit.cx, y: box.top + hit.cy },
				opener: null,
			});
		}
	};

type DotsProps = {
	hits: Hit[];
	labelAll: boolean | undefined;
	actionsOf: (p: ScatterPoint) => MenuItem[];
	show: (hit: Hit | undefined) => void;
	setOpen: (open: OpenMenu | undefined) => void;
};

const Dots = ({ hits, labelAll, actionsOf, show, setOpen }: DotsProps) =>
	hits.map((hit) => {
		const { point: p, cx, cy } = hit;
		return actionsOf(p).length > 0 ? (
			<ActionDot
				key={p.id}
				p={p}
				cx={cx}
				cy={cy}
				labelAll={labelAll}
				onShow={(shown) => show(shown ? hit : undefined)}
				onOpen={(element) =>
					setOpen({
						point: p,
						anchor: centerOf(element),
						opener: element,
					})
				}
			/>
		) : (
			<Linked key={p.id} href={p.href}>
				<Dot p={p} cx={cx} cy={cy} />
				{labelAll && p.tag ? <Tag p={p} cx={cx} cy={cy} /> : null}
			</Linked>
		);
	});

const buildHits = (
	sorted: ScatterPoint[],
	x: (v: number) => number,
	y: (v: number) => number,
): Hit[] =>
	sorted.map((point) => ({
		point,
		cx: x(point.x),
		cy: y(point.y),
	}));

const SubjectLabel = ({
	subject,
	x,
	y,
}: {
	subject: ScatterPoint;
	x: (v: number) => number;
	y: (v: number) => number;
}) => (
	<text
		className="ds-em"
		x={x(subject.x)}
		y={y(subject.y) - 12}
		textAnchor="middle"
	>
		{subject.name}
	</text>
);

const OpenPointMenu = ({
	open,
	items,
	onClose,
}: {
	open: OpenMenu;
	items: MenuItem[];
	onClose: (restoreFocus: boolean) => void;
}) => (
	<PointMenu
		label={fill(uiStrings().scatter.dotMenu, { name: open.point.name })}
		items={items}
		anchor={open.anchor}
		onClose={onClose}
	/>
);

const Backdrop = ({
	plot,
	model,
	region,
	x,
	y,
}: {
	plot: Plot;
	model: ScatterModel;
	region: string | undefined;
	x: (v: number) => number;
	y: (v: number) => number;
}) => (
	<>
		{region ? (
			<Region
				x={x(model.xAxis.median)}
				y={y(model.yAxis.median)}
				text={region}
			/>
		) : null}
		<Axes
			plot={plot}
			x={x}
			y={y}
			xDom={model.xDom}
			yDom={model.yDom}
			xAxis={model.xAxis}
			yAxis={model.yAxis}
		/>
	</>
);

const ScatterLayers = ({
	plot,
	model,
	interaction,
	region,
	labelAll,
	margin,
}: ScatterLayersProps) => {
	const { xAxis, yAxis, xDom, yDom, sorted, subject } = model;
	const { hover, setHover, open, setOpen, closeMenu, actionsOf } = interaction;
	const x = linear(xDom, [0, plot.inner.width]);
	const y = linear(yDom, [plot.inner.height, 0]);
	const hits = buildHits(sorted, x, y);
	const show = makeShow(setHover, margin, xAxis, yAxis);
	return (
		<>
			<Backdrop plot={plot} model={model} region={region} x={x} y={y} />
			<Dots
				hits={hits}
				labelAll={labelAll}
				actionsOf={actionsOf}
				show={show}
				setOpen={setOpen}
			/>
			{subject && !labelAll ? (
				<SubjectLabel subject={subject} x={x} y={y} />
			) : null}
			<PickLayer
				hits={hits}
				width={plot.inner.width}
				height={plot.inner.height}
				pickable={
					hover !== undefined &&
					(actionsOf(hover.point).length > 0 || !!hover.point.href)
				}
				onHover={show}
				onActivate={makeActivate(actionsOf, setOpen)}
			/>
			{open ? (
				<OpenPointMenu
					open={open}
					items={actionsOf(open.point)}
					onClose={closeMenu}
				/>
			) : null}
		</>
	);
};

const buildModel = (
	points: ScatterPoint[],
	xAxis: Axis,
	yAxis: Axis,
): ScatterModel => ({
	xAxis,
	yAxis,
	xDom: domainOf(
		points.map((p) => p.x),
		xAxis.invert,
	),
	yDom: domainOf(
		points.map((p) => p.y),
		yAxis.invert,
	),
	sorted: points.toSorted((a, b) => drawOrder(a) - drawOrder(b)),
	subject: points.find((p) => p.subject),
});

export const Scatter = ({
	points,
	x: xAxis,
	y: yAxis,
	region,
	height,
	label,
	labelAll,
	menu,
	top = MARGIN.top,
}: Props) => {
	const [hover, setHover] = useState<Hover>();
	const [open, setOpen] = useState<OpenMenu>();
	const margin = { ...MARGIN, top };
	const model = buildModel(points, xAxis, yAxis);
	const actionsOf = (p: ScatterPoint) => menu?.(p) ?? [];
	const closeMenu = (restoreFocus: boolean) => {
		if (restoreFocus) {
			open?.opener?.focus();
		}
		setOpen(undefined);
	};
	const interaction = { hover, setHover, open, setOpen, closeMenu, actionsOf };
	return (
		<Frame
			height={height}
			label={label}
			margin={margin}
			overlay={<ChartTooltip tip={open ? undefined : hover?.tip} />}
		>
			{(plot) => (
				<ScatterLayers
					plot={plot}
					model={model}
					interaction={interaction}
					region={region}
					labelAll={labelAll}
					margin={margin}
				/>
			)}
		</Frame>
	);
};
