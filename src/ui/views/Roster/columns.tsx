import { pct } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import {
	type FootballRoster,
	type RosterPlayer,
	type RosterStatColumn,
	type RosterTrend,
	formatProfileValue,
	positionIndex,
} from "@fne/football";
import {
	Icon,
	IconText,
	StateMark,
	Tag,
	type Column,
	type IconName,
	Text,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import { capShare, slotOf, type RosterTab, type SortValue } from "./model.ts";
import { money } from "../../components/domain/money.ts";

export type RosterColumn = Column<RosterPlayer> & {
	name: string;
	sortValue?: (p: RosterPlayer) => SortValue;
};

const TREND_TEXT: Record<RosterTrend, string> = {
	up: copy.roster.columns.trend.improving,
	flat: copy.roster.columns.trend.steady,
	down: copy.roster.columns.trend.declining,
};

const TREND_ICON: Record<RosterTrend, IconName> = {
	up: "arrowUp",
	flat: "steady",
	down: "arrowDown",
};

const TrendCell = ({ trend }: { trend: RosterTrend | undefined }) =>
	trend ? (
		<IconText icon={TREND_ICON[trend]}>{TREND_TEXT[trend]}</IconText>
	) : (
		copy.roster.columns.firstSeason
	);

const TREND_ORDER: Record<RosterTrend, number> = { down: 0, flat: 1, up: 2 };

const NO_GAMES = "–";

// A contract in its last season is the one a GM has to act on before it lapses
const EXPIRING = 1;

const PlayerCell = ({ p }: { p: RosterPlayer }) => (
	<>
		<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
		{p.watch ? (
			<StateMark icon="starFilled" label={copy.players.shared.onWatchlist} />
		) : null}
		{p.untradable ? <StateMark icon="lock" label={p.untradableMsg} /> : null}
		{p.injury ? (
			<>
				{" "}
				<Tag tone="alert">
					<Icon name="injury" />
					{fill(copy.players.shared.out, { games: p.injury.gamesRemaining })}
				</Tag>
			</>
		) : null}
	</>
);

const statusText = (p: RosterPlayer) =>
	p.injury
		? fill(copy.roster.columns.statusOut, {
				type: p.injury.type,
				games: p.injury.gamesRemaining,
			})
		: copy.players.shared.healthy;

const generalColumns = (roster: FootballRoster): RosterColumn[] => [
	{
		key: "player",
		name: copy.terms.player.label,
		label: copy.terms.player.label,
		align: "left",
		fill: true,
		cell: (p) => <PlayerCell p={p} />,
		sortable: true,
		ascendingFirst: true,
		sortValue: (p) => p.name,
	},
	{
		key: "pos",
		name: copy.terms.pos.label,
		label: copy.terms.pos.label,
		align: "left",
		cell: (p) => <Text tone="muted">{p.pos}</Text>,
		sortable: true,
		ascendingFirst: true,
		sortValue: (p) => positionIndex(p.pos),
	},
	{
		key: "age",
		name: copy.terms.age.label,
		label: copy.terms.age.label,
		cell: (p) => p.age,
		sortable: true,
		ascendingFirst: true,
		sortValue: (p) => p.age,
	},
	{
		key: "ovr",
		name: copy.terms.currentRole.label,
		label: copy.roster.columns.ovr,
		tip: copy.roster.columns.abilityTip,
		align: "left",
		cell: (p) => (
			<RoleCell range={p.ovr} starterOvr={slotOf(roster, p.pos)?.starterOvr} />
		),
		sortable: true,
		sortValue: (p) => p.ovr.est,
	},
	{
		key: "pot",
		name: copy.terms.potentialRole.label,
		label: copy.roster.columns.pot,
		tip: copy.terms.potentialRole.tip,
		align: "left",
		cell: (p) => (
			<RoleCell
				range={p.pot}
				starterOvr={slotOf(roster, p.pos)?.starterOvr}
				unknownTip={UNKNOWN_POT_TITLE}
			/>
		),
		sortable: true,
		sortValue: (p) => p.pot?.est ?? -1,
	},
	{
		key: "trend",
		name: copy.roster.columns.trendName,
		label: copy.roster.columns.trendName,
		tip: copy.roster.columns.trendTip,
		align: "left",
		cell: (p) => <TrendCell trend={p.trend} />,
		sortable: true,
		sortValue: (p) => (p.trend ? TREND_ORDER[p.trend] : -1),
	},
];

const yearsLeft = (p: RosterPlayer, season: number) =>
	Math.max(1, p.exp - season + 1);

const contractColumns = (
	roster: FootballRoster,
	season: number,
): RosterColumn[] => [
	{
		key: "capHit",
		name: copy.roster.columns.capHitName,
		label: copy.roster.columns.capHit,
		tip: copy.roster.columns.capHitTip,
		cell: (p) => money(p.salary),
		sortable: true,
		sortValue: (p) => p.salary,
	},
	{
		key: "capShare",
		name: copy.roster.columns.shareOfCap,
		label: copy.roster.columns.capPct,
		cell: (p) => pct(capShare(p.salary, roster), 1),
		sortable: true,
		sortValue: (p) => p.salary,
	},
	{
		key: "years",
		name: copy.roster.columns.yearsLeftName,
		label: copy.roster.columns.years,
		tip: copy.roster.columns.yearsTip,
		cell: (p) => {
			const left = yearsLeft(p, season);
			return left === EXPIRING ? <Text tone="worse">{left}</Text> : left;
		},
		sortable: true,
		ascendingFirst: true,
		sortValue: (p) => yearsLeft(p, season),
	},
	{
		key: "exp",
		name: copy.roster.columns.contractThrough,
		label: copy.terms.through.label,
		cell: (p) => p.exp,
		sortable: true,
		ascendingFirst: true,
		sortValue: (p) => p.exp,
	},
	{
		key: "tenure",
		name: copy.roster.columns.seasonsWithTeam,
		label: copy.roster.columns.withTeam,
		cell: (p) => p.yearsWithTeam,
		sortable: true,
		sortValue: (p) => p.yearsWithTeam,
	},
	{
		key: "draft",
		name: copy.terms.draft.label,
		label: copy.terms.draft.label,
		align: "left",
		cell: (p) => p.draft,
		sortable: true,
		ascendingFirst: true,
		sortValue: (p) => p.draft,
	},
];

const usageColumns = (): RosterColumn[] => [
	{
		key: "gp",
		name: copy.terms.games.label,
		...copy.terms.gamesPlayed,
		cell: (p) => p.gp,
		sortable: true,
		sortValue: (p) => p.gp,
	},
	{
		key: "gs",
		name: copy.roster.columns.starts,
		...copy.terms.gamesStarted,
		cell: (p) => p.gs,
		sortable: true,
		sortValue: (p) => p.gs,
	},
	{
		key: "av",
		name: copy.roster.columns.approximateValue,
		...copy.terms.av,
		cell: (p) => p.av,
		sortable: true,
		sortValue: (p) => p.av,
	},
];

const healthColumns = (): RosterColumn[] => [
	{
		key: "status",
		name: copy.terms.status.label,
		label: copy.terms.status.label,
		align: "left",
		cell: statusText,
		sortable: true,
		sortValue: (p) => p.injury?.gamesRemaining ?? 0,
	},
	{
		key: "missed",
		name: copy.roster.columns.missedName,
		label: copy.roster.columns.missed,
		tip: copy.roster.columns.missedTip,
		cell: (p) => p.gamesMissed,
		sortable: true,
		sortValue: (p) => p.gamesMissed,
	},
	{
		key: "careerInjuries",
		name: copy.roster.columns.careerInjuriesName,
		label: copy.roster.columns.injuries,
		tip: copy.roster.columns.injuriesTip,
		cell: (p) => p.careerInjuries,
		sortable: true,
		sortValue: (p) => p.careerInjuries,
	},
];

export const statColumn = (column: RosterStatColumn): RosterColumn => ({
	key: column.key,
	name: column.label,
	label: column.short,
	tip: column.short === column.label ? undefined : column.label,
	cell: (p) =>
		p.gp === 0
			? NO_GAMES
			: formatProfileValue(p.stats[column.key] ?? 0, column.format),
	sortable: true,
	sortValue: (p) => p.stats[column.key] ?? 0,
});

export const columnCatalog = (
	roster: FootballRoster,
	season: number,
): RosterColumn[] => [
	...generalColumns(roster),
	...contractColumns(roster, season),
	...usageColumns(),
	...healthColumns(),
];

export const DEFAULT_COLUMNS: Record<
	Exclude<RosterTab, "performance">,
	string[]
> = {
	overview: ["player", "pos", "age", "ovr", "capHit", "years"],
	contracts: [
		"player",
		"pos",
		"age",
		"ovr",
		"capHit",
		"capShare",
		"years",
		"exp",
		"draft",
	],
	development: ["player", "pos", "age", "ovr", "pot", "trend", "tenure"],
	health: ["player", "pos", "age", "status", "missed", "careerInjuries", "gp"],
	custom: ["player", "pos", "age", "ovr", "capHit", "years", "av"],
};

export const pickColumns = (catalog: RosterColumn[], keys: string[]) =>
	keys.flatMap((key) => catalog.find((column) => column.key === key) ?? []);
