import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";
import { copy } from "../../copy.ts";
import { PHASE_TEXT } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import { TeamCell } from "../../components/Cells.tsx";
import {
	ButtonLink,
	Table,
	Page,
	Panel,
	usePages,
	type Column,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { navigateLeague, playerUrl } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import PickText from "../TradeSummary/PickText.tsx";
import { rangeLabel } from "@fne/football";

type TradesView = View<"frivolitiesTrades">;
type Trade = TradesView["trades"][number];
type Side = Trade["teams"][number];
type Asset = Side["assets"][number];

const TITLE: Record<string, string> = {
	biggest: copy.frivolitiesTrades.titles.biggest,
	lopsided: copy.frivolitiesTrades.titles.lopsided,
};

const FILTERS = [
	{ value: "all" as const, label: copy.terms.allTeams.label },
	{ value: "watch" as const, label: copy.frivolitiesTrades.watchList },
];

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
		cell: (trade) => avCell(trade, i),
	},
];

const COLUMNS: Column<Trade>[] = [
	{ key: "rank", label: copy.league.shared.rank, cell: (trade) => trade.rank },
	{
		key: "when",
		label: copy.terms.season.label,
		align: "left",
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

const PAGE_SIZE = 25;

// The league's notable trades, ranked by the players involved or by how far apart the two sides' returns ended up
const FrivolitiesTrades = ({
	description,
	team,
	trades,
	title,
	type,
}: TradesView) => {
	useTitleBar({
		title,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	const { userTids } = useLocal(["userTids"]);
	const { shown, pager } = usePages(trades, PAGE_SIZE, `${type}-${team}`);
	return (
		<Page>
			<FrivolityHeader
				title={TITLE[type] ?? copy.terms.trades.label}
				details={description ? [description] : undefined}
				actions={
					<TeamSelect
						value={team}
						extra={FILTERS}
						onChange={(_, slug) =>
							navigateLeague(["frivolities", "trades", type, slug])
						}
					/>
				}
			/>
			<Panel title={copy.terms.trades.label} flush>
				<Table
					columns={COLUMNS}
					rows={shown}
					rowKey={(trade) => trade.eid}
					isSubject={(trade) =>
						trade.teams.some((side) => userTids.includes(side.tid))
					}
					empty={copy.frivolitiesTrades.none}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default FrivolitiesTrades;
