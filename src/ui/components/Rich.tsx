import { Fragment, type ReactNode } from "react";

const BOLD = /\*\*(.+?)\*\*/;
const PLACEHOLDER = /{{(\w+)}}/;

export type RichValues = Record<string, ReactNode>;

// split with one capture group alternates text and captured parts, so odd indexes are the captures
const isCapture = (index: number) => index % 2 === 1;

const filled = (text: string, values: RichValues) =>
	text
		.split(PLACEHOLDER)
		.map((part, i) => (
			<Fragment key={i}>
				{isCapture(i) ? (part in values ? values[part] : `{{${part}}}`) : part}
			</Fragment>
		));

// A copy template whose **marked** spans render bold and whose placeholders take text or elements, such as a linked name
export const Rich = ({
	template,
	values,
}: {
	template: string;
	values: RichValues;
}) => (
	<>
		{template
			.split(BOLD)
			.map((part, i) =>
				isCapture(i) ? (
					<strong key={i}>{filled(part, values)}</strong>
				) : (
					<Fragment key={i}>{filled(part, values)}</Fragment>
				),
			)}
	</>
);

// The same template as plain text, for search and for tests
export const plainOf = (template: string) => template.replace(/\*\*/g, "");
