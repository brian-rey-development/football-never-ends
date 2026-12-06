import clsx from "clsx";
import type { ReactNode } from "react";
import { Text, type TextTone } from "../text/Text.tsx";
import { SectionHeading } from "./Panel.tsx";

// The two halves of a deal in one surface at equal width, split by a hairline, so neither team reads as a card of its own
export const DealHalves = ({ children }: { children: ReactNode }) => (
	<div className="ds-deal-sides">{children}</div>
);

// One team's half. Its head and its list line up with the other half whatever each one holds
export const DealHalf = ({
	head,
	children,
}: {
	head: ReactNode;
	children: ReactNode;
}) => (
	<div className="ds-deal-side">
		<div className="ds-deal-head">{head}</div>
		<div className="ds-deal-body">{children}</div>
	</div>
);

// Who the half is for: a team mark or a face, the name and one line under it
type DealHeadProps = { media: ReactNode; title: string; sub?: ReactNode };

export const DealHead = ({ media, title, sub }: DealHeadProps) => (
	<div className="ds-deal-ident">
		{media}
		<div>
			<h3 className="ds-deal-name">{title}</h3>
			{sub ? (
				<Text tone="sub" as="div">
					{sub}
				</Text>
			) : null}
		</div>
	</div>
);

// A named part of the same panel, set off by space and a hairline. Tables inside start at the column edge
export const DealSection = ({
	title,
	children,
}: {
	title: ReactNode;
	children: ReactNode;
}) => (
	<section className="ds-deal-section">
		<SectionHeading>{title}</SectionHeading>
		{children}
	</section>
);

// The verdict on the left, the actions on the right, and anything extra on a row of its own
export const DealBar = ({
	verdict,
	actions,
	extra,
}: {
	verdict: ReactNode;
	actions: ReactNode;
	extra?: ReactNode;
}) => (
	<div className="ds-deal-bar">
		<div className="ds-deal-verdict">{verdict}</div>
		{actions}
		{extra}
	</div>
);

// A bar with its figure after it, the figure at a fixed width so the bars of every row start and end on the same lines
export const BarFigure = ({
	bar,
	value,
	tone,
	wide,
}: {
	bar: ReactNode;
	value: ReactNode;
	tone?: TextTone;
	wide?: boolean;
}) => (
	<span className={clsx("ds-bar-figure", wide && "ds-bar-figure-wide")}>
		<span className="ds-bar-figure-bar">{bar}</span>
		<Text tone={tone} className="ds-bar-figure-value">
			{value}
		</Text>
	</span>
);

// A label, a bar and a figure on one line, with the three columns of every line equal
export const ChangeLine = ({
	label,
	bar,
	value,
}: {
	label: ReactNode;
	bar: ReactNode;
	value: ReactNode;
}) => (
	<div className="ds-change-line">
		<span>{label}</span>
		<span className="ds-change-line-bar">{bar}</span>
		<span>{value}</span>
	</div>
);

// A small face or mark beside a line of text, such as the general manager who answered
export const PersonLine = ({
	media,
	top,
	children,
}: {
	media: ReactNode;
	top?: boolean;
	children: ReactNode;
}) => (
	<div className={clsx("ds-person-line", top && "ds-person-line-top")}>
		{media}
		<div>{children}</div>
	</div>
);
