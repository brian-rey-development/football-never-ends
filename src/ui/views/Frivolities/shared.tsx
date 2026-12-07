import type { ReactNode } from "react";
import { copy } from "../../copy.ts";
import { ButtonLink, type LayoutHeader, type PairRows } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

type Props = {
	title: string;
	// The one line that says what the list ranks or where it comes from
	meta?: ReactNode;
	facts?: PairRows;
	actions?: ReactNode;
};

// Every frivolity page opens the same way and leads back to the full list
export const frivolityHeader = ({
	title,
	meta,
	facts,
	actions,
}: Props): LayoutHeader => ({
	title,
	meta,
	facts,
	actions: (
		<>
			{actions}
			<ButtonLink href={helpers.leagueUrl(["frivolities"])}>
				{copy.frivolities.allLists}
			</ButtonLink>
		</>
	),
});
