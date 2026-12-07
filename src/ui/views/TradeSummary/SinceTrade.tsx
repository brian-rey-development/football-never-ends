import {
	DealHalf,
	DealHalves,
	DealHead,
	Table,
	Panel,
	TeamMark,
	type Column,
	type StatItem,
} from "@fne/ui";
import { PlayerCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { teamUrl } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { Outcome } from "./Outcome.tsx";
import PickText from "./PickText.tsx";
import {
	assetKey,
	countedForms,
	played,
	type Asset,
	type Team,
} from "./assets.ts";

const { since } = copy.tradeSummary;

// Each player's share is often a fraction, so whole numbers would show a total of 1 above rows of 0
const AV_DIGITS = 1;
const av = (value: number) => value.toFixed(AV_DIGITS);

const contributors = (team: Team) =>
	team.assets.filter((asset) => (played(asset)?.statTeam ?? 0) > 0).length;

// Value with the team that made the trade, because AV a player later produced somewhere else did nothing for it
export const avItem = (team: Team): StatItem => {
	const label = fill(since.avWith.label, { abbrev: team.abbrev });
	return team.gpSince === 0
		? { label, tip: since.avWith.tip, value: "–", note: since.noGames }
		: {
				label,
				tip: since.avWith.tip,
				value: av(team.statSumTeam),
				note: countedForms(since.from, contributors(team)),
			};
};

const AssetName = ({ asset, season }: { asset: Asset; season: number }) => {
	if (asset.type === "unrealizedPick") {
		return <PickText asset={asset} season={season} />;
	}
	if (asset.type === "realizedPick") {
		return (
			<PlayerCell
				pid={asset.pid}
				name={asset.name}
				detail={
					<>
						{fill(since.viaPick, { pos: asset.pos })}{" "}
						<PickText asset={asset} season={season} />
					</>
				}
			/>
		);
	}
	return (
		<PlayerCell
			pid={asset.type === "player" ? asset.pid : undefined}
			name={asset.name}
			sub={[asset.type === "player" ? asset.pos : undefined]}
		/>
	);
};

const avCell = (asset: Asset) => {
	const p = played(asset);
	if (!p) {
		return "–";
	}
	return p.gpSince > 0 ? av(p.statTeam) : since.noGamesCell;
};

const Now = ({ asset, team }: { asset: Asset; team: Team }) => {
	if (asset.type === "unrealizedPick") {
		return since.pending;
	}
	const outcome = played(asset)?.outcome;
	if (outcome?.type === "stillOnTeam") {
		return <a href={teamUrl("roster", team.tid)}>{team.abbrev}</a>;
	}
	return <Outcome outcome={outcome} />;
};

const columns = (team: Team, season: number): Column<Asset>[] => [
	{
		key: "player",
		label: since.player,
		align: "left",
		cell: (asset) => <AssetName asset={asset} season={season} />,
	},
	{
		key: "av",
		label: since.av,
		tip: since.avWith.tip,
		cell: avCell,
	},
	{
		key: "now",
		label: since.now,
		align: "left",
		cell: (asset) => <Now asset={asset} team={team} />,
	},
];

const Side = ({ team, season }: { team: Team; season: number }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<DealHalf
			head={
				<DealHead
					media={
						<TeamMark team={markOfInfo(teamInfoCache[team.tid])} size="lg" />
					}
					title={team.name}
				/>
			}
		>
			<Table
				columns={columns(team, season)}
				rows={team.assets}
				rowKey={assetKey}
			/>
		</DealHalf>
	);
};

export const SinceTrade = ({
	teams,
	season,
}: {
	teams: readonly Team[];
	season: number;
}) => (
	<Panel title={since.title}>
		<DealHalves>
			{teams.map((team) => (
				<Side key={team.tid} team={team} season={season} />
			))}
		</DealHalves>
	</Panel>
);
