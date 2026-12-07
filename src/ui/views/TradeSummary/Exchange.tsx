import { Panel, Table, Text, type Column } from "@fne/ui";
import {
	RoleCell,
	UNKNOWN_ABILITY_TITLE,
	UNKNOWN_POT_TITLE,
} from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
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

// Ability and projection are what the scouts saw that season, so they read as roles and never as a rating
type Scouted = "ovr" | "pot";

type Row = { team: Team; asset: TradedPlayer | Pick };

const rowKey = ({ team, asset }: Row) => `${team.tid}-${assetKey(asset)}`;

const rowsOf = (teams: readonly Team[]): Row[] =>
	teams.flatMap((team) => team.assets.map((asset) => ({ team, asset })));

const onPlayer = <T,>(row: Row, read: (p: TradedPlayer) => T) =>
	isPick(row.asset) ? null : read(row.asset);

// Ability and projection are what the scouts saw that season, so they read as roles and never as a rating
const roleColumn = (
	key: Scouted,
	label: typeof copy.terms.currentRole,
	unknownTip: string,
	starterOvrs: StarterOvrs,
): Column<Row> => ({
	key,
	...label,
	align: "left",
	cell: (row) =>
		onPlayer(row, (p) =>
			p.type === "player" ? (
				<RoleCell
					range={p.scouted?.[key]}
					starterOvr={starterOvrs[p.pos]}
					unknownTip={unknownTip}
				/>
			) : null,
		),
});

const AssetCell = ({ row, season }: { row: Row; season: number }) => {
	const { asset } = row;
	if (isPick(asset)) {
		return <PickText asset={asset} season={season} />;
	}
	return asset.type === "player" ? (
		<>
			<a href={helpers.leagueUrl(["player", asset.pid])}>{asset.name}</a>
			<Text tone="sub">{asset.pos}</Text>
		</>
	) : (
		asset.name
	);
};

const columns = (season: number, starterOvrs: StarterOvrs): Column<Row>[] => [
	{
		key: "player",
		...copy.terms.player,
		align: "left",
		fill: true,
		cell: (row) => <AssetCell row={row} season={season} />,
	},
	{
		key: "age",
		...copy.terms.age,
		cell: (row) => onPlayer(row, (p) => (p.type === "player" ? p.age : null)),
	},
	roleColumn("ovr", copy.terms.currentRole, UNKNOWN_ABILITY_TITLE, starterOvrs),
	roleColumn("pot", copy.terms.potentialRole, UNKNOWN_POT_TITLE, starterOvrs),
	{
		key: "contract",
		...copy.terms.contract,
		cell: ({ asset }) =>
			isPick(asset) ? null : (
				<>
					{money(asset.contract.amount)}
					<Text tone="sub">
						{fill(exchange.through, { exp: asset.contract.exp })}
					</Text>
				</>
			),
	},
];

const groupOf = ({ team }: Row) => ({
	key: String(team.tid),
	label: `${fill(exchange.receive, { team: team.name })}, ${countLine(team).toLowerCase()}`,
});

// One list for the whole trade, grouped by the team that receives, so what each side got reads in a single pass
export const Exchange = ({
	teams,
	season,
	starterOvrs,
}: {
	teams: readonly Team[];
	season: number;
	starterOvrs: StarterOvrs;
}) => (
	<Panel title={exchange.title} sub={exchange.sub} flush>
		<Table
			columns={columns(season, starterOvrs)}
			rows={rowsOf(teams)}
			rowKey={rowKey}
			groupOf={groupOf}
		/>
	</Panel>
);
