import { PHASE_TEXT } from "../../../common/constants.ts";
import { Page, PageHeader, Sheet, Split, TeamMark, Text } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { Matters } from "./Matters.tsx";
import type { OfficeView } from "./model.ts";
import { Notes, Watchlist } from "./Side.tsx";
import { Tasks } from "./Tasks.tsx";
import { copy } from "../../copy.ts";

const OfficeHeader = ({ view }: { view: OfficeView }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[view.tid];
	return (
		<div className="ds-sheet-top">
			<TeamMark team={markOfInfo(info)} size="md" />
			<PageHeader
				title={copy.office.title}
				meta={info ? `${info.region} ${info.name}` : undefined}
				actions={
					<Text tone="muted">{`${view.season} ${PHASE_TEXT[view.phase]}`}</Text>
				}
			/>
		</div>
	);
};

// The GM's own desk: what league state asks of him, his to-do list, the players he follows and his notes, as flat sections on one sheet
const Office = (view: OfficeView) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	useTitleBar({ title: copy.office.pageTitle, hideBar: true });
	return (
		<Page accent={teamAccentVars(teamInfoCache[view.tid]?.colors ?? [])}>
			<Sheet>
				<OfficeHeader view={view} />
				<Matters matters={view.matters} />
				<Tasks tasks={view.tasks} />
				<Split>
					<Watchlist watched={view.watched} />
					<Notes notes={view.notes} />
				</Split>
			</Sheet>
		</Page>
	);
};

export default Office;
