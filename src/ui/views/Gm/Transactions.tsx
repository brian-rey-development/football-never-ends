import { Fragment, type ReactNode } from "react";
import { PHASE_TEXT } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import {
	EmptyState,
	Grid,
	Panel,
	SectionHeading,
	TeamMark,
	Timeline,
	type TimelineItem,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { playerUrl } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import { draftText, pickText, type Asset, type Move } from "./moveText.ts";
import { money } from "../../components/domain/money.ts";

const KIND_LABEL: Record<Move["kind"], string> = copy.gm.transactions.kinds;

const PlayerName = ({ pid, name }: { pid: number; name: string }) => (
	<a href={playerUrl(pid)}>{name}</a>
);

const AssetPhrase = ({ asset }: { asset: Asset }) =>
	asset.kind === "pick" ? (
		<>{pickText(asset.season, asset.round)}</>
	) : (
		<>
			{asset.pos ? `${asset.pos} ` : null}
			<PlayerName pid={asset.pid} name={asset.name} />
			{asset.age === undefined ? null : `, ${asset.age}`}
		</>
	);

// "A; B and C", since each player already carries a comma before his age
const AssetList = ({ assets }: { assets: Asset[] }) => {
	if (assets.length === 0) {
		return <>{copy.gm.transactions.nothing}</>;
	}
	return (
		<>
			{assets.map((asset, i) => (
				<Fragment key={i}>
					{i === 0
						? null
						: i === assets.length - 1
							? copy.gm.transactions.and
							: "; "}
					<AssetPhrase asset={asset} />
				</Fragment>
			))}
		</>
	);
};

const teamName = (info: TeamInfo | undefined) =>
	info ? `${info.region} ${info.name}` : copy.gm.transactions.anotherTeam;

const TradeText = ({
	move,
	partner,
}: {
	move: Extract<Move, { kind: "trade" }>;
	partner: TeamInfo | undefined;
}) => (
	<p>
		<TeamMark team={markOfInfo(partner)} size="sm" />{" "}
		{copy.gm.transactions.acquired} <AssetList assets={move.received} />{" "}
		{fill(copy.gm.transactions.from, { team: teamName(partner) })}{" "}
		<AssetList assets={move.sent} />
	</p>
);

type SigningMove = Extract<Move, { kind: "signing" }>;
type DraftMove = Extract<Move, { kind: "draft" }>;

const SigningText = ({ move }: { move: SigningMove }) => (
	<p>
		{fill(copy.gm.transactions.signedLead, { pos: move.pos })}{" "}
		<PlayerName pid={move.pid} name={move.name} />,{" "}
		{fill(copy.gm.transactions.signedTail, {
			age: move.age,
			years: move.years,
			amount: money(move.amount),
		})}
	</p>
);

const DraftText = ({ move }: { move: DraftMove }) => (
	<p>
		{fill(copy.gm.transactions.draftedLead, { pos: move.pos })}{" "}
		<PlayerName pid={move.pid} name={move.name} />,{" "}
		{draftText(move.round, move.pick)}
	</p>
);

type MoveTextProps = { move: Move; teams: readonly TeamInfo[] };

const MoveText = ({ move, teams }: MoveTextProps): ReactNode => {
	switch (move.kind) {
		case "trade":
			return <TradeText move={move} partner={teams[move.partnerTid]} />;
		case "signing":
			return <SigningText move={move} />;
		case "draft":
			return <DraftText move={move} />;
	}
};

const phaseText = (move: Move) =>
	move.kind === "draft"
		? copy.gm.transactions.kinds.draft
		: helpers.upperCaseFirstLetter(PHASE_TEXT[move.phase]);

const itemOf = (move: Move, teams: readonly TeamInfo[]): TimelineItem => ({
	key: `${move.kind}-${move.eid}`,
	when: (
		<>
			{KIND_LABEL[move.kind]}
			<Text tone="sub">{phaseText(move)}</Text>
		</>
	),
	content: <MoveText move={move} teams={teams} />,
});

const bySeason = (moves: Move[]) =>
	[...Map.groupBy(moves, (move) => move.season)].toSorted(([a], [b]) => b - a);

const SeasonMoves = ({ season, moves }: { season: number; moves: Move[] }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<div>
			<SectionHeading>{season}</SectionHeading>
			<Timeline
				label={fill(copy.gm.transactions.movesIn, { season })}
				items={moves.map((move) => itemOf(move, teamInfoCache))}
				wide
			/>
		</div>
	);
};

// The GM's moves read like a transaction wire, newest first, grouped by season
export const Transactions = ({
	transactions,
}: Pick<View<"gm">, "transactions">) => (
	<Grid>
		<Panel title={copy.terms.transactions.label} span={12}>
			{transactions.length === 0 ? (
				<EmptyState>{copy.gm.transactions.empty}</EmptyState>
			) : (
				bySeason(transactions).map(([season, moves]) => (
					<SeasonMoves key={season} season={season} moves={moves} />
				))
			)}
		</Panel>
	</Grid>
);
