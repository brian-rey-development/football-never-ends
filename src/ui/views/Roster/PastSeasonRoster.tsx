import type { View } from "@fne/contract";
import {
	EntityHeader,
	Page,
	Panel,
	Segmented,
	Table,
	TeamMark,
	recordText,
	useColumnSort,
} from "@fne/ui";
import { PLAYER } from "../../../common/constants.ts";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { EMPTY } from "../../components/domain/empty.ts";
import { copy, fill } from "../../copy.ts";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { SEASON_TYPES } from "../PlayerStats/model.ts";
import { pastColumns, pastGroupOf, type PastPlayer } from "./pastColumns.tsx";

type Props = View<"roster">;

const PastPickers = ({ tid, season, playoffs }: Props) => (
	<>
		<Segmented
			label={copy.roster.past.gamesShown}
			items={SEASON_TYPES}
			value={playoffs}
			onChange={(next) =>
				navigateLeague(["roster", teamSlug(tid), season, next])
			}
		/>
		<TeamSelect
			value={tid}
			onChange={(_, slug) => navigateLeague(["roster", slug, season, playoffs])}
		/>
		<SeasonSelect
			value={season}
			onChange={(next) =>
				navigateLeague(["roster", teamSlug(tid), next, playoffs])
			}
		/>
	</>
);

const PastHeader = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const { won, lost, tied } = props.t.seasonAttrs;
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(teamInfoCache[props.tid])} size="xl" />}
			context={fill(copy.roster.past.context, { season: props.season })}
			title={`${props.t.region} ${props.t.name}`}
			facts={[
				{ label: copy.terms.record.label, value: recordText(won, lost, tied) },
			]}
			actions={<PastPickers {...props} />}
		/>
	);
};

const DEFAULT_SORT = { key: "pos", dir: "asc" } as const;

// Past seasons have no roster to manage, so the table only reads
const PastSeasonRoster = (props: Props) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	const columns = pastColumns({
		season: props.season,
		playoffs: props.playoffs,
		stats: props.stats,
		showRatings: (p: PastPlayer) =>
			!challengeNoRatings || p.tid === PLAYER.RETIRED,
	});
	const { sort, rows } = useColumnSort(props.players, columns, DEFAULT_SORT);
	return (
		<Page>
			<PastHeader {...props} />
			<Panel title={copy.terms.players.label} flush>
				<Table
					columns={columns}
					rows={rows}
					rowKey={(p) => p.pid}
					sort={sort}
					groupOf={sort.key === DEFAULT_SORT.key ? pastGroupOf : undefined}
					empty={EMPTY.players}
				/>
			</Panel>
		</Page>
	);
};

export default PastSeasonRoster;
