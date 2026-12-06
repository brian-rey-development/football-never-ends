import { Scoreboard, Tabs, Text, recordText, type BoardSide } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { markOf, nicknameOf, programHref } from "../College/model.ts";
import type { Game, Team } from "./model.ts";

const B = copy.college.box;

export type PageTab = "summary" | "boxScore" | "teamStats";

const TABS: { id: PageTab; label: string }[] = [
	{ id: "summary", label: B.tabs.summary },
	{ id: "boxScore", label: B.tabs.boxScore },
	{ id: "teamStats", label: B.tabs.teamStats },
];

const sideOf = (team: Team): BoardSide => ({
	...markOf(team.abbrev),
	region:
		team.rank === undefined
			? team.name
			: fill(B.rankedName, { rank: team.rank, name: team.name }),
	name: nicknameOf(team),
	record: recordText(team.won, team.lost),
	score: team.pts,
	href: programHref(team.abbrev),
});

const eyebrowOf = (game: Game) =>
	fill(game.neutral ? B.detailNeutral : B.detail, {
		week: game.week,
		kind: game.kind,
	});

const resultOf = (game: Game) =>
	game.winner === undefined
		? B.tie
		: fill(B.wins, { abbrev: game[game.winner].abbrev });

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
	<Scoreboard
		game={{
			status: "final",
			detail: (
				<>
					{copy.college.common.final}
					<Text tone="sub">{resultOf(game)}</Text>
					<Text tone="sub">{eyebrowOf(game)}</Text>
				</>
			),
			sides: [sideOf(game.away), sideOf(game.home)],
		}}
		foot={
			<Tabs items={TABS} value={tab} onChange={onTab} label={B.tabs.label} />
		}
	/>
);
