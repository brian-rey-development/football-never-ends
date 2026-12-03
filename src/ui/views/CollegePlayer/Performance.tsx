import type { ProfilePerformance } from "@fne/football";
import { copy, fill } from "../../copy.ts";
import {
	GamesBlock,
	hasGameValues,
	KickBlock,
	LeadBlock,
	SeasonBlock,
} from "../Player/Performance.tsx";
import type { Page } from "./Header.tsx";

const POSITION_NAMES: Record<string, string> = copy.collegePlayer.positions;
const WIDE = 12;
const LEAD_WITH_GAMES = 7;
const GAMES_WITH_LEAD = 5;

// A player who has not played this season has nothing to measure
const playedIn = (page: Page): ProfilePerformance | undefined =>
	page.performance && page.performance.gp > 0 ? page.performance : undefined;

export const CollegeSeason = ({ page }: { page: Page }) => {
	const performance = playedIn(page);
	if (!performance) {
		return null;
	}
	const title = fill(copy.collegePlayer.seasonTitle, {
		season: performance.season,
		position: POSITION_NAMES[page.pos] ?? page.posName.toLowerCase(),
	});
	return <SeasonBlock performance={performance} pos={page.pos} title={title} />;
};

export const CollegeCharts = ({ page }: { page: Page }) => {
	const performance = playedIn(page);
	if (!performance) {
		return null;
	}
	const games = hasGameValues(performance.games)
		? performance.games
		: undefined;
	return (
		<>
			{performance.lead ? (
				<LeadBlock
					lead={performance.lead}
					name={page.name}
					abbrev={undefined}
					span={games ? LEAD_WITH_GAMES : WIDE}
				/>
			) : null}
			{games ? (
				<GamesBlock
					games={games}
					span={performance.lead ? GAMES_WITH_LEAD : WIDE}
				/>
			) : null}
			{performance.kicks ? <KickBlock kicks={performance.kicks} /> : null}
		</>
	);
};
