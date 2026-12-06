import { copy } from "../../copy.ts";
import { PHASE_TEXT } from "../../../common/constants.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { ButtonLink, VisuallyHidden, Text, type Column } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { playerUrl } from "../../util/links.ts";
import PickText from "../TradeSummary/PickText.tsx";
import { rangeLabel } from "@fne/football";
import type { Asset, Side, Trade } from "./model.ts";

const playerText = (
	asset: Extract<Asset, { type: "player" | "realizedPick" }>,
) =>
	[`${asset.age}`, asset.scouted ? rangeLabel(asset.scouted.ovr) : undefined]
		.filter(Boolean)
		.join(", ");

const AssetLine = ({ asset, season }: { asset: Asset; season: number }) => {
	switch (asset.type) {
		case "unrealizedPick":
			return <PickText asset={asset} season={season} />;
		case "deletedPlayer":
			return <>{asset.name}</>;
		default:
			return (
				<>
					{asset.pos} <a href={playerUrl(asset.pid)}>{asset.name}</a>,{" "}
					{playerText(asset)}
					{asset.type === "realizedPick" ? (
						<>
							{" "}
							{copy.frivolitiesTrades.via}{" "}
							<PickText asset={asset} season={season} />
						</>
					) : null}
				</>
			);
	}
};

const SideCell = ({ side, season }: { side: Side; season: number }) => (
	<>
		<TeamCell tid={side.tid} name="region" season={season} />
		{side.assets.map((asset, i) => (
			<Text key={i} tone="sub">
				<AssetLine asset={asset} season={season} />
			</Text>
		))}
	</>
);

const avText = (side: Side) => helpers.roundStat(side.statSum, "av");

// The side that got more out of the deal is bold, unless both round to the same number
const avCell = (trade: Trade, i: 0 | 1) => {
	const mine = avText(trade.teams[i]);
	const theirs = avText(trade.teams[i === 0 ? 1 : 0]);
	if (Number(mine) === 0) {
		return <Text tone="muted">{mine}</Text>;
	}
	return Number(mine) > Number(theirs) ? <strong>{mine}</strong> : mine;
};

const sideColumns = (i: 0 | 1): Column<Trade>[] => [
	{
		key: `team${i}`,
		label: i === 0 ? copy.terms.team.label : copy.frivolitiesTrades.otherTeam,
		align: "left",
		wrap: true,
		cell: (trade) => <SideCell side={trade.teams[i]} season={trade.season} />,
	},
	{
		key: `av${i}`,
		label: copy.terms.av.label,
		tip: copy.frivolitiesTrades.avTip,
		sortValue: (trade) => trade.teams[i].statSum,
		cell: (trade) => avCell(trade, i),
	},
];

export const COLUMNS: Column<Trade>[] = [
	{
		key: "rank",
		label: copy.league.shared.rank,
		ascendingFirst: true,
		sortValue: (trade) => trade.rank,
		cell: (trade) => trade.rank,
	},
	{
		key: "when",
		label: copy.terms.season.label,
		align: "left",
		sortValue: (trade) => trade.season,
		cell: (trade) => (
			<>
				{trade.season}
				<Text tone="sub">
					{helpers.upperCaseFirstLetter(PHASE_TEXT[trade.phase])}
				</Text>
			</>
		),
	},
	...sideColumns(0),
	...sideColumns(1),
	{
		key: "summary",
		label: <VisuallyHidden>{copy.frivolitiesTrades.summary}</VisuallyHidden>,
		cell: (trade) => (
			<ButtonLink href={helpers.leagueUrl(["trade_summary", trade.eid])}>
				{copy.frivolitiesTrades.summary}
			</ButtonLink>
		),
	},
];
