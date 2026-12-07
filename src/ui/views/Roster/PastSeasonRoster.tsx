import type { View } from "@fne/contract";
import {
	ExplorerLayout,
	Panel,
	Segmented,
	Table,
	TeamMark,
	recordText,
	useColumnSort,
	usePages,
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

const DEFAULT_SORT = { key: "pos", dir: "asc" } as const;

const PAGE_SIZE = 25;

// Past seasons have no roster to manage, so the table only reads
const PastSeasonRoster = (props: Props) => {
	const { challengeNoRatings, teamInfoCache } = useLocal([
		"challengeNoRatings",
		"teamInfoCache",
	]);
	const columns = pastColumns({
		season: props.season,
		playoffs: props.playoffs,
		stats: props.stats,
		showRatings: (p: PastPlayer) =>
			!challengeNoRatings || p.tid === PLAYER.RETIRED,
	});
	const { sort, rows } = useColumnSort(
		props.players,
		columns,
		DEFAULT_SORT,
		"past",
	);
	const { shown, pager } = usePages(
		rows,
		PAGE_SIZE,
		`${sort.key}|${sort.dir}`,
		"past",
		copy.terms.players.label.toLowerCase(),
	);
	const { won, lost, tied } = props.t.seasonAttrs;
	return (
		<ExplorerLayout
			header={{
				title: copy.roster.title,
				context: fill(copy.roster.past.context, {
					team: `${props.t.region} ${props.t.name}`,
					season: props.season,
				}),
				media: (
					<TeamMark team={markOfInfo(teamInfoCache[props.tid])} size="lg" />
				),
				facts: [
					{
						label: copy.terms.record.label,
						value: recordText(won, lost, tied),
					},
				],
				actions: <PastPickers {...props} />,
			}}
		>
			<Panel
				title={copy.terms.players.label}
				sub={fill(copy.roster.count, { total: rows.length })}
				flush
			>
				<Table
					columns={columns}
					rows={shown}
					rowKey={(p) => p.pid}
					sort={sort}
					groupOf={sort.key === DEFAULT_SORT.key ? pastGroupOf : undefined}
					empty={EMPTY.players}
				/>
				{pager}
			</Panel>
		</ExplorerLayout>
	);
};

export default PastSeasonRoster;
