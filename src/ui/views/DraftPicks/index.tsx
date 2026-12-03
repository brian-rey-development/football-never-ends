import { helpers } from "../../util/helpers.ts";
import { getCols } from "../../util/getCols.ts";
import { draftPicksCols } from "./columns.ts";
import type { View } from "@fne/contract";
import type { DataTableRow } from "../../components/DataTable/index.tsx";
import { orderBy } from "../../../common/utils.ts";
import { wrappedNote } from "../Player/Note.tsx";
import { wrappedTeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";

import type { ReactNode } from "react";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	StatGrid,
	TeamMark,
	Tip,
	TREND_CLASS,
	rankTrend,
	type Column,
	type StatItem,
	Text,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { DraftTabs } from "../Draft/DraftTabs.tsx";
import {
	draftYears,
	type DraftPickRow,
	type DraftYear,
	type Holding,
} from "./model.ts";

const processRows = ({
	challengeNoRatings,
	draftPicks,
	outgoing,
}: Pick<View<"draftPicks">, "draftPicks"> & {
	challengeNoRatings: boolean;
	outgoing: boolean;
}) => {
	const rows: DataTableRow[] = orderBy(
		draftPicks,
		[
			"season",
			"round",
			(dp) => (dp.pick > 0 ? dp.pick : (dp.projectedPick ?? 0)),
			"powerRanking",
		],
		["asc", "asc", "asc", "asc"],
	).map((dp) => {
		return {
			key: dp.dpid,
			data: [
				dp.season === "fantasy"
					? {
							value: "Fantasy",
							sortValue: -Infinity,
						}
					: dp.season === "expansion"
						? {
								value: "Expansion",
								sortValue: -Infinity,
							}
						: dp.season,
				dp.round,
				dp.pick > 0
					? dp.pick
					: dp.projectedPick !== undefined
						? {
								value: (
									<i className="text-body-secondary">{dp.projectedPick}</i>
								),
								searchValue: dp.projectedPick,
								sortValue: dp.projectedPick,
							}
						: null,
				dp.originalTid !== dp.tid
					? outgoing
						? wrappedTeamAbbrevLink({ tid: dp.tid, abbrev: dp.abbrev })
						: wrappedTeamAbbrevLink({
								tid: dp.originalTid,
								abbrev: dp.originalAbbrev,
							})
					: null,
				dp.powerRanking,
				!challengeNoRatings ? dp.ovr : null,
				helpers.formatRecord(dp.record),
				dp.avgAge?.toFixed(1),
				dp.trades
					? {
							value: (
								<>
									{dp.originalAbbrev}
									{dp.trades.map((info) => {
										return (
											<>
												{" "}
												→{" "}
												<a
													href={helpers.leagueUrl(["trade_summary", info.eid])}
												>
													{info.abbrev}
												</a>
											</>
										);
									})}
								</>
							),
							searchValue: `${dp.originalAbbrev}${dp.trades.map((info) => ` → ${info.abbrev}`).join("")}`,
							sortValue: dp.trades.length,
						}
					: null,
				wrappedNote({
					note: dp.note,
					info: {
						type: "draftPick",
						dpid: dp.dpid,
					},
					infoLink: true,
					xs: true,
				}),
			],
		};
	});

	return rows;
};

export const getDraftPicksColsAndRows = ({
	challengeNoRatings,
	draftPicks,
	draftPicksOutgoing,
}: Pick<View<"draftPicks">, "draftPicks" | "draftPicksOutgoing"> & {
	challengeNoRatings: boolean;
}) => {
	const cols = getCols(
		[
			"Year",
			"Draft Round",
			"Draft Pick",
			"Team",
			"Power Ranking",
			"Ovr",
			"Record",
			"AvgAge",
			"Trades",
			"Note",
		],
		{
			"Draft Round": {
				title: copy.draftPicks.columns.round,
			},
			"Draft Pick": {
				title: copy.draftPicks.columns.pick,
			},
			AvgAge: {
				title: copy.draftPicks.columns.avgAge,
			},
			Ovr: {
				title: copy.draftPicks.columns.teamOvr,
			},
			Note: {
				classNames: "w-100",
			},
		},
		draftPicksCols,
	);

	const rows = processRows({
		challengeNoRatings,
		draftPicks,
		outgoing: false,
	});

	const rowsOutgoing = processRows({
		challengeNoRatings,
		draftPicks: draftPicksOutgoing,
		outgoing: true,
	});

	return {
		cols,
		rows,
		rowsOutgoing,
	};
};
type Props = View<"draftPicks">;

const seasonLabel = (season: DraftPickRow["season"]) =>
	season === "fantasy"
		? copy.draftPicks.seasons.fantasy
		: season === "expansion"
			? copy.draftPicks.seasons.expansion
			: String(season);

const pickText = (dp: DraftPickRow) =>
	dp.pick > 0
		? fill(copy.draftPicks.pick.number, { pick: dp.pick })
		: dp.projectedPick === undefined
			? copy.draftPicks.pick.unknown
			: fill(copy.draftPicks.pick.projected, { pick: dp.projectedPick });

const PickNumber = ({ dp }: { dp: DraftPickRow }) =>
	dp.pick > 0 ? (
		<b>{pickText(dp)}</b>
	) : (
		<Tip tip={copy.draftPicks.projectedTip}>
			<span>{pickText(dp)}</span>
		</Tip>
	);

const lastTrade = (dp: DraftPickRow) => dp.trades?.at(-1);

const WithMark = ({
	tid,
	muted,
	children,
}: {
	tid: number;
	muted?: boolean;
	children: ReactNode;
}) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<Text tone={muted ? "muted" : undefined} className="ds-team">
			<TeamMark team={markOfInfo(teamInfoCache[tid])} size="sm" />
			<span>{children}</span>
		</Text>
	);
};

const TradedAway = ({ dp }: { dp: DraftPickRow }) => {
	const trade = lastTrade(dp);
	const text = fill(copy.draftPicks.tradedTo, { abbrev: dp.abbrev });
	return (
		<WithMark tid={dp.tid} muted>
			{trade ? (
				<a href={helpers.leagueUrl(["trade_summary", trade.eid])}>{text}</a>
			) : (
				text
			)}
		</WithMark>
	);
};

const FutureHeld = ({ dp, tid }: { dp: DraftPickRow; tid: number }) =>
	dp.originalTid === tid ? (
		<Text tone="muted">{copy.draftPicks.ownPick}</Text>
	) : (
		<WithMark tid={dp.originalTid}>
			{fill(copy.draftPicks.from, { abbrev: dp.originalAbbrev })}
		</WithMark>
	);

const NextHeld = ({ dp, tid }: { dp: DraftPickRow; tid: number }) => (
	<>
		<PickNumber dp={dp} />
		{dp.originalTid !== tid ? (
			<Text tone="sub">
				{fill(copy.draftPicks.from, { abbrev: dp.originalAbbrev })}
			</Text>
		) : null}
	</>
);

const HeldPick = ({
	dp,
	tid,
	upcoming,
}: {
	dp: DraftPickRow;
	tid: number;
	upcoming: boolean;
}) => (
	<>
		{upcoming || dp.pick > 0 ? (
			<NextHeld dp={dp} tid={tid} />
		) : (
			<FutureHeld dp={dp} tid={tid} />
		)}
		{dp.note ? <Text tone="sub">{dp.note}</Text> : null}
	</>
);

const HoldingLine = ({
	holding,
	tid,
	upcoming,
}: {
	holding: Holding;
	tid: number;
	upcoming: boolean;
}) =>
	holding.held ? (
		<HeldPick dp={holding.dp} tid={tid} upcoming={upcoming} />
	) : (
		<TradedAway dp={holding.dp} />
	);

const RoundCell = ({
	holdings,
	upcoming,
	tid,
}: {
	holdings: Holding[];
	upcoming: boolean;
	tid: number;
}) =>
	holdings.length === 0 ? (
		<Text tone="muted">–</Text>
	) : (
		<>
			{holdings.map((holding) => (
				<div key={holding.dp.dpid}>
					<HoldingLine holding={holding} tid={tid} upcoming={upcoming} />
				</div>
			))}
		</>
	);

const columns = (years: DraftYear[], tid: number): Column<DraftYear>[] => [
	{
		key: "season",
		...copy.terms.draft,
		align: "left",
		cell: (year) => <b>{seasonLabel(year.season)}</b>,
	},
	...(years[0]?.rounds ?? []).map((_, i): Column<DraftYear> => ({
		key: `round-${i + 1}`,
		label: fill(copy.draftPicks.round, { round: i + 1 }),
		align: "left",
		cell: (year) => (
			<RoundCell
				holdings={year.rounds[i] ?? []}
				upcoming={year.upcoming}
				tid={tid}
			/>
		),
	})),
];

// The team's own picks follow its own record, so its power rank is the projection behind most of the page
const strengthItem = (props: Props, count: number): StatItem | undefined => {
	const own = [...props.draftPicks, ...props.draftPicksOutgoing].find(
		(dp) => dp.originalTid === props.tid,
	);
	if (!own || !Number.isFinite(own.powerRanking)) {
		return undefined;
	}
	return {
		label: copy.draftPicks.tiles.powerRank,
		value: (
			<span className={TREND_CLASS[rankTrend(own.powerRanking, count)]}>
				{helpers.ordinal(own.powerRanking)}
			</span>
		),
		note: helpers.formatRecord(own.record),
	};
};

const useSummary = (props: Props): StatItem[] => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const count = teamInfoCache.filter((t) => !t.disabled).length;
	const strength = strengthItem(props, count);
	const acquired = props.draftPicks.filter(
		(dp) => dp.originalTid !== props.tid,
	);
	return [
		{
			label: copy.draftPicks.tiles.owned,
			value: String(props.draftPicks.length),
		},
		{
			label: copy.draftPicks.tiles.firstRounders,
			value: String(props.draftPicks.filter((dp) => dp.round === 1).length),
		},
		{ label: copy.draftPicks.tiles.acquired, value: String(acquired.length) },
		{
			label: copy.draftPicks.tiles.tradedAway,
			value: String(props.draftPicksOutgoing.length),
		},
		...(strength ? [strength] : []),
	];
};

const PicksTeamSelect = ({ tid }: { tid: number }) => (
	<TeamSelect
		value={tid}
		onChange={(_, slug) => navigateLeague(["draft_picks", slug])}
	/>
);

const PicksHeader = ({ props }: { props: Props }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[props.tid];
	const summary = <StatGrid items={useSummary(props)} size="sm" />;
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(info)} size="xl" />}
			context={info ? `${info.region} ${info.name}` : undefined}
			title={copy.draftPicks.pageTitle}
			actions={<PicksTeamSelect tid={props.tid} />}
			summary={summary}
			tabs={<DraftTabs value="draft_picks" />}
		/>
	);
};

// One team's draft capital by year and round: which picks it holds, where each should land, and which it gave up
const DraftPicks = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	useTitleBar({ title: copy.draftPicks.pageTitle, hideBar: true });
	const colors = teamInfoCache[props.tid]?.colors ?? [];
	const years = draftYears(props.draftPicks, props.draftPicksOutgoing);
	return (
		<Page accent={teamAccentVars(colors)}>
			<PicksHeader props={props} />
			<Panel title={copy.draftPicks.capital} flush>
				<Table
					columns={columns(years, props.tid)}
					rows={years}
					rowKey={(year) => String(year.season)}
					empty={copy.draftPicks.empty}
				/>
			</Panel>
		</Page>
	);
};

export default DraftPicks;
