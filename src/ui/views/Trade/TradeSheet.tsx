import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { pct } from "@fne/kernel";
import type { TradePlayer } from "@fne/football";
import {
	Button,
	ButtonLink,
	Icon,
	Meter,
	Pairs,
	SectionHeading,
	SideSheet,
	StatGrid,
	TeamMark,
	type MarkTeam,
	type StatItem,
	Text,
} from "@fne/ui";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { compareItem } from "../FreeAgents/actions.ts";
import type { Toggle } from "./Assets.tsx";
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

const Head = ({ p, team }: { p: TradePlayer; team: SheetTeam }) => {
	const injury = injuryText(p);
	return (
		<div className="roster-card-head">
			<div className="roster-card-face">
				<Avatar
					kind="player"
					imgURL={p.imgURL}
					face={p.face}
					colors={team.colors}
					number={p.jerseyNumber}
				/>
			</div>
			<div className="roster-card-id">
				<h2 className="roster-card-name">
					<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
				</h2>
				<p className="tc-sheet-team">
					<TeamMark team={team.mark} size="sm" />
					{team.name}
				</p>
				{injury ? (
					<p className="roster-card-injury ds-loss">
						<Icon name="injury" />
						{injury}
					</p>
				) : null}
			</div>
		</div>
	);
};

const identity = (p: TradePlayer) => [
	[
		{ label: copy.terms.position.label, value: p.pos },
		{ label: copy.terms.age.label, value: p.age },
	],
];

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

const Actions = ({
	p,
	toggle,
	season,
}: Pick<SheetProps, "toggle" | "season"> & { p: TradePlayer }) => {
	const compare = compareItem(p, season);
	return (
		<div className="roster-card-actions">
			<Button
				variant={p.included ? "secondary" : "primary"}
				disabled={p.untradable !== undefined}
				title={p.untradable}
				onClick={() => toggle("pids", p.pid)}
			>
				<Icon name={p.included ? "close" : "plus"} />
				{p.included ? S.remove : S.add}
			</Button>
			<Button
				variant="quiet"
				onClick={() => toggle("pidsExcluded", p.pid)}
				title={copy.trade.assets.excludeTip}
			>
				<Icon name="lock" />
				{p.excluded
					? copy.trade.assets.allowInCounters
					: copy.trade.assets.keepOutOfCounters}
			</Button>
			<ButtonLink variant="quiet" href={compare.href}>
				<Icon name="compare" />
				{compare.label}
			</ButtonLink>
		</div>
	);
};

const Card = (props: SheetProps & { player: TradePlayer }) => {
	const p = props.player;
	return (
		<div className="roster-card">
			<Head p={p} team={props.team} />
			<Pairs rows={identity(p)} />
			{p.untradable ? <p className="ds-loss">{p.untradable}</p> : null}
			<StatGrid items={roles(p, props.starterOvr)} size="sm" columns={2} />
			<Season p={p} />
			<SectionHeading>{copy.terms.contract.label}</SectionHeading>
			<StatGrid
				items={contractItems(p, props.capThousands)}
				size="sm"
				columns={2}
			/>
			<Actions p={p} toggle={props.toggle} season={props.season} />
		</div>
	);
};

// A player opened from either roster or from the deal itself, in a sheet over the page so the offer stays where it was
export const TradeSheet = (props: SheetProps) => (
	<SideSheet
		open={props.player !== undefined}
		onClose={props.onClose}
		label={props.player?.name ?? copy.terms.player.label}
	>
		{props.player ? <Card {...props} player={props.player} /> : null}
	</SideSheet>
);
