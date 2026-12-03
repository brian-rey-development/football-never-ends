import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { pct } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import {
	type FootballRoster,
	type RosterPlayer,
	formatProfileValue,
} from "@fne/football";
import {
	Button,
	ButtonLink,
	Icon,
	Menu,
	Meter,
	Pairs,
	SectionHeading,
	SideSheet,
	StatGrid,
	type DetailPair,
	type MenuItem,
	type StatItem,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { capShare, projectionText, roleOf, slotOf } from "./model.ts";
import { money } from "../../components/domain/money.ts";

const I = copy.roster.inspector;

const SEASON_STATS = 4;

// A cap share this large is a franchise contract, so the bar reads against it rather than the whole cap
const CAP_SCALE = 0.2;

const roles = (p: RosterPlayer, roster: FootballRoster): StatItem[] => [
	{
		label: copy.terms.currentRole.label,
		value: roleOf(p.ovr, slotOf(roster, p.pos)) ?? copy.scouting.notEvaluated,
	},
	{
		label: copy.terms.potentialRole.label,
		value:
			projectionText(p, slotOf(roster, p.pos)) ?? copy.scouting.notEvaluated,
	},
];

const seasonItems = (p: RosterPlayer, roster: FootballRoster): StatItem[] => [
	{
		label: copy.terms.games.label,
		value: fill(I.gamesValue, { gp: p.gp }),
		note: fill(p.gs === 1 ? I.startsOne : I.starts, { gs: p.gs }),
	},
	{ label: I.av, tip: copy.roster.columns.approximateValue, value: p.av },
	...(roster.statColumns[p.pos] ?? []).slice(0, SEASON_STATS).map((column) => ({
		label: column.short,
		tip: column.label,
		value: formatProfileValue(p.stats[column.key] ?? 0, column.format),
	})),
];

const contractItems = (p: RosterPlayer, roster: FootballRoster): StatItem[] => {
	const share = capShare(p.salary, roster);
	return [
		{
			label: copy.terms.salary.label,
			value: money(p.salary),
			note: fill(I.through, { exp: p.exp }),
		},
		{
			label: I.shareOfCap,
			value: pct(share, 1),
			bar: <Meter value={Math.min(share / CAP_SCALE, 1)} tone="accent" />,
		},
	];
};

const factsOf = (p: RosterPlayer): DetailPair[] => [
	...(p.jerseyNumber
		? [{ label: copy.terms.jerseyNumber.label, value: `#${p.jerseyNumber}` }]
		: []),
	{ label: copy.terms.pos.label, value: p.pos },
	{ label: copy.terms.age.label, value: p.age },
];

const injuryText = (p: RosterPlayer) =>
	p.injury
		? fill(p.injury.gamesRemaining === 1 ? I.injuryOne : I.injuryMany, {
				type: p.injury.type,
				games: p.injury.gamesRemaining,
			})
		: undefined;

// The sheet's head carries the two actions used most, opening the player page and the watchlist, and every other action sits behind the more button, with release last
const HEAD_ACTIONS = new Set(["view", "watch"]);

const WatchButton = ({ item }: { item: MenuItem }) => (
	<Button
		variant="secondary"
		className="roster-card-icon"
		aria-label={item.label}
		title={item.label}
		onClick={item.onSelect}
	>
		<Icon name={item.icon} />
	</Button>
);

const HeadActions = ({ p, items }: { p: RosterPlayer; items: MenuItem[] }) => {
	const view = items.find((item) => item.id === "view");
	const watch = items.find((item) => item.id === "watch");
	const rest = items.filter((item) => !HEAD_ACTIONS.has(item.id));
	return (
		<div className="roster-card-actions">
			{view?.href ? (
				<ButtonLink variant="primary" href={view.href}>
					{view.label}
				</ButtonLink>
			) : null}
			{watch ? <WatchButton item={watch} /> : null}
			{rest.length > 0 ? (
				<Menu
					label={fill(copy.players.shared.actionsFor, { name: p.name })}
					items={rest}
				/>
			) : null}
		</div>
	);
};

// The player as the sheet's head: face, name and number, an injury when there is one, and the actions
const Head = ({
	p,
	colors,
	actions,
}: {
	p: RosterPlayer;
	colors: [string, string, string] | undefined;
	actions: MenuItem[];
}) => {
	const injury = injuryText(p);
	return (
		<div className="roster-card-head">
			<div className="roster-card-face">
				<Avatar
					kind="player"
					imgURL={p.imgURL}
					face={p.face}
					colors={colors}
					number={p.jerseyNumber}
				/>
			</div>
			<div className="roster-card-id">
				<h2 className="roster-card-name">
					<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
				</h2>
				<Pairs rows={factsOf(p)} />
				{injury ? (
					<p className="roster-card-injury ds-loss">
						<Icon name="injury" />
						{injury}
					</p>
				) : null}
				<HeadActions p={p} items={actions} />
			</div>
		</div>
	);
};

type CardProps = {
	p: RosterPlayer;
	roster: FootballRoster;
	colors: [string, string, string] | undefined;
	actions: MenuItem[];
};

const PlayerCard = ({ p, roster, colors, actions }: CardProps) => (
	<div className="roster-card">
		<Head p={p} colors={colors} actions={actions} />
		<StatGrid items={roles(p, roster)} size="sm" columns={2} />
		<SectionHeading>{I.thisSeason}</SectionHeading>
		<StatGrid items={seasonItems(p, roster)} size="sm" columns={3} />
		<SectionHeading>{copy.terms.contract.label}</SectionHeading>
		<StatGrid items={contractItems(p, roster)} size="sm" columns={2} />
	</div>
);

// The clicked player in a side sheet over the roster, so the table keeps the full width and one player opens in depth without leaving the page
export const PlayerSheet = ({
	player: p,
	roster,
	actions,
	colors,
	onClose,
}: {
	player: RosterPlayer | undefined;
	roster: FootballRoster;
	actions: (p: RosterPlayer) => MenuItem[];
	colors: [string, string, string] | undefined;
	onClose: () => void;
}) => (
	<SideSheet
		open={p !== undefined}
		onClose={onClose}
		label={p?.name ?? copy.terms.player.label}
	>
		{p ? (
			<PlayerCard p={p} roster={roster} colors={colors} actions={actions(p)} />
		) : null}
	</SideSheet>
);
