import clsx from "clsx";
import { Panel, Tabs, TeamMark, recordText, VisuallyHidden } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { markOf, nicknameOf, programHref } from "../College/model.ts";
import type { Game, Side, Team } from "./model.ts";

const B = copy.college.box;

export type PageTab = "summary" | "boxScore" | "teamStats";

const TABS: { id: PageTab; label: string }[] = [
	{ id: "summary", label: B.tabs.summary },
	{ id: "boxScore", label: B.tabs.boxScore },
	{ id: "teamStats", label: B.tabs.teamStats },
];

const Rank = ({ rank }: { rank: number | undefined }) =>
	rank === undefined ? null : (
		<span className="cg-head-rank">
			<span aria-hidden="true">{rank}</span>
			<VisuallyHidden>{fill(B.rankLabel, { rank })}</VisuallyHidden>
		</span>
	);

const TeamSide = ({ team, side }: { team: Team; side: Side }) => (
	<div className={clsx("cg-head-team", `cg-head-${side}`)}>
		<a href={programHref(team.abbrev)} className="cg-head-mark">
			<TeamMark team={markOf(team.abbrev)} size="xl" />
		</a>
		<div className="cg-head-names">
			<span className="cg-head-title">
				<Rank rank={team.rank} />
				<a href={programHref(team.abbrev)} className="cg-head-name">
					{team.name}
				</a>
			</span>
			<span>{nicknameOf(team)}</span>
			<span>{recordText(team.won, team.lost)}</span>
		</div>
	</div>
);

const eyebrowOf = (game: Game) =>
	fill(game.neutral ? B.detailNeutral : B.detail, {
		week: game.week,
		kind: game.kind,
	});

const resultOf = (game: Game) =>
	game.winner === undefined
		? B.tie
		: fill(B.wins, { abbrev: game[game.winner].abbrev });

const Score = ({ game, side }: { game: Game; side: Side }) => (
	<b
		className={clsx(
			"cg-head-score",
			game.winner !== undefined && game.winner !== side && "cg-head-lost",
		)}
	>
		{game[side].pts}
	</b>
);

// The two programs face each other, away on the left as in every box score, with the page's sections under them
export const GameHeader = ({
	game,
	tab,
	onTab,
}: {
	game: Game;
	tab: PageTab;
	onTab: (tab: PageTab) => void;
}) => (
	<Panel span={12} className="cg-head">
		<div className="cg-head-body">
			<p className="cg-head-eyebrow">{eyebrowOf(game)}</p>
			<div className="cg-head-board">
				<TeamSide team={game.away} side="away" />
				<div className="cg-head-center">
					<Score game={game} side="away" />
					<span className="cg-head-status">
						<strong>{copy.college.common.final}</strong>
						<small>{resultOf(game)}</small>
					</span>
					<Score game={game} side="home" />
				</div>
				<TeamSide team={game.home} side="home" />
			</div>
			<Tabs items={TABS} value={tab} onChange={onTab} label={B.tabs.label} />
		</div>
	</Panel>
);
