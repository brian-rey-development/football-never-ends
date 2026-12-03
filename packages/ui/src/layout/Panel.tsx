import { Text } from "../text/Text.tsx";
import clsx from "clsx";
import type { ReactNode } from "react";
import { Surface, spanClass, useSurfaceGuard, type Span } from "./Layout.tsx";
import { Tip } from "../text/Tip.tsx";

type PanelHeadProps = {
	// A team logo or a face beside the title, when the panel is about one team or one person
	media?: ReactNode;
	title?: string;
	// A short line under the title that says where the content comes from, instead of meta text floating at the far end
	sub?: string;
	tip?: ReactNode;
	meta?: ReactNode;
	actions?: ReactNode;
};

type PanelProps = PanelHeadProps & {
	span?: Span;
	flush?: boolean;
	className?: string;
	children: ReactNode;
};

const PanelTitle = ({ title, tip }: Pick<PanelHeadProps, "title" | "tip">) => (
	<h2 className="ds-panel-title">
		{title && tip ? <Tip tip={tip}>{title}</Tip> : title}
	</h2>
);

const Titles = ({ title, sub, tip }: PanelHeadProps) =>
	sub ? (
		<div className="ds-panel-titles">
			<PanelTitle title={title} tip={tip} />
			<Text tone="sub" as="p">
				{sub}
			</Text>
		</div>
	) : (
		<PanelTitle title={title} tip={tip} />
	);

const PanelHead = ({ media, meta, actions, ...titles }: PanelHeadProps) => (
	<header className="ds-panel-head">
		{media ? (
			<div className="ds-panel-ident">
				{media}
				<Titles {...titles} />
			</div>
		) : (
			<Titles {...titles} />
		)}
		{meta ? <div className="ds-panel-meta">{meta}</div> : null}
		{actions ? <div className="ds-panel-actions">{actions}</div> : null}
	</header>
);

// The only surface for content. No border, no shadow, no tinted boxes inside, never nested. Flush lets a table run to the panel's edges
export const Panel = ({
	span,
	flush,
	className,
	children,
	...head
}: PanelProps) => {
	useSurfaceGuard("Panel");
	return (
		<section
			className={clsx(
				"ds-panel",
				spanClass(span),
				flush && "ds-panel-flush",
				className,
			)}
		>
			<Surface name="Panel">
				{head.title || head.meta || head.actions ? (
					<PanelHead {...head} />
				) : null}
				{children}
			</Surface>
		</section>
	);
};

// Splits one panel into named parts with spacing and a hairline, instead of a box inside the box
export const SectionHeading = ({ children }: { children: ReactNode }) => (
	<h3 className="ds-section">{children}</h3>
);

// A headline and its note beside a visual that explains it, such as a status beside the stages that led to it. The visual drops under the headline when the panel is narrow
export const Lead = ({
	title,
	note,
	children,
}: {
	title: ReactNode;
	note?: ReactNode;
	children: ReactNode;
}) => (
	<div className="ds-lead">
		<div className="ds-lead-body">
			<div>
				<p className="ds-lead-title">{title}</p>
				{note ? <span className="ds-lead-note">{note}</span> : null}
			</div>
			{children}
		</div>
	</div>
);

// A hairline between two parts of one panel, such as a table and the figures that sum it up
export const Divider = () => <hr className="ds-divider" />;

// One surface for a page of flat sections, for working pages read many times a season where a card around every block wastes room
export const Sheet = ({ children }: { children: ReactNode }) => (
	<div className="ds-sheet">{children}</div>
);

// A section of a Sheet, opened by a tinted head instead of a border of its own
export const SheetSection = ({
	title,
	meta,
	children,
}: {
	title: string;
	meta?: ReactNode;
	children: ReactNode;
}) => (
	<section className="ds-sheet-section">
		<div className="ds-sheet-head">
			<h2 className="ds-sheet-title">{title}</h2>
			{meta === undefined ? null : (
				<span className="ds-sheet-meta">{meta}</span>
			)}
		</div>
		<div className="ds-sheet-body">{children}</div>
	</section>
);
