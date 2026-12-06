import type { ReactNode } from "react";
import { Cluster, TeamMark, Text, Tip, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import type { DraftPickRow, DraftYear, Holding } from "./model.ts";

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
		<Cluster gap="sm">
			<TeamMark team={markOfInfo(teamInfoCache[tid])} size="sm" />
			<Text tone={muted ? "muted" : undefined}>{children}</Text>
		</Cluster>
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

export const pickColumns = (
	years: DraftYear[],
	tid: number,
): Column<DraftYear>[] => [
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
