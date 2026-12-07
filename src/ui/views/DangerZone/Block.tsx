import type { ReactNode } from "react";
import { Cluster, SectionHeading, Stack, Text } from "@fne/ui";

type Props = {
	title: string;
	// What the action does, in a sentence or two
	desc: ReactNode;
	// Why the action is unavailable now, or the warning that goes with it
	note?: ReactNode;
	children: ReactNode;
};

// One action of the danger zone: its name, what it does and its buttons, with the actions beside their description
export const Block = ({ title, desc, note, children }: Props) => (
	<Stack gap="sm">
		<SectionHeading>{title}</SectionHeading>
		<Text tone="sub" as="p">
			{desc}
		</Text>
		{note}
		<Cluster>{children}</Cluster>
	</Stack>
);
