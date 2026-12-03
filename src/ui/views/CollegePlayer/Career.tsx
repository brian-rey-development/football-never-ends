import {
	Table,
	EmptyState,
	Panel,
	scoreText,
	type Column,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { gameHref } from "../College/model.ts";
import { programUrl } from "../CollegeProgram/parts.tsx";
import { CollegeBlock, CollegeLine } from "../Player/College.tsx";
import type { Page } from "./Header.tsx";

type Game = Page["games"][number];

const text = copy.collegePlayer.career;
const shared = copy.college.common;

const WHERE_PREFIX: Record<Game["where"], string> = {
	home: shared.versus,
	away: shared.at,
	neutral: shared.versus,
};

const Opponent = ({ game }: { game: Game }) => (
	<span>
		{WHERE_PREFIX[game.where]}{" "}
		<a href={programUrl(game.opponent.abbrev)}>{game.opponent.name}</a>
		{game.where === "neutral" ? `, ${text.neutral}` : ""}
		{game.label ? <Text tone="sub">{game.label}</Text> : null}
	</span>
);

const Line = ({ game }: { game: Game }) => {
	if (!game.line) {
		return <Text tone="muted">{text.didNotPlay}</Text>;
	}
	return game.line.length > 0 ? <CollegeLine line={game.line} /> : text.played;
};

const columnsOf = (page: Page): Column<Game>[] => [
	{
		key: "week",
		label: copy.terms.week.label,
		align: "left",
		cell: (game) => game.week,
	},
	{
		key: "opponent",
		label: copy.terms.opponent.label,
		tip: text.opponentTip,
		align: "left",
		cell: (game) => <Opponent game={game} />,
	},
	{
		key: "result",
		label: copy.terms.result.label,
		tip: text.resultTip,
		align: "left",
		cell: (game) => (
			<a href={gameHref(page.gameSeason, game.week, page.program.abbrev)}>
				{`${game.won ? shared.win : shared.loss} ${scoreText(game.pts, game.oppPts)}`}
			</a>
		),
	},
	{
		key: "line",
		label: copy.terms.stats.label,
		tip: text.statsTip,
		align: "left",
		cell: (game) => <Line game={game} />,
	},
];

const GameLog = ({ page }: { page: Page }) => (
	<Panel title={fill(text.gameLog, { season: page.gameSeason })} span={12}>
		{page.games.length > 0 ? (
			<Table
				dense
				columns={columnsOf(page)}
				rows={page.games}
				rowKey={(game) => game.week}
			/>
		) : (
			<EmptyState>{fill(text.noGames, { season: page.gameSeason })}</EmptyState>
		)}
	</Panel>
);

const NoSeasons = () => (
	<Panel title={text.title} span={12}>
		<EmptyState>{text.empty}</EmptyState>
	</Panel>
);

export const Career = ({ page }: { page: Page }) => (
	<>
		{page.seasons.length > 0 ? (
			<CollegeBlock college={{ stars: starsOf(page), seasons: page.seasons }} />
		) : (
			<NoSeasons />
		)}
		<GameLog page={page} />
	</>
);

type StarCount = Parameters<typeof CollegeBlock>[0]["college"]["stars"];

const starsOf = (page: Page) => page.stars as StarCount;
