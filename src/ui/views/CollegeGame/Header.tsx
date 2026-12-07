import { Scoreboard, Tabs, Text, recordText, type BoardSide } from "@fne/ui";
import type { DetailPair } from "@fne/ui";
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

export const eyebrowOf = (game: Game) =>
	fill(game.neutral ? B.detailNeutral : B.detail, {
		week: game.week,
		kind: game.kind,
	});

const resultOf = (game: Game) =>
	game.winner === undefined
		? B.tie
		: fill(B.wins, { abbrev: game[game.winner].abbrev });

export const resultFacts = (game: Game): DetailPair[] => [
	{ label: B.result, value: resultOf(game) },
];

export const GameTabs = ({
	tab,
	onTab,
}: {
	tab: PageTab;
	onTab: (tab: PageTab) => void;
}) => <Tabs items={TABS} value={tab} onChange={onTab} label={B.tabs.label} />;

// The two programs face each other, away on the left as in every box score, with the page's sections under them
export const GameBoard = ({ game }: { game: Game }) => (
	<Scoreboard
		game={{
			status: "final",
			detail: <Text tone="sub">{copy.college.common.final}</Text>,
			sides: [sideOf(game.away), sideOf(game.home)],
		}}
	/>
);
