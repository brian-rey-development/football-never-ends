import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { ReactNode } from "react";
import { PHASE } from "../../../common/constants.ts";
import { Masthead } from "./Masthead.tsx";
import { hasLeaders, LeadersPanel } from "./Leaders.tsx";
import { OfficePanel } from "./OfficePanel.tsx";
import { PlayoffPicture } from "./PlayoffPicture.tsx";
import { PostseasonPanel } from "./Postseason.tsx";
import { hasRecentGames, RecentForm } from "./RecentForm.tsx";
import { SeriesPanel } from "./panels.tsx";
import type { Props } from "./types.ts";
import type { View } from "@fne/contract";
import type { ScheduleSummary } from "@fne/football";
import { Composition, CompositionRow, Page } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { Matchup, upcomingGames, useSummary } from "../Schedule/index.tsx";
import type { MatchupInjury } from "../Schedule/Matchup.tsx";
import { copy } from "../../copy.ts";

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
	leaders: ReactNode;
};

const started = (props: Props) => props.won + props.lost + props.tied > 0;

// Each module or null when it has nothing to say yet, so its row gives the room to the rest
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
		office: props.officeDesk ? (
			<OfficePanel desk={props.officeDesk} goals={props.ownerGoals} />
		) : null,
		leaders: hasLeaders(props) ? <LeadersPanel props={props} /> : null,
	};
};

// The regular season leads with the next game, then how the team has played beside the race for a seed
const SeasonRows = ({ m }: { m: Modules }) => (
	<>
		<CompositionRow>{m.next}</CompositionRow>
		<CompositionRow>
			{m.form}
			{m.race}
		</CompositionRow>
		<CompositionRow>{m.office}</CompositionRow>
		<CompositionRow>{m.leaders}</CompositionRow>
	</>
);

// In the playoffs the team's run through the bracket comes first, and the office work waits beside the recent games
const PlayoffRows = ({ m }: { m: Modules }) => (
	<>
		<CompositionRow>{m.postseason}</CompositionRow>
		<CompositionRow>{m.next}</CompositionRow>
		<CompositionRow>
			{m.form}
			{m.office}
		</CompositionRow>
		<CompositionRow>{m.leaders}</CompositionRow>
	</>
);

// Once the season is over the office work leads, and the season's result follows it
const OffseasonRows = ({ m }: { m: Modules }) => (
	<>
		<CompositionRow>{m.office}</CompositionRow>
		<CompositionRow>{m.postseason}</CompositionRow>
		<CompositionRow>
			{m.form}
			{m.postseason ? null : m.race}
		</CompositionRow>
		<CompositionRow>{m.leaders}</CompositionRow>
	</>
);

const PhaseRows = ({ m }: { m: Modules }) => {
	const { phase } = useLocal(["phase"]);
	if (phase === PHASE.PLAYOFFS) {
		return <PlayoffRows m={m} />;
	}
	return phase > PHASE.PLAYOFFS ? (
		<OffseasonRows m={m} />
	) : (
		<SeasonRows m={m} />
	);
};

// The front office's home as a briefing whose order follows the phase of the season: what comes next leads, then how the team has played, what needs the GM and the players carrying it. League news lives on the FNE Wire page, so it is not repeated here
const Dashboard = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.leagueDashboard.title, hideBar: true });
	const { summary } = useSummary(props.footballSchedule);
	const modules = useModules(props, summary);
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<Masthead props={props} summary={summary} />
			<Composition>
				<PhaseRows m={modules} />
			</Composition>
		</Page>
	);
};

const LeagueDashboard = (props: View<"leagueDashboard">) => (
	<Dashboard {...props} />
);

export default LeagueDashboard;
