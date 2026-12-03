import type { ReactNode } from "react";
import { copy } from "../../copy.ts";
import { ButtonLink, EntityHeader } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";

// Every frivolity page opens the same way and leads back to the full list
export const FrivolityHeader = ({
	title,
	details,
	actions,
	summary,
}: {
	title: string;
	details?: ReactNode[];
	actions?: ReactNode;
	summary?: ReactNode;
}) => (
	<EntityHeader
		context={copy.frivolities.title}
		title={title}
		details={details}
		actions={
			<>
				{actions}
				<ButtonLink href={helpers.leagueUrl(["frivolities"])}>
					{copy.frivolities.allLists}
				</ButtonLink>
			</>
		}
		summary={summary}
	/>
);
