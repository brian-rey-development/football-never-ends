import { MOOD_TRAITS, PHASE_TEXT } from "../../../common/constants.ts";
import type {
	MarketMood,
	MarketPlayer,
} from "../../../common/footballMarket.ts";
import {
	Icon,
	Menu,
	StateMark,
	Tag,
	type MenuItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import type { RankedColumn } from "./MarketTable.tsx";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import { money } from "../../components/domain/money.ts";

export type MarketColumn = RankedColumn<MarketPlayer>;

export type PlayerIdentity = Pick<
	MarketPlayer,
	"pid" | "name" | "pos" | "injury"
> & { watch?: boolean; rookie?: boolean };

type Scouted = Pick<MarketPlayer, "pos" | "ovr" | "pot">;

const PlayerMarks = ({ p }: { p: PlayerIdentity }) => (
	<>
		{p.watch ? (
			<StateMark icon="starFilled" label={copy.market.marks.watching} />
		) : null}
		{p.injury ? (
			<>
				{" "}
				<Tag tone="alert">
					<Icon name="injury" />
					{fill(copy.market.marks.out, { games: p.injury.gamesRemaining })}
				</Tag>
			</>
		) : null}
	</>
);

const IdentityCell = ({ p }: { p: PlayerIdentity }) => (
	<PlayerCell
		pid={p.pid}
		name={p.name}
		marks={<PlayerMarks p={p} />}
		sub={[
			p.rookie ? fill(copy.market.marks.rookieContract, { pos: p.pos }) : p.pos,
		]}
	/>
);

const traitsText = (mood: MarketMood) =>
	mood.traits.map((t) => MOOD_TRAITS[t]).join(", ");

const MoodCell = ({ mood, traits }: { mood: MarketMood; traits: boolean }) => (
	<>
		{mood.willing ? (
			copy.market.mood.willing
		) : (
			<Text tone="loss">{copy.market.mood.refuses}</Text>
		)}
		{traits && mood.traits.length > 0 ? (
			<Text tone="sub">{traitsText(mood)}</Text>
		) : null}
	</>
);

const SignedCell = ({ p }: { p: MarketPlayer }) =>
	p.signing ? (
		<>
			<TeamCell tid={p.signing.tid} name="abbrev" />
			<Text tone="sub">
				{helpers.upperCaseFirstLetter(PHASE_TEXT[p.signing.phase])}
			</Text>
		</>
	) : null;

export const identityColumn = <
	Row extends PlayerIdentity,
>(): RankedColumn<Row> => ({
	key: "player",
	ascendingFirst: true,
	...copy.terms.player,
	align: "left",
	cell: (p) => <IdentityCell p={p} />,
	sortable: true,
	sortValue: (p) => p.name,
});

export const ageColumn = <
	Row extends { age: number },
>(): RankedColumn<Row> => ({
	key: "age",
	ascendingFirst: true,
	...copy.terms.age,
	cell: (p) => p.age,
	sortable: true,
	sortValue: (p) => p.age,
});

export const scoutedColumns = <Row extends Scouted>(
	references: Record<string, number | undefined>,
): RankedColumn<Row>[] => [
	{
		key: "ovr",
		...copy.terms.currentRole,
		align: "left",
		cell: (p) => <RoleCell range={p.ovr} starterOvr={references[p.pos]} />,
		sortable: true,
		sortValue: (p) => p.ovr.est,
	},
	{
		key: "pot",
		...copy.terms.potentialRole,
		cell: (p) => (
			<RoleCell
				range={p.pot}
				starterOvr={references[p.pos]}
				unknownTip={UNKNOWN_POT_TITLE}
			/>
		),
		sortable: true,
		sortValue: (p) => p.pot?.est,
	},
];

type Production = Pick<MarketPlayer, "lastSeason" | "gp" | "av" | "keyStats">;

const ProductionCell = ({ p }: { p: Production }) =>
	p.lastSeason === undefined ? (
		<Text tone="muted">{copy.market.production.none}</Text>
	) : (
		<>
			{p.keyStats || fill(copy.market.production.games, { games: p.gp })}
			<Text tone="sub">
				{fill(copy.market.production.line, {
					season: p.lastSeason,
					games: p.gp,
					av: p.av,
				})}
			</Text>
		</>
	);

// What he did in his last season with games, so a list of players reads as production and not only as scouted ability
export const productionColumn = <
	Row extends Production,
>(): RankedColumn<Row> => ({
	key: "production",
	...copy.market.columns.production,
	align: "left",
	cell: (p) => <ProductionCell p={p} />,
	sortable: true,
	sortValue: (p) => p.av,
});

export const playerColumns = (
	references: Record<string, number | undefined>,
): MarketColumn[] => [
	identityColumn(),
	ageColumn(),
	...scoutedColumns(references),
	productionColumn(),
];

const moodColumnOf = (
	key: string,
	{ label, tip }: { label: string; tip: string },
	pick: (p: MarketPlayer) => MarketMood | undefined,
	traits = true,
): MarketColumn => ({
	key,
	label,
	tip,
	align: "left",
	cell: (p) => {
		const mood = pick(p);
		return mood ? <MoodCell mood={mood} traits={traits} /> : null;
	},
	sortable: true,
	sortValue: (p) => pick(p)?.probWilling,
});

export const moodColumn = moodColumnOf(
	"mood",
	copy.market.columns.mood,
	(p) => p.mood,
);

export const projectedMoodColumns: MarketColumn[] = [
	moodColumnOf("mood", copy.market.columns.moodToYou, (p) => p.mood),
	moodColumnOf(
		"stays",
		copy.market.columns.moodToStay,
		(p) => p.currentMood,
		false,
	),
];

export const teamColumn: MarketColumn = {
	key: "team",
	...copy.terms.team,
	align: "left",
	cell: (p) => <TeamCell tid={p.tid} name="abbrev" />,
	sortable: true,
	sortValue: (p) => p.tid,
};

export const salaryColumn: MarketColumn = {
	key: "salary",
	...copy.terms.salary,
	cell: (p) => (p.salary === undefined ? "" : money(p.salary)),
	sortable: true,
	sortValue: (p) => p.salary,
};

export const contractColumns = (
	askLabel: string,
	askTip = copy.market.columns.asking.tip,
): MarketColumn[] => [
	{
		key: "asking",
		ascendingFirst: true,
		label: askLabel,
		tip: askTip,
		cell: (p) => money(p.asking),
		sortable: true,
		sortValue: (p) => p.asking,
	},
	{
		key: "exp",
		ascendingFirst: true,
		...copy.terms.through,
		cell: (p) => p.exp,
		sortable: true,
		sortValue: (p) => p.exp,
	},
];

export const signedColumn: MarketColumn = {
	key: "signed",
	...copy.market.columns.signedWith,
	align: "left",
	cell: (p) => <SignedCell p={p} />,
	sortable: true,
	sortValue: (p) => p.signing?.tid,
};

export const actionsColumn = (
	itemsFor: (p: MarketPlayer) => MenuItem[],
): MarketColumn => ({
	key: "actions",
	label: <VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>,
	cell: (p) => (
		<Menu
			label={fill(copy.market.actions.menuLabel, { name: p.name })}
			items={itemsFor(p)}
		/>
	),
});

type ItemsFor = (p: MarketPlayer) => MenuItem[];

export const marketColumns = (
	references: Record<string, number | undefined>,
	itemsFor: ItemsFor,
): MarketColumn[] => [
	...playerColumns(references),
	moodColumn,
	...contractColumns(copy.market.columns.asking.label),
	actionsColumn(itemsFor),
];

export const signingColumns = (itemsFor: ItemsFor): MarketColumn[] => [
	...playerColumns({}),
	...contractColumns(copy.terms.salary.label, copy.freeAgents.contractTip),
	signedColumn,
	actionsColumn(itemsFor),
];

const SignedPlayerCell = ({ p }: { p: MarketPlayer }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const team = p.signing ? teamInfoCache[p.signing.tid]?.abbrev : undefined;
	return <PlayerCell pid={p.pid} name={p.name} sub={[p.pos, team]} />;
};

// The short list beside the market: who signed, with whom, and for how much
export const recentSigningColumns: MarketColumn[] = [
	{
		key: "player",
		...copy.terms.player,
		align: "left",
		cell: (p) => <SignedPlayerCell p={p} />,
	},
	{
		key: "salary",
		...copy.terms.salary,
		cell: (p) => (
			<>
				{money(p.asking)}
				<Text tone="sub">{fill(copy.market.through, { exp: p.exp })}</Text>
			</>
		),
	},
];
