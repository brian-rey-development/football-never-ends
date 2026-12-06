import {
	DealHalf,
	DealHalves,
	DealHead,
	Panel,
	Stack,
	Table,
	TeamMark,
	Text,
	type Column,
} from "@fne/ui";
import {
	RoleCell,
	UNKNOWN_ABILITY_TITLE,
	UNKNOWN_POT_TITLE,
} from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import PickText from "./PickText.tsx";
import {
	assetKey,
	isPick,
	isTradedPlayer,
	countedForms,
	type Pick,
	type StarterOvrs,
	type Team,
	type TradedPlayer,
} from "./assets.ts";
import { money } from "../../components/domain/money.ts";

const { exchange } = copy.tradeSummary;

const countLine = (team: Team) => {
	const players = team.assets.filter(isTradedPlayer).length;
	const picks = team.assets.filter(isPick).length;
	const parts = [
		...(players > 0 ? [countedForms(exchange.players, players)] : []),
		...(picks > 0 ? [countedForms(exchange.picks, picks)] : []),
	];
	return parts.length > 0 ? parts.join(exchange.countJoin) : exchange.nothing;
};

type Scouted = "ovr" | "pot";

// Ability and projection are what the scouts saw that season, so they read as roles and never as a rating
const roleColumn = (
	key: Scouted,
	label: typeof copy.terms.currentRole,
	unknownTip: string,
	starterOvrs: StarterOvrs,
): Column<TradedPlayer> => ({
	key,
	...label,
	align: "left",
	cell: (p) =>
		p.type === "player" ? (
			<RoleCell
				range={p.scouted?.[key]}
				starterOvr={starterOvrs[p.pos]}
				unknownTip={unknownTip}
			/>
		) : null,
});

const playerColumns = (starterOvrs: StarterOvrs): Column<TradedPlayer>[] => [
	{
		key: "player",
		...copy.terms.player,
		align: "left",
		fill: true,
		cell: (p) =>
			p.type === "player" ? (
				<>
					<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
					<Text tone="sub">{p.pos}</Text>
				</>
			) : (
				p.name
			),
	},
	{
		key: "age",
		...copy.terms.age,
		cell: (p) => (p.type === "player" ? p.age : null),
	},
	roleColumn("ovr", copy.terms.currentRole, UNKNOWN_ABILITY_TITLE, starterOvrs),
	roleColumn("pot", copy.terms.potentialRole, UNKNOWN_POT_TITLE, starterOvrs),
	{
		key: "contract",
		...copy.terms.contract,
		cell: (p) => (
			<>
				{money(p.contract.amount)}
				<Text tone="sub">
					{fill(exchange.through, { exp: p.contract.exp })}
				</Text>
			</>
		),
	},
];

const pickColumns = (season: number): Column<Pick>[] => [
	{
		key: "pick",
		...copy.terms.pick,
		align: "left",
		cell: (pick) => <PickText asset={pick} season={season} />,
	},
];

const SideHead = ({ team }: { team: Team }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<DealHead
			media={<TeamMark team={markOfInfo(teamInfoCache[team.tid])} size="lg" />}
			title={fill(exchange.receive, { team: team.name })}
			sub={countLine(team)}
		/>
	);
};

type SideProps = { team: Team; season: number; starterOvrs: StarterOvrs };

const Side = ({ team, season, starterOvrs }: SideProps) => {
	const players = team.assets.filter(isTradedPlayer);
	const picks = team.assets.filter(isPick);
	return (
		<DealHalf head={<SideHead team={team} />}>
			<Stack gap="md">
				{players.length > 0 ? (
					<Table
						dense
						columns={playerColumns(starterOvrs)}
						rows={players}
						rowKey={assetKey}
					/>
				) : null}
				{picks.length > 0 ? (
					<Table
						dense
						columns={pickColumns(season)}
						rows={picks}
						rowKey={assetKey}
					/>
				) : null}
			</Stack>
		</DealHalf>
	);
};

// Both sides share one surface at equal width, so what each team got reads as one exchange
export const Exchange = ({
	teams,
	season,
	starterOvrs,
}: {
	teams: readonly Team[];
	season: number;
	starterOvrs: StarterOvrs;
}) => (
	<Panel title={exchange.title} sub={exchange.sub}>
		<DealHalves>
			{teams.map((team) => (
				<Side
					key={team.tid}
					team={team}
					season={season}
					starterOvrs={starterOvrs}
				/>
			))}
		</DealHalves>
	</Panel>
);
