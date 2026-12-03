import type { ReactNode } from "react";
import type { makeAnchorProps } from "../../util/menuItemLinks.ts";

export type AnchorProps = ReturnType<typeof makeAnchorProps>;

type ResultRow = {
	anchorProps: AnchorProps;
	category?: string;
	hideCollapsedCategory?: boolean;
	prefix?: ReactNode;
	text: string | string[];
};

export type ResultGroup = {
	category?: string;
	results: ResultRow[];
};

export const MODES: { key: "@" | "/" | "!"; description: string }[] = [
	{
		key: "@",
		description: "players",
	},
	{
		key: "/",
		description: "teams",
	},
	{
		key: "!",
		description: "leagues",
	},
];

export type Mode = (typeof MODES)[number];
