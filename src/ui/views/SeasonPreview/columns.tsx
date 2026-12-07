import { signed, rangeFromTuple } from "@fne/kernel";
import { teamUrl } from "../../util/links.ts";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import { DivergingBar, type Column } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import {
	AbilityCell,
	RoleCell,
	UNKNOWN_POT_TITLE,
} from "../../components/ScoutedRange.tsx";
import {
	abilityOf,
	lastSeasonText,
	pickOrder,
	pickText,
	playerName,
	potentialOf,
	roundedChange,
	teamName,
	type PreviewPlayer,
	type PreviewTeam,
} from "./model.ts";
import { copy } from "../../copy.ts";

export type Ctx = {
	season: number;
	showRatings: boolean;
	hasHistory: boolean;
	starterOvrs: Record<string, number | undefined>;
	userTid: number;
	changeMax: number;
};

const changeColumn = <Row extends PreviewTeam>(ctx: Ctx): Column<Row> => ({
	key: "dovr",
	label: copy.seasonPreview.columns.change,
	tip: copy.seasonPreview.columns.changeTip,
	sortValue: (t) => roundedChange(t.dovr),
	cell: (t) => {
		const change = roundedChange(t.dovr);
		return (
			<>
				<DivergingBar
					value={change}
					max={ctx.changeMax}
					tone={t.tid === ctx.userTid ? "accent" : "grey"}
				/>
				{signed(change, 0)}
			</>
		);
	},
});

const ratingColumns = <Row extends PreviewTeam>(ctx: Ctx): Column<Row>[] => {
	if (!ctx.showRatings) {
		return [];
	}
	const rating: Column<Row> = {
		key: "ovr",
		label: copy.powerRankings.columns.rating,
		tip: copy.seasonPreview.columns.ratingTip,
		sortValue: (t) => rangeFromTuple(t.ovr, t.ovrRange)?.est,
		cell: (t) => <AbilityCell range={rangeFromTuple(t.ovr, t.ovrRange)} />,
	};
	return ctx.hasHistory ? [rating, changeColumn<Row>(ctx)] : [rating];
};

export const teamColumns = <Row extends PreviewTeam>(
	ctx: Ctx,
): Column<Row>[] => [
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		ascendingFirst: true,
		sortValue: teamName,
		cell: (t) => (
			<TeamCell tid={t.tid} name={{ text: teamName(t) }} season={ctx.season} />
		),
	},
	...ratingColumns<Row>(ctx),
	...(ctx.hasHistory
		? [
				{
					key: "last",
					label: copy.seasonPreview.columns.lastSeason,
					align: "left",
					cell: lastSeasonText,
				} satisfies Column<Row>,
			]
		: []),
];

export const keyPlayersColumn: Column<PreviewTeam> = {
	key: "players",
	label: copy.seasonPreview.columns.bestPlayers,
	align: "left",
	cell: (t) =>
		t.players.map((p, i) => (
			<span key={p.pid}>
				{i > 0 ? ", " : null}
				<a href={helpers.leagueUrl(["player", p.pid])}>{playerName(p)}</a>
			</span>
		)),
};

const StarCell = ({ p }: { p: PreviewPlayer }) => (
	<PlayerCell
		pid={p.pid}
		name={playerName(p)}
		sub={[p.ratings.pos, p.abbrev]}
	/>
);

const abilityColumns = <Row extends PreviewPlayer>(ctx: Ctx): Column<Row>[] =>
	ctx.showRatings
		? [
				{
					key: "ability",
					label: copy.terms.currentRole.label,
					sortValue: (p) => abilityOf(p)?.est,
					cell: (p) => (
						<RoleCell
							range={abilityOf(p)}
							starterOvr={ctx.starterOvrs[p.ratings.pos]}
						/>
					),
				},
				{
					key: "potential",
					label: copy.terms.potentialRole.label,
					sortValue: (p) => potentialOf(p)?.est,
					cell: (p) => (
						<RoleCell
							range={potentialOf(p)}
							starterOvr={ctx.starterOvrs[p.ratings.pos]}
							unknownTip={UNKNOWN_POT_TITLE}
						/>
					),
				},
			]
		: [];

export const playerColumns = <Row extends PreviewPlayer>(
	ctx: Ctx,
): Column<Row>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		ascendingFirst: true,
		sortValue: playerName,
		cell: (p) => <StarCell p={p} />,
	},
	{
		key: "age",
		label: copy.terms.age.label,
		ascendingFirst: true,
		sortValue: (p) => p.age,
		cell: (p) => p.age,
	},
	...abilityColumns<Row>(ctx),
];

export const pickColumn: Column<PreviewPlayer> = {
	key: "pick",
	label: copy.terms.drafted.label,
	align: "left",
	ascendingFirst: true,
	sortValue: pickOrder,
	cell: pickText,
};

type Mover = PreviewPlayer & { prevAbbrev: string; prevTid: number };

export const fromColumn = (ctx: Ctx): Column<Mover> => ({
	key: "from",
	label: copy.seasonPreview.columns.cameFrom,
	align: "left",
	cell: (p) => (
		<a href={teamUrl("roster", p.prevTid, ctx.season - 1)}>{p.prevAbbrev}</a>
	),
});
