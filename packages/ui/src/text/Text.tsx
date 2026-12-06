import clsx from "clsx";
import type { HTMLAttributes, ReactNode } from "react";

export type TextTone =
	| "sub"
	| "muted"
	| "win"
	| "loss"
	| "better"
	| "worse"
	| "alert";

const TONE_CLASS: Record<TextTone, string> = {
	sub: "ds-sub",
	muted: "ds-muted",
	win: "ds-win",
	loss: "ds-loss",
	better: "ds-better",
	worse: "ds-worse",
	alert: "ds-alert-text",
};

const CLAMP_CLASS = { 1: "ds-clamp-1", 2: "ds-clamp" } as const;

type TextTag = "span" | "p" | "div" | "small";

// A run of text with a tone, cut to one or two lines with clamp when a list row must keep its height. A sub line sits under a name as its own small line, a muted run sits inside a line and only lowers its contrast, and a signal marks a result or a change as good or bad, which its words must also say. An undefined tone leaves a plain element for a caller that sets the tone conditionally
export const Text = ({
	tone,
	as: Tag = "span",
	clamp,
	className,
	...rest
}: HTMLAttributes<HTMLElement> & {
	tone: TextTone | undefined;
	as?: TextTag;
	clamp?: 1 | 2;
}) => (
	<Tag
		className={clsx(
			tone && TONE_CLASS[tone],
			clamp && CLAMP_CLASS[clamp],
			className,
		)}
		{...rest}
	/>
);

// Running text such as an owner's letter, kept to a readable measure
export const Prose = ({ children }: { children: ReactNode }) => (
	<div className="ds-prose">{children}</div>
);
