import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { pct } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import {
	type FootballRoster,
	type RosterPlayer,
	formatProfileValue,
} from "@fne/football";
import {
	ButtonLink,
	Icon,
	IconButton,
	Menu,
	Meter,
	SectionHeading,
	SheetHead,
	SideSheet,
	Stack,
	StatGrid,
	Text,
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
			label: copy.roster.columns.capHit,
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

// The sheet's bar carries the two actions used most, opening the player page and the watchlist, and every other action sits behind the more button, with release last
const BAR_ACTIONS = new Set(["view", "watch"]);

const BarActions = ({ p, items }: { p: RosterPlayer; items: MenuItem[] }) => {
	const view = items.find((item) => item.id === "view");
	const watch = items.find((item) => item.id === "watch");
	const rest = items.filter((item) => !BAR_ACTIONS.has(item.id));
	return (
		<>
			{view?.href ? (
				<ButtonLink variant="primary" href={view.href}>
					{view.label}
				</ButtonLink>
			) : null}
			{watch ? (
				<IconButton
					icon={watch.icon}
					label={watch.label}
					onClick={watch.onSelect}
				/>
			) : null}
			{rest.length > 0 ? (
				<Menu
					label={fill(copy.players.shared.actionsFor, { name: p.name })}
					items={rest}
				/>
			) : null}
		</>
	);
};

const InjuryNotice = ({ text }: { text: string }) => (
	<Text tone="loss">
		<Icon name="injury" />
		{text}
	</Text>
);

const Head = ({
	p,
	colors,
}: {
	p: RosterPlayer;
	colors: [string, string, string] | undefined;
}) => {
	const injury = injuryText(p);
	return (
		<SheetHead
			media={
				<Avatar
					kind="player"
					imgURL={p.imgURL}
					face={p.face}
					colors={colors}
					number={p.jerseyNumber}
				/>
			}
			title={<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>}
			facts={factsOf(p)}
			notice={injury ? <InjuryNotice text={injury} /> : undefined}
		/>
	);
};

type CardProps = {
	p: RosterPlayer;
	roster: FootballRoster;
	colors: [string, string, string] | undefined;
};

const PlayerCard = ({ p, roster, colors }: CardProps) => (
	<Stack gap="md">
		<Head p={p} colors={colors} />
		<StatGrid items={roles(p, roster)} size="sm" columns={2} />
		<SectionHeading>{I.thisSeason}</SectionHeading>
		<StatGrid items={seasonItems(p, roster)} size="sm" columns={3} />
		<SectionHeading>{copy.terms.contract.label}</SectionHeading>
		<StatGrid items={contractItems(p, roster)} size="sm" columns={2} />
	</Stack>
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
		title={copy.roster.inspector.title}
		returnFocus={() =>
			document.querySelector<HTMLElement>(`tr[data-row="${p?.pid}"]`)
		}
		actions={p ? <BarActions p={p} items={actions(p)} /> : undefined}
	>
		{p ? <PlayerCard p={p} roster={roster} colors={colors} /> : null}
	</SideSheet>
);
