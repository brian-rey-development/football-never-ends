import type { ReactNode } from "react";
import { FlowActions, SectionHeading, Stack, Text } from "@fne/ui";

type Props = {
	title: string;
	// What the action does, in a sentence or two
	desc: ReactNode;
	// Why the action is unavailable now, or the warning that goes with it
	note?: ReactNode;
	// Fields the action reads, at the full width of the panel
	fields?: ReactNode;
	// What the action produced, under its buttons
	result?: ReactNode;
	children: ReactNode;
};

// One action of the danger zone: its name, what it does, its fields, then its buttons at the bottom right as in every decision flow
export const Block = ({
	title,
	desc,
	note,
	fields,
	result,
	children,
}: Props) => (
	<Stack gap="sm">
		<SectionHeading>{title}</SectionHeading>
		<Text tone="sub" as="p">
			{desc}
		</Text>
		{note}
		{fields}
		<FlowActions>{children}</FlowActions>
		{result}
	</Stack>
);
