import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import {
	EmptyState,
	ExplorerLayout,
	Panel,
	Tabs,
	Text,
	useViewState,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { useLocal } from "../../util/local.ts";
import { getAwardKey, type InputAward } from "./awards.ts";
import { candidateColumns, rowsOf, type CandidateRow } from "./columns.tsx";
import {
	awardTitle,
	groupName,
	sharesWithMvp,
	summaryFacts,
	type RacesView,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

const goTo = (season: number) => navigateLeague(["award_races", season]);

const tabName = (view: RacesView, award: InputAward) =>
	[awardTitle(award), groupName(award, view)].filter(Boolean).join(", ");

const Race = ({ view, award }: { view: RacesView; award: InputAward }) => {
	const { userTid, season } = useLocal(["userTid", "season"]);
	const table = useLeagueTable<CandidateRow>({
		name: `award-race-${getAwardKey(award)}`,
		columns: candidateColumns({
			award,
			season: view.season,
			currentSeason: season,
			teams: view.teams,
		}),
		rows: rowsOf(award),
		rowKey: (row) => row.p.pid,
		isSubject: (row) => row.p.currentStats.tid === userTid,
		initialSort: { key: "rank", dir: "asc" },
		empty: copy.awardRaces.noCandidates,
	});
	return (
		<Panel
			title={awardTitle(award)}
			sub={fill(copy.awardRaces.count, { count: award.players.length })}
			meta={
				sharesWithMvp(award) ? (
					<Text tone="sub">{copy.awardRaces.quarterbackNote}</Text>
				) : undefined
			}
			flush
		>
			{table.body}
		</Panel>
	);
};

// One race at a time, leader first with each candidate's gap to him, so a GM sees whether his players are in contention and how far behind
const AwardRaces = (view: RacesView) => {
	const { userTid } = useLocal(["userTid"]);
	const [chosen, setChosen] = useViewState("award", "");
	// Playoff awards have no candidates until the playoffs start, so they stay hidden until then
	const open = view.awardCandidates.filter((award) => award.players.length > 0);
	const award = open.find((a) => getAwardKey(a) === chosen) ?? open[0];
	return (
		<ExplorerLayout
			header={{
				title: copy.awardRaces.title,
				context: fill(copy.league.shared.seasonOf, { season: view.season }),
				meta: copy.awardRaces.scoreTip,
				facts: summaryFacts(view.awardCandidates, userTid),
				actions: <SeasonSelect value={view.season} onChange={goTo} />,
				tabs: award ? (
					<Tabs
						items={open.map((a) => ({
							id: getAwardKey(a),
							label: tabName(view, a),
						}))}
						value={getAwardKey(award)}
						onChange={setChosen}
						label={copy.awardRaces.award}
					/>
				) : undefined,
			}}
		>
			{award ? (
				<Race key={getAwardKey(award)} view={view} award={award} />
			) : (
				<Panel title={copy.awardRaces.panelTitle}>
					<EmptyState>{EMPTY.gamesYet}</EmptyState>
				</Panel>
			)}
		</ExplorerLayout>
	);
};

export default AwardRaces;
