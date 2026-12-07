import { Fragment, isValidElement, type ReactNode } from "react";
import { Notice } from "@fne/ui";

export type RichValues = Readonly<Record<string, ReactNode>>;

// A list of strings is an ordered list, and a warning paragraph is tinted
export type RichBlock =
	| string
	| readonly string[]
	| { readonly warning: string };

// One capture group per token kind, so a split alternates plain text and tokens
const TOKEN = /(\*\*.+?\*\*|`[^`]+`|{{\w+}})/;
const PLACEHOLDER = /^{{(\w+)}}$/;
const BOLD_MARK = 2;

const placeholderName = (token: string) => PLACEHOLDER.exec(token)?.[1];

const renderToken = (token: string, values: RichValues, key: number) => {
	if (token.startsWith("**")) {
		return <b key={key}>{token.slice(BOLD_MARK, -BOLD_MARK)}</b>;
	}
	if (token.startsWith("`")) {
		return <code key={key}>{token.slice(1, -1)}</code>;
	}
	const name = placeholderName(token);
	return name !== undefined && name in values ? (
		<Fragment key={key}>{values[name]}</Fragment>
	) : (
		token
	);
};

// Text without markup stays a plain string, so a setting that was a string keeps rendering as one
export const richInline = (
	text: string,
	values: RichValues = {},
): ReactNode => {
	const parts = text.split(TOKEN);
	if (parts.length === 1) {
		return text;
	}
	return parts.map((part, i) =>
		i % 2 === 1 ? renderToken(part, values, i) : part,
	);
};

const renderBlock = (block: RichBlock, values: RichValues, key: number) => {
	if (typeof block === "string") {
		const name = placeholderName(block);
		const value = name === undefined ? undefined : values[name];
		return isValidElement(value) ? (
			value
		) : (
			<p key={key}>{richInline(block, values)}</p>
		);
	}
	if (!("warning" in block)) {
		return (
			<ol key={key}>
				{block.map((item, i) => (
					<li key={i}>{richInline(item, values)}</li>
				))}
			</ol>
		);
	}
	return (
		<Notice key={key} tone="warning">
			{richInline(block.warning, values)}
		</Notice>
	);
};

export const richText = (
	text: string | readonly RichBlock[],
	values: RichValues = {},
): ReactNode =>
	typeof text === "string" ? (
		richInline(text, values)
	) : (
		<>{text.map((block, i) => renderBlock(block, values, i))}</>
	);

export const richLink = (text: string, href: string) => (
	<a href={href} target={href.startsWith("/") ? undefined : "_blank"}>
		{text}
	</a>
);
