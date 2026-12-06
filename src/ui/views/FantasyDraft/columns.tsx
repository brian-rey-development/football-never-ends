import type { View } from "@fne/contract";
import type { Column } from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

export type OrderRow = {
	team: View<"fantasyDraft">["teams"][number];
	slot: number;
};

export const fantasyColumns: Column<OrderRow>[] = [
	{
		key: "slot",
		label: copy.fantasyDraft.columns.pick,
		cell: ({ slot }) => slot,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		fill: true,
		cell: ({ team }) => (
			<a href={helpers.leagueUrl(["roster", `${team.abbrev}_${team.tid}`])}>
				{team.region} {team.name}
			</a>
		),
	},
];
