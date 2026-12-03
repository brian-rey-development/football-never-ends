import type { ReactNode } from "react";
import { EntityHeader, Page, Panel } from "@fne/ui";

// Pick any two measures and see how they relate across the league, your own in accent
export const GraphPage = ({
	title,
	details,
	children,
}: {
	title: string;
	details: string;
	children: ReactNode;
}) => (
	<Page>
		<EntityHeader title={title} details={[details]} />
		<Panel>{children}</Panel>
	</Page>
);
