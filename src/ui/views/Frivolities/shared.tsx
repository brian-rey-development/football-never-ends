import type { ReactNode } from "react";
import { copy } from "../../copy.ts";
import { ButtonLink, PageHeader, type PairRows } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

type Props = {
	title: string;
	// The one line that says what the list ranks or where it comes from
	meta?: ReactNode;
	facts?: PairRows;
	actions?: ReactNode;
};

// Every frivolity page opens the same way and leads back to the full list
export const FrivolityHeader = ({ title, meta, facts, actions }: Props) => (
	<PageHeader
		title={title}
		meta={meta}
		facts={facts}
		actions={
			<>
				{actions}
				<ButtonLink href={helpers.leagueUrl(["frivolities"])}>
					{copy.frivolities.allLists}
				</ButtonLink>
			</>
		}
	/>
);
