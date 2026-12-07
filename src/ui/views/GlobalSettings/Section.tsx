import type { ReactNode } from "react";
import { Cluster, SectionHeading, Stack, Tip } from "@fne/ui";

type Props = {
	title: string;
	tip?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
};

// One group of a form that is a single panel, named by a heading with its shortcuts beside it
export const Section = ({ title, tip, actions, children }: Props) => (
	<Stack gap="md">
		<Cluster spread>
			<SectionHeading>
				{tip ? <Tip tip={tip}>{title}</Tip> : title}
			</SectionHeading>
			{actions}
		</Cluster>
		{children}
	</Stack>
);
