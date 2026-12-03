import { type Range } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import {
	type DepthPlayer,
	type FootballDepth,
	formatProfileValue,
	gradeLabel,
	rangeLabel,
	starterReference,
} from "@fne/football";
import { getCols } from "../../util/getCols.ts";
import { Tip, type Column, Text } from "@fne/ui";
import { gradeText, gradeTitle, rangeTitle } from "../../util/gradeText.ts";
import { helpers } from "../../util/helpers.ts";
import { SlotAbility } from "../Player/Fit.tsx";
import { isReturner, slotName } from "./model.ts";

export type TableMode = "ratings" | "stats";

type Context = Pick<
	FootballDepth,
	"pos" | "starters" | "slotOvrs" | "ratingKeys" | "ratingRefs" | "statColumns"
> & { indexOf: (p: DepthPlayer) => number };

const availability = (p: DepthPlayer) =>
	p.injury
		? fill(copy.depth.availability, {
				games: countText(
					p.injury.gamesRemaining,
					copy.players.shared.units.game,
				),
			})
		: "";

const PlayerCell = ({ p }: { p: DepthPlayer }) => (
	<>
		<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
		<Text tone="sub">
			{fill(copy.players.shared.age, { age: p.age })}
			{availability(p)}
		</Text>
	</>
);

// Only a starter out of position changes who plays, so the backups listed elsewhere stay plain
const PosCell = ({
	p,
	pos,
	starter,
}: {
	p: DepthPlayer;
	pos: string;
	starter: boolean;
}) =>
	p.pos === pos || isReturner(pos) || !starter ? (
		<>{p.pos}</>
	) : (
		<Tip tip={fill(copy.depth.outOfPositionTip, { listed: p.pos, pos })}>
			<span className="ds-loss">{p.pos}</span>
		</Tip>
	);

// An attribute is graded against the position's average starter, and returners, who have no position of their own, keep the plain range
const RatingCell = ({
	rating,
	reference,
}: {
	rating: Range;
	reference: number | undefined;
}) => {
	if (reference === undefined) {
		return <>{rangeLabel(rating)}</>;
	}
	const grade = gradeLabel(rating, reference);
	return (
		<Tip
			tip={fill(copy.players.shared.gradeTip, {
				grade: gradeTitle(grade),
				range: rangeTitle(rating.lo, rating.hi),
			})}
		>
			<b className="ds-grade">{gradeText(grade)}</b>
		</Tip>
	);
};

const ratingName = (key: string) => {
	const col = getCols([`rating:${key}`])[0];
	return { label: col?.title ?? key, name: col?.desc ?? key };
};

const baseColumns = (ctx: Context): Column<DepthPlayer>[] => [
	{
		key: "slot",
		label: copy.depth.columns.slot,
		align: "left",
		cell: (p) => slotName(ctx.pos, ctx.indexOf(p)),
	},
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: (p) => <PlayerCell p={p} />,
	},
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (p) => (
			<PosCell p={p} pos={ctx.pos} starter={ctx.indexOf(p) < ctx.starters} />
		),
	},
	{
		key: "ability",
		label: copy.terms.ability.label,
		tip: copy.players.shared.slotTip,
		align: "left",
		cell: (p) => (
			<SlotAbility
				row={p.ability}
				reference={starterReference(ctx.slotOvrs, ctx.starters)}
			/>
		),
	},
];

const ratingColumns = (ctx: Context): Column<DepthPlayer>[] =>
	ctx.ratingKeys.map((key) => {
		const { label, name } = ratingName(key);
		return {
			key: `rating-${key}`,
			label,
			tip: name,
			align: "center",
			cell: (p) => (
				<RatingCell rating={p.ratings[key]!} reference={ctx.ratingRefs[key]} />
			),
		};
	});

const statColumns = (ctx: Context): Column<DepthPlayer>[] => [
	{ key: "gp", ...copy.terms.gamesPlayed, cell: (p) => p.gp },
	{ key: "gs", ...copy.terms.gamesStarted, cell: (p) => p.gs },
	...ctx.statColumns.map((column) => ({
		key: `stat-${column.key}`,
		label: column.short,
		tip: column.label,
		cell: (p: DepthPlayer) =>
			formatProfileValue(p.stats[column.key] ?? 0, column.format),
	})),
];

export const depthColumns = (
	ctx: Context,
	mode: TableMode,
): Column<DepthPlayer>[] => [
	...baseColumns(ctx),
	...(mode === "ratings" ? ratingColumns(ctx) : statColumns(ctx)),
];
