import type { View } from "@fne/contract";
import {
	EmptyState,
	Grid,
	HeaderBackContext,
	Icon,
	Page,
	Panel,
	ProfileLayout,
	TextLink,
	usePageTitle,
	useViewState,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { tabHref } from "../College/model.ts";
import {
	GameBoard,
	GameTabs,
	eyebrowOf,
	resultFacts,
	type PageTab,
} from "./Header.tsx";
import { GameLeaders } from "./Leaders.tsx";
import { CategoryBox, TeamComparison, TeamStatistics } from "./Sections.tsx";
import { BoxTables } from "./Tables.tsx";
import { homeAccent, type Game } from "./model.ts";

type Data = View<"collegeGame">;

const text = copy.college.box;
const common = copy.college.common;

const partsOf = (game: Game, tab: PageTab) => {
	if (tab === "boxScore") {
		return { main: <BoxTables game={game} /> };
	}
	if (tab === "teamStats") {
		return { main: <TeamStatistics game={game} /> };
	}
	return {
		side: <GameLeaders game={game} />,
		main: (
			<>
				<TeamComparison game={game} />
				<CategoryBox game={game} />
			</>
		),
	};
};

const BackToScores = ({ season }: { season: number }) => (
	<TextLink href={tabHref(season, "scores")}>
		<Icon name="chevronLeft" />
		{text.back}
	</TextLink>
);

const nameOf = ({ away, home, neutral }: Game) =>
	fill(neutral ? text.titleNeutral : text.title, {
		away: away.name,
		home: home.name,
	});

// The score first, the summary a tab away from the full box score
const Report = ({ game, season }: { game: Game; season: number }) => {
	const [tab, setTab] = useViewState<PageTab>("tab", "summary");
	return (
		<HeaderBackContext.Provider value={<BackToScores season={season} />}>
			<ProfileLayout
				accent={homeAccent(game)}
				identity={{
					context: eyebrowOf(game),
					name: nameOf(game),
					facts: resultFacts(game),
					tabs: <GameTabs tab={tab} onTab={setTab} />,
				}}
				lead={<GameBoard game={game} />}
				{...partsOf(game, tab)}
			/>
		</HeaderBackContext.Provider>
	);
};

const Notice = ({ children }: { children: string }) => (
	<Page>
		<Grid>
			<Panel span={12}>
				<EmptyState>{children}</EmptyState>
			</Panel>
		</Grid>
	</Page>
);

const titleOf = (data: Data) => {
	if (!data.enabled || data.status !== "ready") {
		return copy.college.scores.boxScore;
	}
	return nameOf(data.game);
};

const Body = (data: Data) => {
	if (!data.enabled) {
		return <Notice>{common.off}</Notice>;
	}
	if (data.status === "ready") {
		return <Report game={data.game} season={data.season} />;
	}
	return (
		<Notice>{data.status === "notKept" ? text.notKept : text.missing}</Notice>
	);
};

const CollegeGame = (data: Data) => {
	usePageTitle(titleOf(data));
	return <Body {...data} />;
};

export default CollegeGame;
