import { Text } from "@fne/ui";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import type { InputAward } from "../AwardRaces/awards.ts";
import { candidateColumns, rowsOf } from "../AwardRaces/columns.tsx";
import {
	awardTitle,
	groupName,
	sharesWithMvp,
	type RacesView,
} from "../AwardRaces/model.ts";

type Props = {
	award: InputAward;
	season: number;
	teams: RacesView["teams"];
	confs: RacesView["confs"];
	divs: RacesView["divs"];
	tableName: string;
};

const labelOf = ({ award, confs, divs }: Props) =>
	[awardTitle(award), groupName(award, { confs, divs })]
		.filter(Boolean)
		.join(", ");

// The candidates an award's current settings would rank, under its editor, so a formula can be judged by who leads it
export const Preview = (props: Props) => {
	const { award, season, teams, tableName } = props;
	const { userTid, season: currentSeason } = useLocal(["userTid", "season"]);
	const table = useLeagueTable({
		name: tableName,
		columns: candidateColumns({ award, season, currentSeason, teams }),
		rows: rowsOf(award),
		rowKey: (row) => row.p.pid,
		isSubject: (row) => row.p.currentStats.tid === userTid,
		initialSort: { key: "rank", dir: "asc" },
		empty: copy.awardRaces.noCandidates,
	});
	return (
		<>
			<Text tone="sub" as="p">
				{labelOf(props)}
			</Text>
			{sharesWithMvp(award) ? (
				<Text tone="sub" as="p">
					{copy.awardRaces.quarterbackNote}
				</Text>
			) : null}
			{table.body}
		</>
	);
};
