import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { pct } from "@fne/kernel";
import type { TradePlayer } from "@fne/football";
import {
	Button,
	Icon,
	IconButton,
	Menu,
	Meter,
	SectionHeading,
	SheetHead,
	SideSheet,
	Stack,
	StatGrid,
	TeamMark,
	type DetailPair,
	type MarkTeam,
	type StatItem,
	Text,
} from "@fne/ui";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { whenBlocked } from "../../util/whenBlocked.ts";
import { compareItem } from "../FreeAgents/actions.ts";
import type { Toggle } from "./assetTypes.ts";
import { money } from "../../components/domain/money.ts";

const S = copy.trade.sheet;

// A cap share this large is a franchise contract, so the bar reads against it rather than the whole cap
const CAP_SCALE = 0.2;

type SheetTeam = {
	mark: MarkTeam;
	name: string;
	colors: [string, string, string] | undefined;
};

type SheetProps = {
	// The trading block opens the same sheet, where the one action puts the player on the block and nothing is kept out of counter offers
	block?: boolean;
	player: TradePlayer | undefined;
	team: SheetTeam;
	starterOvr: number | undefined;
	capThousands: number;
	season: number;
	toggle: Toggle;
	onClose: () => void;
};

const injuryText = (p: TradePlayer) =>
	p.injury
		? fill(
				p.injury.gamesRemaining === 1
					? copy.roster.inspector.injuryOne
					: copy.roster.inspector.injuryMany,
				{ type: p.injury.type, games: p.injury.gamesRemaining },
			)
		: undefined;

const factsOf = (p: TradePlayer): DetailPair[] => [
	{ label: copy.terms.position.label, value: p.pos },
	{ label: copy.terms.age.label, value: p.age },
];

const InjuryNotice = ({ text }: { text: string }) => (
	<Text tone="loss">
		<Icon name="injury" />
		{text}
	</Text>
);

const Head = ({ p, team }: { p: TradePlayer; team: SheetTeam }) => {
	const injury = injuryText(p);
	return (
		<SheetHead
			media={
				<Avatar
					kind="player"
					imgURL={p.imgURL}
					face={p.face}
					colors={team.colors}
					number={p.jerseyNumber}
				/>
			}
			context={
				<>
					<TeamMark team={team.mark} size="sm" />
					{team.name}
				</>
			}
			title={<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>}
			facts={factsOf(p)}
			notice={injury ? <InjuryNotice text={injury} /> : undefined}
		/>
	);
};

const roles = (p: TradePlayer, starterOvr: number | undefined): StatItem[] => [
	{
		...copy.terms.currentRole,
		value: <RoleCell range={p.ovr} starterOvr={starterOvr} />,
	},
	{
		...copy.terms.potentialRole,
		value: (
			<RoleCell
				range={p.pot}
				starterOvr={starterOvr}
				unknownTip={UNKNOWN_POT_TITLE}
			/>
		),
	},
];

const seasonItems = (p: TradePlayer): StatItem[] => [
	{ label: copy.terms.games.label, value: p.gp },
	{ ...copy.terms.av, value: p.av },
	...(p.keyStats ? [{ label: S.keyStats, value: p.keyStats }] : []),
];

const contractItems = (p: TradePlayer, capThousands: number): StatItem[] => {
	const share = capThousands > 0 ? p.amount / capThousands : 0;
	return [
		{
			label: copy.terms.salary.label,
			value: money(p.amount),
			note: fill(copy.roster.inspector.through, { exp: p.exp }),
		},
		{
			label: S.shareOfCap,
			value: pct(share, 1),
			bar: <Meter value={Math.min(share / CAP_SCALE, 1)} tone="accent" />,
		},
	];
};

const Season = ({ p }: { p: TradePlayer }) => (
	<>
		<SectionHeading>
			{p.lastSeason === undefined
				? copy.terms.stats.label
				: fill(S.lastSeason, { season: p.lastSeason })}
		</SectionHeading>
		{p.lastSeason === undefined ? (
			<Text tone="muted" as="p">
				{S.noGames}
			</Text>
		) : (
			<StatGrid items={seasonItems(p)} size="sm" columns={3} />
		)}
	</>
);

const labelsOf = (block: boolean | undefined, included: boolean) => {
	if (block) {
		return included ? S.takeOffBlock : S.putOnBlock;
	}
	return included ? S.remove : S.add;
};

// The bar holds adding or removing the player, the one action of the sheet, and keeping him out of counter offers, a toggle. Comparing him sits in the menu
const BarActions = ({
	p,
	toggle,
	season,
	block,
}: Pick<SheetProps, "toggle" | "season" | "block"> & { p: TradePlayer }) => (
	<>
		<Button
			variant={p.included ? "secondary" : "primary"}
			{...whenBlocked(p.untradable)}
			onClick={() => toggle("pids", p.pid)}
		>
			<Icon name={p.included ? "close" : "plus"} />
			{labelsOf(block, p.included)}
		</Button>
		{block ? null : (
			<IconButton
				icon="lock"
				pressed={p.excluded}
				label={
					p.excluded
						? copy.trade.assets.allowInCounters
						: copy.trade.assets.keepOutOfCounters
				}
				onClick={() => toggle("pidsExcluded", p.pid)}
			/>
		)}
		<Menu
			label={fill(copy.players.shared.actionsFor, { name: p.name })}
			items={[compareItem(p, season)]}
		/>
	</>
);

const Card = (props: SheetProps & { player: TradePlayer }) => {
	const p = props.player;
	return (
		<Stack gap="md">
			<Head p={p} team={props.team} />
			{p.untradable ? (
				<Text tone="loss" as="p">
					{p.untradable}
				</Text>
			) : null}
			<StatGrid items={roles(p, props.starterOvr)} size="sm" columns={2} />
			<Season p={p} />
			<SectionHeading>{copy.terms.contract.label}</SectionHeading>
			<StatGrid
				items={contractItems(p, props.capThousands)}
				size="sm"
				columns={2}
			/>
		</Stack>
	);
};

// A player opened from either roster or from the deal itself, in a sheet over the page so the offer stays where it was
export const TradeSheet = (props: SheetProps) => (
	<SideSheet
		open={props.player !== undefined}
		onClose={props.onClose}
		label={props.player?.name ?? copy.terms.player.label}
		actions={
			props.player ? (
				<BarActions
					p={props.player}
					toggle={props.toggle}
					season={props.season}
					block={props.block}
				/>
			) : undefined
		}
	>
		{props.player ? <Card {...props} player={props.player} /> : null}
	</SideSheet>
);
