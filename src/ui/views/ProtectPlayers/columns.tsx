import type { View } from "@fne/contract";
import { Checkbox, type Column } from "@fne/ui";
import { formatRatingRange } from "../../../common/ratingRange.ts";
import { money } from "../../components/domain/money.ts";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { ageColumn, identityColumn } from "../FreeAgents/columns.tsx";

type Props = View<"protectPlayers">;

export type ProtectRow = Omit<Props["players"][number], "watch"> & {
	name: string;
	pos: string;
	watch: boolean;
};

export const rowsOf = (players: Props["players"]): ProtectRow[] =>
	players.map((p) => ({
		...p,
		name: `${p.firstName} ${p.lastName}`,
		pos: p.ratings.pos,
		watch: Boolean(p.watch),
	}));

type Stat = keyof Props["players"][number]["stats"];

type Selection = {
	protectedPids: number[];
	canAdd: boolean;
	onChange: (pids: number[]) => void;
};

const toggled = (pids: number[], pid: number) =>
	pids.includes(pid) ? pids.filter((other) => other !== pid) : [...pids, pid];

const protectColumn = ({
	protectedPids,
	canAdd,
	onChange,
}: Selection): Column<ProtectRow> => ({
	key: "protect",
	label: copy.protectPlayers.columns.protect,
	align: "left",
	cell: (p) => (
		<Checkbox
			label={fill(copy.protectPlayers.protectLabel, { name: p.name })}
			checked={protectedPids.includes(p.pid)}
			disabled={!canAdd && !protectedPids.includes(p.pid)}
			onChange={() => onChange(toggled(protectedPids, p.pid))}
		/>
	),
});

const ratingColumns = (): Column<ProtectRow>[] => [
	{
		key: "ovr",
		...copy.terms.ability,
		cell: ({ ratings }) => formatRatingRange(ratings.ovr, ratings.ovrRange),
		sortValue: ({ ratings }) => ratings.ovr,
	},
	{
		key: "pot",
		...copy.terms.potential,
		cell: ({ ratings }) => formatRatingRange(ratings.pot, ratings.potRange),
		sortValue: ({ ratings }) => ratings.pot,
	},
];

const statValue = (p: ProtectRow, stat: Stat, totals = false) =>
	helpers.roundStat(p.stats[stat], stat, totals);

const statColumns = (): Column<ProtectRow>[] => [
	{
		key: "years",
		...copy.protectPlayers.columns.years,
		cell: (p) => statValue(p, "yearsWithTeam"),
		sortValue: (p) => p.stats.yearsWithTeam,
	},
	{
		key: "gp",
		...copy.terms.gamesPlayed,
		cell: (p) => statValue(p, "gp", true),
		sortValue: (p) => p.stats.gp,
	},
	{
		key: "keyStats",
		label: copy.protectPlayers.columns.keyStats,
		align: "left",
		cell: (p) => statValue(p, "keyStats"),
	},
	{
		key: "av",
		...copy.terms.av,
		cell: (p) => statValue(p, "av"),
		sortValue: (p) => p.stats.av,
	},
];

export const protectColumns = (
	selection: Selection,
	showRatings: boolean,
): Column<ProtectRow>[] => [
	protectColumn(selection),
	{ ...identityColumn<ProtectRow>(), fill: true },
	ageColumn<ProtectRow>(),
	...(showRatings ? ratingColumns() : []),
	{
		key: "contract",
		...copy.terms.contract,
		cell: (p) => money(p.contract.amount),
		sortValue: (p) => p.contract.amount,
	},
	{
		key: "exp",
		...copy.terms.through,
		cell: (p) => p.contract.exp,
		sortValue: (p) => p.contract.exp,
	},
	...statColumns(),
	{
		key: "acquired",
		label: copy.protectPlayers.columns.acquired,
		align: "left",
		cell: (p) => <SafeHtml dirty={p.latestTransaction} />,
		sortValue: (p) => p.latestTransactionSeason,
	},
];
