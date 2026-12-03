import { signed } from "@fne/kernel";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName, teamUrl } from "../../util/links.ts";
import type { ReactNode } from "react";
import { getCols } from "../../util/getCols.ts";
import { mostCols } from "./columns.ts";
import { Table, Page, Panel, usePages, type Column, Text } from "@fne/ui";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import GOATFormula from "./GOATFormula.tsx";
import { getValue } from "./getValue.ts";
import {
	draftText,
	goatText,
	seasonStats,
	showsPeak,
	statusText,
	type ExtraCol,
	type MostView,
	type Ranked,
} from "./model.ts";

const PAGE = 25;

type Ctx = { view: MostView; challengeNoRatings: boolean };

const teamLink = (value: { tid: number; abbrev: string }) => (
	<a href={teamUrl("team_history", value.tid)}>{value.abbrev}</a>
);

const extraValue = (p: Ranked, col: ExtraCol, ctx: Ctx): ReactNode => {
	const read = <Value,>() => getValue<Value>(p, col.key);
	if (col.colName === "Amount") {
		return helpers.formatCurrency(read<number>() / 1000, "M");
	}
	if (col.colName === "Prog") {
		return signed(read<number>(), 0);
	}
	if (col.colName === "GOAT") {
		return goatText(read<number>());
	}
	if (col.colName.startsWith("stat:")) {
		return helpers.roundStat(read<number>(), col.colName.slice("stat:".length));
	}
	if (col.colName === "Team") {
		return teamLink(read<{ tid: number; abbrev: string }>());
	}
	return col.colName === "Ovr" && !showsPeak(p, ctx.challengeNoRatings)
		? ""
		: read<ReactNode>();
};

const extraColumns = (ctx: Ctx): Column<Ranked>[] =>
	ctx.view.extraCols.map((col, i) => {
		const info = getCols([col.colName], {}, mostCols)[0]!;
		return {
			key: `extra${i}`,
			label: col.colName === "Ovr" ? copy.most.columns.peakAbility : info.title,
			tip: info.desc,
			cell: (p) =>
				i === 0 ? (
					<strong>{extraValue(p, col, ctx)}</strong>
				) : (
					extraValue(p, col, ctx)
				),
		};
	});

const statColumns = (ctx: Ctx): Column<Ranked>[] => {
	const season = seasonStats(ctx.view);
	return ctx.view.stats.map((stat) => {
		const info = getCols([`stat:${stat}`])[0]!;
		return {
			key: stat,
			label: info.title,
			tip: fill(copy.most.statTip, {
				desc: info.desc ?? info.title,
				scope: season ? copy.most.thatSeason : copy.most.career,
			}),
			...(stat === "keyStats" ? { align: "left" as const, wrap: true } : {}),
			cell: (p) => {
				const source = season ? p.bestStats : p.careerStats;
				return !p.bestStats.season ? "" : helpers.roundStat(source[stat], stat);
			},
		};
	});
};

const playerColumn: Column<Ranked> = {
	key: "player",
	label: copy.terms.player.label,
	align: "left",
	cell: (p) => (
		<PlayerCell
			pid={p.pid}
			name={fullName(p)}
			sub={[p.bestPos, draftText(p), statusText(p)]}
		/>
	),
};

const bestColumn: Column<Ranked> = {
	key: "best",
	label: copy.terms.bestSeason.label,
	align: "left",
	cell: (p) =>
		!p.bestStats.season ? (
			""
		) : (
			<>
				{p.bestStats.season}
				<Text tone="sub">{p.bestStats.abbrev}</Text>
			</>
		),
};

const peakColumn = (ctx: Ctx): Column<Ranked> => ({
	key: "peak",
	label: copy.league.shared.peak,
	tip: copy.most.columns.peakTip,
	cell: (p) => (showsPeak(p, ctx.challengeNoRatings) ? p.peakOvr : ""),
});

const columns = (ctx: Ctx): Column<Ranked>[] => [
	{ key: "rank", label: copy.league.shared.rank, cell: (p) => p.rank },
	playerColumn,
	...extraColumns(ctx),
	bestColumn,
	peakColumn(ctx),
	...statColumns(ctx),
];

const Formula = ({ view }: { view: MostView }) =>
	(view.type === "goat" || view.type === "goat_season") && view.extraProps ? (
		<Panel title={copy.most.formula}>
			<GOATFormula
				key={view.type}
				customAwards={view.extraProps.customAwards}
				formula={view.extraProps.formula}
				oldAwards={view.extraProps.oldAwards}
				simpleAwards={view.extraProps.simpleAwards}
				stats={view.extraProps.stats}
				type={view.type === "goat_season" ? "season" : "career"}
			/>
		</Panel>
	) : null;

// One ranked list of players from the league's history, with the figure that ranks them first
const Most = (view: MostView) => {
	useTitleBar({
		title: view.title,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	const { shown, pager } = usePages(view.players, PAGE);
	return (
		<Page>
			<FrivolityHeader
				title={view.title}
				details={
					view.description
						? [<SafeHtml key="d" dirty={view.description} />]
						: undefined
				}
			/>
			<Formula view={view} />
			<Panel
				title={copy.terms.players.label}
				meta={copy.league.shared.playedForYouTint}
				flush
			>
				<Table
					columns={columns({ view, challengeNoRatings })}
					rows={shown}
					rowKey={(p) => `${p.pid}-${p.rank}`}
					isSubject={(p) => p.statsTids.includes(userTid)}
					dense
					empty={copy.most.none}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default Most;
