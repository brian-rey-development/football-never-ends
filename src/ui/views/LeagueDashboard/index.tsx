import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { Children, type ReactNode } from "react";
import { PHASE } from "../../../common/constants.ts";
import { figuresOf, useHeader } from "./Masthead.tsx";
import { hasLeaders, LeadersPanel } from "./Leaders.tsx";
import { OfficePanel } from "./OfficePanel.tsx";
import { PlayoffPicture } from "./PlayoffPicture.tsx";
import { PostseasonPanel } from "./Postseason.tsx";
import { hasRecentGames, RecentForm } from "./RecentForm.tsx";
import { SeriesPanel } from "./panels.tsx";
import { OwnerGoalsPanel } from "./OwnerGoals.tsx";
import type { Props } from "./types.ts";
import type { View } from "@fne/contract";
import type { ScheduleSummary } from "@fne/football";
import { OverviewLayout } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { Matchup, upcomingGames, useSummary } from "../Schedule/index.tsx";
import type { MatchupInjury } from "../Schedule/Matchup.tsx";

const useInjuries = (list: Props["footballSchedule"]["injuries"]) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return list.map((injury): MatchupInjury => ({
		key: injury.pid,
		tid: injury.tid,
		name: injury.name,
		pos: injury.pos,
		games: injury.gamesRemaining,
		href: helpers.leagueUrl(["player", injury.pid]),
		face: (
			<Avatar
				kind="player"
				face={injury.face}
				imgURL={injury.imgURL}
				colors={teamInfoCache[injury.tid]?.colors}
				number={injury.jerseyNumber}
			/>
		),
	}));
};

const NextGame = ({
	props,
	summary,
}: {
	props: Props;
	summary: ScheduleSummary;
}) => {
	const injuries = useInjuries(props.footballSchedule.injuries);
	const next = upcomingGames(summary)[0];
	return next ? (
		<Matchup
			props={props.footballSchedule}
			summary={summary}
			game={next}
			forceWinKey={0}
			injuries={injuries}
		/>
	) : null;
};

type Modules = {
	next: ReactNode;
	postseason: ReactNode;
	form: ReactNode;
	race: ReactNode;
	office: ReactNode;
	goals: ReactNode;
	leaders: ReactNode;
};

const started = (props: Props) => props.won + props.lost + props.tied > 0;

// Each module or null when it has nothing to say yet, so its column gives the room to the rest
const useModules = (props: Props, summary: ScheduleSummary): Modules => {
	const hasNext = upcomingGames(summary).length > 0;
	const { postseason, series, showPlayoffSeries } = props;
	const fallback =
		showPlayoffSeries && series ? <SeriesPanel props={props} /> : null;
	return {
		next: hasNext ? <NextGame props={props} summary={summary} /> : null,
		postseason: postseason ? <PostseasonPanel path={postseason} /> : fallback,
		form: hasRecentGames(summary) ? <RecentForm summary={summary} /> : null,
		race: started(props) ? <PlayoffPicture props={props} /> : null,
		office: props.officeDesk ? <OfficePanel desk={props.officeDesk} /> : null,
		goals: props.ownerGoals ? (
			<OwnerGoalsPanel goals={props.ownerGoals} />
		) : null,
		leaders: hasLeaders(props) ? <LeadersPanel props={props} /> : null,
	};
};

type Columns = { main: ReactNode; side: ReactNode };

// What needs the GM this week leads every phase. In the season the next game follows it, with the race and the owner's objectives beside them
const seasonColumns = (m: Modules): Columns => ({
	main: [m.office, m.next, m.form, m.leaders],
	side: [m.goals, m.race],
});

// In the playoffs the team's run through the bracket comes right after the matters, then the next game
const playoffColumns = (m: Modules): Columns => ({
	main: [m.office, m.postseason, m.next, m.form, m.leaders],
	side: [m.goals],
});

// Once the season is over the season's result follows the matters, and the race stays only when there was no postseason
const offseasonColumns = (m: Modules): Columns => ({
	main: [m.office, m.postseason, m.form, m.leaders],
	side: [m.goals, m.postseason ? null : m.race],
});

const usePhaseColumns = (m: Modules): Columns => {
	const { phase } = useLocal(["phase"]);
	if (phase === PHASE.PLAYOFFS) {
		return playoffColumns(m);
	}
	return phase > PHASE.PLAYOFFS ? offseasonColumns(m) : seasonColumns(m);
};

const keyed = (nodes: ReactNode) => Children.toArray(nodes);

// The front office's home: what needs attention this week first, then the next game and how the team has played, with the owner's objectives and the race beside them. League news lives on its own page
const LeagueDashboard = (view: View<"leagueDashboard">) => {
	const props: Props = view;
	const { summary } = useSummary(props.footballSchedule);
	const columns = usePhaseColumns(useModules(props, summary));
	return (
		<OverviewLayout
			header={useHeader(props, summary)}
			figures={figuresOf(props, summary)}
			main={keyed(columns.main)}
			side={keyed(columns.side)}
		/>
	);
};

export default LeagueDashboard;
