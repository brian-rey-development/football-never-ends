import clsx from "clsx";
import type { HTMLAttributes } from "react";

export type TextTone = "sub" | "muted";

const TONE_CLASS: Record<TextTone, string> = {
	sub: "ds-sub",
	muted: "ds-muted",
};

type TextTag = "span" | "p" | "div" | "small";

// Secondary text. A sub line sits under a name as its own small line, a muted run sits inside a line and only lowers its contrast, and an undefined tone leaves a plain element for a caller that sets the tone conditionally
export const Text = ({
	tone,
	as: Tag = "span",
	className,
	...rest
}: HTMLAttributes<HTMLElement> & {
	tone: TextTone | undefined;
	as?: TextTag;
}) => <Tag className={clsx(tone && TONE_CLASS[tone], className)} {...rest} />;
