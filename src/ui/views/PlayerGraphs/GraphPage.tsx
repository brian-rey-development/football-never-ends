import type { ReactNode } from "react";
import { Button, Page, PageHeader, Panel, teamAccentVars } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";

// Pick any two measures and see how they relate across the league, your own in accent
export const GraphPage = ({
	title,
	controls,
	onSwap,
	children,
}: {
	title: string;
	controls: ReactNode;
	onSwap: () => void;
	children: ReactNode;
}) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<PageHeader title={title} />
			<Panel
				title={copy.terms.axes.label}
				actions={<Button onClick={onSwap}>{copy.terms.swapAxes.label}</Button>}
			>
				{controls}
			</Panel>
			{children}
		</Page>
	);
};
