import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { TextButton } from "../controls/Controls.tsx";

// A grade letter set as a value, always in bold so it reads against the range beside it
export const Grade = ({ children }: { children: ReactNode }) => (
	<b className="ds-grade">{children}</b>
);

// The heading that opens a key, such as the name of the grade scale before its bands
export const KeyHead = ({ children }: { children: ReactNode }) => (
	<span className="ds-key-head">{children}</span>
);

// A key entry whose swatch is a grade letter, for keys that explain a lettered column. A sample that only shows the style, such as a bold attribute name, is hidden from screen readers
export const KeyGrade = ({
	sample,
	hideSample,
	children,
}: {
	sample: ReactNode;
	hideSample?: boolean;
	children: ReactNode;
}) => (
	<span className="ds-key-item">
		<b className="ds-key-grade" aria-hidden={hideSample || undefined}>
			{sample}
		</b>
		{children}
	</span>
);

// A bar with the figures it stands for at its end, so the bar and the number are read together
export const TrackFigure = ({
	text,
	children,
}: {
	text?: ReactNode;
	children: ReactNode;
}) => (
	<span className="ds-trackfig">
		{children}
		<span className="ds-trackfig-text">{text}</span>
	</span>
);

// A track with nothing on it is dashed, so a missing report reads as missing and never as a short bar. The marker sits where the benchmark would
export const EmptyTrack = ({
	label,
	marker,
}: {
	label: string;
	marker?: number;
}) => (
	<span className="ds-track-empty" role="img" aria-label={label}>
		<i />
		{marker === undefined ? null : (
			<em style={{ left: `${marker}%` } satisfies CSSProperties} />
		)}
	</span>
);

// A text button with a caret that turns when what it controls is open
export const DisclosureButton = ({
	open,
	controls,
	onToggle,
	children,
}: {
	open: boolean;
	controls: string;
	onToggle: () => void;
	children: ReactNode;
}) => (
	<TextButton
		className="ds-disclosure"
		aria-expanded={open}
		aria-controls={controls}
		onClick={onToggle}
	>
		{children}
	</TextButton>
);

// One thin segment per unit of a weekly allowance, the ones still left in the page accent
export const ProgressStrip = ({
	total,
	done,
	label,
}: {
	total: number;
	done: number;
	label: string;
}) => (
	<ul className="ds-progress-strip" role="img" aria-label={label}>
		{Array.from({ length: total }, (_, i) => (
			<li key={i} className={i < done ? "ds-progress-done" : undefined} />
		))}
	</ul>
);

export type TintStep = 1 | 2 | 6 | 7;

// Literal class names, so PurgeCSS keeps every one
const TINT_CLASS: Record<TintStep, string> = {
	1: "ds-tint-1",
	2: "ds-tint-2",
	6: "ds-tint-6",
	7: "ds-tint-7",
};

// A table cell figure on the diverging percentile scale, for the seasons that ranked at either end of the position. Step 1 is the worst, 7 the best
export const Tint = ({
	step,
	children,
}: {
	step: TintStep;
	children: ReactNode;
}) => <span className={clsx("ds-tint", TINT_CLASS[step])}>{children}</span>;

// The frame a header gives a player's portrait, so a flat cut-out bust sits on the panel with no tile behind it
export const Portrait = ({ children }: { children: ReactNode }) => (
	<div className="ds-portrait">{children}</div>
);

// The note under a header, with the link that edits it beside it
export const EntityNote = ({ children }: { children: ReactNode }) => (
	<p className="ds-entity-note">{children}</p>
);
