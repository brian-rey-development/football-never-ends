import type { View } from "@fne/contract";
import { Panel, TextLink } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { ObjectivesTable } from "../Staff/ObjectivesTable.tsx";

export type Goals = NonNullable<View<"leagueDashboard">["ownerGoals"]>;

// What the owner asked for this season, in the same table Staff shows, with the way to the owner one click away
export const OwnerGoalsPanel = ({ goals }: { goals: Goals }) => {
	const { season } = useLocal(["season"]);
	return (
		<Panel
			title={fill(copy.staff.objectives.season, { season })}
			actions={
				<TextLink href={helpers.leagueUrl(["staff"])}>
					{copy.leagueDashboard.ownerGoals.open}
				</TextLink>
			}
			flush
		>
			<ObjectivesTable data={goals} compact />
		</Panel>
	);
};
