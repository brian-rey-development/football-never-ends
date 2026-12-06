import type { WorkerApi } from "@fne/contract";
import { Icon, StateMark, Tag, type Column } from "@fne/ui";
import { PLAYER } from "../../../common/constants.ts";
import { formatRatingRange } from "../../../common/ratingRange.ts";
import { wrappedAgeAtDeath } from "../../components/AgeAtDeath.tsx";
import { PlayerCell } from "../../components/Cells.tsx";
import {
	wrappedContractAmount,
	wrappedContractExp,
} from "../../components/contract.tsx";
import { TeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";
import { copy, fill } from "../../copy.ts";
import { getCol } from "../../util/getCols.ts";
import { helpers } from "../../util/helpers.ts";
import type { getFilterInfo } from "./filterEditing.ts";

type Player = Awaited<
	ReturnType<WorkerApi["main"]["advancedPlayerSearch"]>
>[number];
type FilterInfo = ReturnType<typeof getFilterInfo>;

export type ResultRow = { index: number; player: Player };

export type ColumnsContext = {
	challengeNoRatings: boolean;
	currentSeasonOnly: boolean;
	singleSeason: "singleSeason" | "totals";
	statType: string;
	extraInfos: FilterInfo[];
};

const showRatingsOf = (p: Player, ctx: ColumnsContext) =>
	!ctx.challengeNoRatings || p.tid === PLAYER.RETIRED;

const seasonText = (p: Player) => {
	const { seasonStart, seasonEnd } = p.stats;
	if (seasonStart === undefined || seasonEnd === undefined) {
		return p.ratings.season;
	}
	return seasonStart === seasonEnd ? seasonEnd : `${seasonStart}-${seasonEnd}`;
};

const PlayerMarks = ({ p }: { p: Player }) => (
	<>
		{p.watch ? (
			<StateMark icon="starFilled" label={copy.players.shared.onWatchlist} />
		) : null}
		{p.injury && p.injury.gamesRemaining > 0 ? (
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

const NameCell = ({ p }: { p: Player }) => (
	<PlayerCell
		pid={p.pid}
		name={`${p.firstName} ${p.lastName}`}
		marks={<PlayerMarks p={p} />}
		sub={[
			p.stats.jerseyNumber
				? fill(copy.advancedPlayerSearch.jersey, {
						number: p.stats.jerseyNumber,
					})
				: undefined,
		]}
	/>
);

const ageOf = (p: Player, ctx: ColumnsContext) =>
	ctx.singleSeason === "totals" ? (p.ageAtDeath ?? p.age) : p.age;

const expiryCell = (p: Player, ctx: ColumnsContext) => {
	const { exp } = p.contract;
	return p.contract.amount > 0 && ctx.currentSeasonOnly && exp !== undefined
		? wrappedContractExp({ draft: p.draft, contract: { ...p.contract, exp } })
				.value
		: null;
};

const labelOf = (colKey: string) => {
	const col = getCol(colKey);
	return { label: col.title, tip: col.desc };
};

const ratingCell = (
	p: Player,
	ctx: ColumnsContext,
	estimate: number | undefined,
	range: readonly [number, number] | undefined,
) => {
	if (!showRatingsOf(p, ctx)) {
		return null;
	}
	return range ? formatRatingRange(estimate, range) : estimate;
};

const defaultColumns = (ctx: ColumnsContext): Column<ResultRow>[] => [
	{
		key: "Name",
		...labelOf("Name"),
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: ({ player }) => `${player.lastName} ${player.firstName}`,
		cell: ({ player }) => <NameCell p={player} />,
	},
	{
		key: "Pos",
		...labelOf("Pos"),
		align: "left",
		ascendingFirst: true,
		sortValue: ({ player }) => player.ratings.pos,
		cell: ({ player }) => player.ratings.pos,
	},
	{
		key: "Team",
		...labelOf("Team"),
		align: "left",
		ascendingFirst: true,
		sortValue: ({ player }) => player.stats.abbrev,
		cell: ({ player }) => (
			<TeamAbbrevLink
				tid={player.stats.tid}
				abbrev={player.stats.abbrev}
				season={player.stats.seasonEnd ?? player.stats.season}
			/>
		),
	},
	{
		key: "Age",
		...labelOf("Age"),
		ascendingFirst: true,
		sortValue: ({ player }) => ageOf(player, ctx),
		cell: ({ player }) =>
			ctx.singleSeason === "totals"
				? wrappedAgeAtDeath(player.age, player.ageAtDeath).value
				: player.age,
	},
	{
		key: "Contract",
		...labelOf("Contract"),
		sortValue: ({ player }) => player.contract.amount,
		cell: ({ player }) =>
			player.contract.amount > 0 ? wrappedContractAmount(player).value : null,
	},
	{
		key: "Exp",
		...labelOf("Exp"),
		ascendingFirst: true,
		sortValue: ({ player }) => player.contract.exp,
		cell: ({ player }) => expiryCell(player, ctx),
	},
	{
		key: "Season",
		...labelOf("Season"),
		ascendingFirst: true,
		sortValue: ({ player }) => player.stats.seasonEnd ?? player.ratings.season,
		cell: ({ player }) => seasonText(player),
	},
	{
		key: "Ovr",
		...labelOf("Ovr"),
		sortValue: ({ player }) => player.ratings.ovr,
		cell: ({ player: p }) =>
			ratingCell(p, ctx, p.ratings.ovr, p.ratings.ovrRange),
	},
	{
		key: "Pot",
		...labelOf("Pot"),
		sortValue: ({ player }) => player.ratings.pot,
		cell: ({ player: p }) =>
			ratingCell(p, ctx, p.ratings.pot, p.ratings.potRange),
	},
];

const extraValue = (p: Player, info: FilterInfo, ctx: ColumnsContext) =>
	info.category === "ratings" && !showRatingsOf(p, ctx)
		? undefined
		: info.getValue(p, ctx.singleSeason);

const extraColumn = (
	info: FilterInfo,
	ctx: ColumnsContext,
): Column<ResultRow> => ({
	key: info.colKey,
	...labelOf(info.colKey),
	align: info.valueType === "string" ? "left" : "right",
	ascendingFirst: info.valueType === "string",
	sortValue: ({ player }) => extraValue(player, info, ctx),
	cell: ({ player }) => {
		const value = extraValue(player, info, ctx);
		return info.category === "bio" || info.category === "ratings"
			? value
			: helpers.roundStat(value, info.key, ctx.statType === "totals");
	},
});

export const resultColumns = (ctx: ColumnsContext): Column<ResultRow>[] => [
	...defaultColumns(ctx),
	...ctx.extraInfos.map((info) => extraColumn(info, ctx)),
];
