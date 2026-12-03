import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { navigateLeague } from "../../util/links.ts";
import {
	Table,
	EmptyState,
	EntityHeader,
	Grid,
	Page,
	Panel,
	StatGrid,
	RankList,
	TeamMark,
	type RankRow,
	type Column,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import { getAwardKey, type InputAward } from "./awards.ts";
import {
	awardTitle,
	groupName,
	isTeamAward,
	pickText,
	playerName,
	scoreOf,
	sharesWithMvp,
	statsLine,
	summaryItems,
	type Candidate,
	type RacesView,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

const goTo = (season: number) => navigateLeague(["award_races", season]);

const playerLink = (p: Candidate) => (
	<a href={helpers.leagueUrl(["player", p.pid])}>{playerName(p)}</a>
);

const recordText = (view: RacesView, p: Candidate) => {
	const t = view.teams[p.currentStats.tid];
	return t ? helpers.formatRecord(t.seasonAttrs) : undefined;
};

const metaText = (view: RacesView, award: InputAward, p: Candidate) =>
	[
		p.pos,
		p.currentStats.abbrev,
		award.rookie ? pickText(p, view.season) : recordText(view, p),
	]
		.filter(Boolean)
		.join(", ");

const gapText = (score: number | undefined, top: number | undefined) => {
	if (score === undefined || top === undefined) {
		return undefined;
	}
	return score === top
		? copy.awardRaces.leader
		: fill(copy.awardRaces.back, { gap: (top - score).toFixed(1) });
};

const raceRows = (
	view: RacesView,
	award: InputAward,
	ctx: { userTid: number; teams: readonly TeamInfo[] },
): RankRow[] => {
	const top = scoreOf(award.players[0]!);
	return award.players.map((p, i) => {
		const score = scoreOf(p);
		return {
			key: String(p.pid),
			media: (
				<TeamMark
					team={markOfInfo(ctx.teams[p.currentStats.tid])}
					size={i === 0 ? "md" : "sm"}
				/>
			),
			name: playerLink(p),
			meta: metaText(view, award, p),
			detail: statsLine(p, award.stats),
			value: score === undefined ? "" : score.toFixed(1),
			aside: gapText(score, top),
			subject: p.currentStats.tid === ctx.userTid,
		};
	});
};

const teamColumns = (
	view: RacesView,
	award: InputAward,
): Column<Candidate>[] => [
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (p) => p.pos,
	},
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: playerLink,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (p) => (
			<TeamCell
				tid={p.currentStats.tid}
				name={{ text: p.currentStats.abbrev }}
				season={view.season}
			/>
		),
	},
	{
		key: "stats",
		label: copy.terms.season.label,
		align: "left",
		wrap: true,
		cell: (p) => statsLine(p, award.stats),
	},
];

const RacePanel = ({ view, award }: { view: RacesView; award: InputAward }) => {
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const meta = [
		groupName(award, view),
		sharesWithMvp(award) ? copy.awardRaces.quarterbackNote : undefined,
	]
		.filter(Boolean)
		.join(". ");
	const team = isTeamAward(award);
	return (
		<Panel
			title={awardTitle(award)}
			meta={meta || undefined}
			span={6}
			flush={team}
		>
			{team ? (
				<Table
					columns={teamColumns(view, award)}
					rows={award.players}
					rowKey={(p) => p.pid}
					isSubject={(p) => p.currentStats.tid === userTid}
					dense
				/>
			) : (
				<RankList
					label={award.name}
					rows={raceRows(view, award, { userTid, teams: teamInfoCache })}
				/>
			)}
		</Panel>
	);
};

// Every race at once, leader first, so a GM sees which of his players are in contention and how far behind
const AwardRaces = (view: RacesView) => {
	useTitleBar({
		title: copy.awardRaces.title,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "awardRaces",
		},
	});
	const { userTid } = useLocal(["userTid"]);
	// Playoff awards have no candidates until the playoffs start, so they stay hidden until then
	const open = view.awardCandidates.filter((award) => award.players.length > 0);
	return (
		<Page>
			<EntityHeader
				context={fill(copy.league.shared.seasonOf, { season: view.season })}
				title={copy.awardRaces.title}
				details={[copy.awardRaces.scoreTip]}
				actions={<SeasonSelect value={view.season} onChange={(s) => goTo(s)} />}
				summary={
					<StatGrid
						items={summaryItems(view.awardCandidates, userTid)}
						size="sm"
					/>
				}
			/>
			{open.length > 0 ? (
				<Grid>
					{open.map((award) => (
						<RacePanel key={getAwardKey(award)} view={view} award={award} />
					))}
				</Grid>
			) : (
				<Panel title={copy.awardRaces.panelTitle}>
					<EmptyState>{EMPTY.gamesYet}</EmptyState>
				</Panel>
			)}
		</Page>
	);
};

export default AwardRaces;
