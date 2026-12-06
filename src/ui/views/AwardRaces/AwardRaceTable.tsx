import type { ReactNode } from "react";
import { Panel, Table, useColumnSort } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import type { InputAward } from "./awards.ts";
import { candidateColumns, rowsOf } from "./columns.tsx";
import {
	awardTitle,
	groupName,
	sharesWithMvp,
	type RacesView,
} from "./model.ts";

type Props = {
	rowsInfo: { award: InputAward; season: number; teams: RacesView["teams"] };
	confs: RacesView["confs"];
	divs: RacesView["divs"];
	titleOverride?: ReactNode;
};

const metaOf = ({ rowsInfo: { award }, confs, divs, titleOverride }: Props) =>
	[
		titleOverride ? undefined : groupName(award, { confs, divs }),
		sharesWithMvp(award) ? copy.awardRaces.quarterbackNote : undefined,
	]
		.filter(Boolean)
		.join(". ") || undefined;

// One award's candidates as a table, for the pages that set up or show a single race. titleOverride replaces the award's own name when the page already shows it
export const AwardRaceTable = (props: Props) => {
	const {
		rowsInfo: { award, season, teams },
		titleOverride,
	} = props;
	const { userTid, season: currentSeason } = useLocal(["userTid", "season"]);
	const columns = candidateColumns({ award, season, currentSeason, teams });
	const { sort, rows } = useColumnSort(rowsOf(award), columns, {
		key: "rank",
		dir: "asc",
	});
	return (
		<Panel
			title={titleOverride ? undefined : awardTitle(award)}
			meta={metaOf(props)}
			flush
		>
			{titleOverride}
			<Table
				columns={columns}
				rows={rows}
				rowKey={(row) => row.p.pid}
				isSubject={(row) => row.p.currentStats.tid === userTid}
				sort={sort}
				empty={copy.awardRaces.noCandidates}
				dense
			/>
		</Panel>
	);
};
