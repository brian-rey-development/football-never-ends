import { PHASE_TEXT } from "../../../common/constants.ts";
import { OverviewLayout, TeamMark, teamAccentVars } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { officeFigures } from "./Figures.tsx";
import { Matters } from "./Matters.tsx";
import type { OfficeView } from "./model.ts";
import { Notes, Watchlist } from "./Side.tsx";
import { Tasks } from "./Tasks.tsx";
import { copy } from "../../copy.ts";

// The GM's own desk: the week's figures, what league state asks of him and his to-do list beside the players he follows and his notes
const Office = (view: OfficeView) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[view.tid];
	return (
		<OverviewLayout
			header={{
				title: copy.office.title,
				media: <TeamMark team={markOfInfo(info)} size="lg" />,
				context: info ? `${info.region} ${info.name}` : undefined,
				facts: [
					{
						label: copy.office.season,
						value: `${view.season} ${PHASE_TEXT[view.phase]}`,
					},
				],
				accent: teamAccentVars(info?.colors ?? []),
			}}
			figures={officeFigures(view)}
			main={
				<>
					<Matters matters={view.matters} />
					<Tasks tasks={view.tasks} />
				</>
			}
			side={
				<>
					<Watchlist watched={view.watched} />
					<Notes notes={view.notes} />
				</>
			}
		/>
	);
};

export default Office;
