import { useState } from "react";
import type { View } from "@fne/contract";
import { EmptyState, Grid, Page, Panel } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { tabHref } from "../College/model.ts";
import { GameHeader, type PageTab } from "./Header.tsx";
import { GameLeaders } from "./Leaders.tsx";
import { CategoryBox, TeamComparison, TeamStatistics } from "./Sections.tsx";
import { BoxTables } from "./Tables.tsx";
import { teamColorVars, type Game } from "./model.ts";

type Data = View<"collegeGame">;

const text = copy.college.box;
const common = copy.college.common;

const TabBody = ({ game, tab }: { game: Game; tab: PageTab }) => {
	if (tab === "boxScore") {
		return <BoxTables game={game} />;
	}
	if (tab === "teamStats") {
		return <TeamStatistics game={game} />;
	}
	return (
		<>
			<TeamComparison game={game} />
			<GameLeaders game={game} />
			<CategoryBox game={game} />
		</>
	);
};

// The summary first and the full box score a tab away, every part in the two programs' colors
const Report = ({ game, season }: { game: Game; season: number }) => {
	const [tab, setTab] = useState<PageTab>("summary");
	return (
		<div className="cg-game" style={teamColorVars(game)}>
			<a className="cg-back" href={tabHref(season, "scores")}>
				{text.back}
			</a>
			<Grid>
				<GameHeader game={game} tab={tab} onTab={setTab} />
				<TabBody game={game} tab={tab} />
			</Grid>
		</div>
	);
};

const Notice = ({ children }: { children: string }) => (
	<Grid>
		<Panel span={12}>
			<EmptyState>{children}</EmptyState>
		</Panel>
	</Grid>
);

const titleOf = (data: Data) => {
	if (!data.enabled || data.status !== "ready") {
		return copy.college.scores.boxScore;
	}
	const { away, home } = data.game;
	return fill(data.game.neutral ? text.titleNeutral : text.title, {
		away: away.name,
		home: home.name,
	});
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
	useTitleBar({ title: titleOf(data), hideBar: true });
	return (
		<Page>
			<Body {...data} />
		</Page>
	);
};

export default CollegeGame;
