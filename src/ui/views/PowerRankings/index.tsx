import { signed } from "@fne/kernel";
import {
	ExplorerLayout,
	FilterBar,
	Heatmap,
	Panel,
	Scatter,
	Segmented,
	Table,
	useColumnSort,
	useViewState,
	type HeatCell,
	type MarkTeam,
	type Option,
} from "@fne/ui";
import { rangeOf } from "../../util/gradeText.ts";
import { navigateLeague, teamUrl } from "../../util/links.ts";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { useLocal } from "../../util/local.ts";
import { rankingColumns, type Ctx } from "./columns.tsx";
import {
	UNIT_KEYS,
	factsOf,
	hasMargins,
	middleOf,
	ratingDots,
	teamName,
	unitRanks,
	type Health,
	type RankedTeam,
	type RankingsView,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";

type Show = "rankings" | "scatter" | "units";

const HEALTH: Option<Health>[] = [
	{ id: "healthy", label: copy.powerRankings.health.healthy },
	{ id: "today", label: copy.powerRankings.health.today },
];

const goTo = (season: number) => navigateLeague(["power_rankings", season]);

const useMarkOf = () => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (t: RankedTeam): MarkTeam => ({
		abbrev: t.seasonAttrs.abbrev,
		imgURL: t.seasonAttrs.imgURL,
		imgURLSmall: t.seasonAttrs.imgURLSmall,
		color: teamInfoCache[t.tid]?.colors?.[0],
	});
};

const RankingsPanel = ({ ctx }: { ctx: Ctx }) => {
	const { userTid } = useLocal(["userTid"]);
	const columns = rankingColumns(ctx);
	const { sort, rows } = useColumnSort(ctx.view.teams, columns, {
		key: "rank",
		dir: "asc",
	});
	return (
		<Panel title={copy.powerRankings.rankings} flush>
			<Table
				columns={columns}
				rows={rows}
				rowKey={(t) => t.tid}
				isSubject={(t) => t.tid === userTid}
				sort={sort}
			/>
		</Panel>
	);
};

const unitCell =
	(view: RankingsView, health: Health) =>
	(teamKey: string, unit: string): HeatCell | undefined => {
		const team = view.teams.find((t) => String(t.tid) === teamKey);
		const rank = team ? unitRanks(team, health)[unit] : undefined;
		return rank === undefined
			? undefined
			: {
					value: rank,
					title: fill(copy.powerRankings.units.cellTip, {
						team: teamName(team!),
						unit,
						rank,
						total: view.teams.length,
					}),
				};
	};

const UnitPanel = ({
	view,
	current,
}: {
	view: RankingsView;
	current: boolean;
}) => {
	const { userTid } = useLocal(["userTid"]);
	const [health, setHealth] = useViewState<Health>("health", "healthy");
	const size = view.teams.length;
	return (
		<Panel
			title={copy.powerRankings.units.title}
			sub={copy.powerRankings.units.sub}
			actions={
				current ? (
					<Segmented
						label={copy.powerRankings.health.label}
						items={HEALTH}
						value={health}
						onChange={setHealth}
					/>
				) : null
			}
		>
			<Heatmap
				label={copy.powerRankings.units.label}
				rows={view.teams.map((t) => ({
					key: String(t.tid),
					label: t.seasonAttrs.abbrev,
					subject: t.tid === userTid,
				}))}
				cols={UNIT_KEYS.map((unit) => ({ key: unit, label: unit }))}
				cell={unitCell(view, current ? health : "healthy")}
				scale={{
					kind: "diverging",
					center: (size + 1) / 2,
					extent: (size - 1) / 2,
				}}
				higherIsBetter={false}
				format={String}
				legend={copy.powerRankings.units.legend}
			/>
		</Panel>
	);
};

const SCATTER_HEIGHT = 300;
const MARGIN_DIGITS = 1;

const RatingPanel = ({ view }: { view: RankingsView }) => {
	const { userTid } = useLocal(["userTid"]);
	const dots = ratingDots(view);
	return (
		<Panel
			title={copy.powerRankings.scatter.title}
			sub={copy.powerRankings.scatter.sub}
		>
			<Scatter
				label={copy.powerRankings.scatter.label}
				height={SCATTER_HEIGHT}
				points={dots.map((dot) => {
					const t = view.teams.find((team) => team.tid === dot.tid)!;
					return {
						id: dot.tid,
						name: teamName(t),
						x: dot.x,
						xText: rangeOf(dot.range),
						y: dot.y,
						mine: dot.tid === userTid,
						subject: dot.tid === userTid,
						href: teamUrl("roster", dot.tid, view.season),
					};
				})}
				x={{
					label: copy.powerRankings.scatter.x,
					format: String,
					median: middleOf(dots, "x"),
				}}
				y={{
					label: copy.powerRankings.scatter.y,
					format: (v) => signed(v, MARGIN_DIGITS),
					median: middleOf(dots, "y"),
				}}
			/>
		</Panel>
	);
};

const SHOW_LABEL: Record<Show, string> = {
	rankings: copy.powerRankings.show.rankings,
	scatter: copy.powerRankings.show.scatter,
	units: copy.powerRankings.show.units,
};

const showChoices = (ratings: boolean, margins: boolean): Option<Show>[] => {
	const ids: Show[] = ["rankings"];
	if (ratings && margins) {
		ids.push("scatter");
	}
	if (ratings) {
		ids.push("units");
	}
	return ids.map((id) => ({ id, label: SHOW_LABEL[id] }));
};

// Where each team stands on results and on paper, then which units carry it, so a GM sees whether a hot start has the roster behind it
const PowerRankings = (view: RankingsView) => {
	const { userTid, season, challengeNoRatings } = useLocal([
		"userTid",
		"season",
		"challengeNoRatings",
	]);
	const markOf = useMarkOf();
	const [chosen, setChosen] = useViewState<Show>("show", "rankings");
	const choices = showChoices(!challengeNoRatings, hasMargins(view));
	const show = choices.some((c) => c.id === chosen) ? chosen : "rankings";
	const ctx: Ctx = { view, markOf, showRatings: !challengeNoRatings };
	return (
		<ExplorerLayout
			header={{
				title: copy.powerRankings.title,
				context: fill(copy.powerRankings.context, { season: view.season }),
				meta: copy.powerRankings.method,
				facts: factsOf(view, userTid),
			}}
			filters={
				<FilterBar>
					{choices.length > 1 ? (
						<Segmented
							label={copy.powerRankings.show.label}
							items={choices}
							value={show}
							onChange={setChosen}
						/>
					) : null}
					<SeasonSelect value={view.season} onChange={goTo} />
				</FilterBar>
			}
		>
			{show === "rankings" ? <RankingsPanel ctx={ctx} /> : null}
			{show === "scatter" ? <RatingPanel view={view} /> : null}
			{show === "units" ? (
				<UnitPanel view={view} current={view.season === season} />
			) : null}
		</ExplorerLayout>
	);
};

export default PowerRankings;
