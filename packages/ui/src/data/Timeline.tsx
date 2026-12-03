import type { ReactNode } from "react";

export type TimelineItem = { key: string; when: ReactNode; content: ReactNode };

type TimelineProps = {
	items: TimelineItem[];
	label: string;
	wide?: boolean;
};

// Dated events, newest first, wide when the first column holds a word such as a kind of story rather than a date, with the date in its own column so the text of every entry starts on the same line
export const Timeline = ({ items, label, wide }: TimelineProps) => (
	<ol
		className={wide ? "ds-timeline ds-timeline-wide" : "ds-timeline"}
		aria-label={label}
	>
		{items.map((item) => (
			<li key={item.key}>
				<span className="ds-timeline-when">{item.when}</span>
				<div className="ds-timeline-body">{item.content}</div>
			</li>
		))}
	</ol>
);
