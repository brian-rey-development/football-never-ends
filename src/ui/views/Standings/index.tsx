import { signed } from "@fne/kernel";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { navigateLeague } from "../../util/links.ts";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { PHASE_TEXT, TIEBREAKERS } from "../../../common/constants.ts";
import { helpers as commonHelpers } from "../../../common/helpers.ts";
import type { Phase } from "../../../common/types/phase.ts";
import {
	Table,
	EntityHeader,
	Grid,
	Page,
	Pairs,
	Panel,
	StatGrid,
	Tabs,
	recordText,
	type MarkTeam,
	type Option,
	type StatItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { raceColumns, standingsColumns, type MarkOf } from "./columns.tsx";
import {
	RACE_LABEL,
	clinchText,
	diffMax,
	findTeam,
	hasClinches,
	racesFor,
	sectionsFor,
	type Race,
	type Section,
	type StandingsTeam,
	type StandingsType,
	type StandingsView,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";

const useMarkOf = (): MarkOf => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (t): MarkTeam => ({
		abbrev: t.seasonAttrs.abbrev,
		imgURL: t.seasonAttrs.imgURL,
		imgURLSmall: t.seasonAttrs.imgURLSmall,
		color: teamInfoCache[t.tid]?.colors?.[0],
	});
};

const divisionNote = (view: StandingsView, t: StandingsTeam) => {
	const div = view.divs.find((d) => d.did === t.seasonAttrs.did)?.name ?? "";
	return t.gb.div === 0
		? div
		: fill(copy.standings.summary.divisionNote, { div, gb: t.gb.div });
};

const seedValue = (t: StandingsTeam) =>
	t.rank.playoffs > 0 ? String(t.rank.playoffs) : copy.standings.summary.out;

const seedNote = (view: StandingsView, t: StandingsTeam) =>
	clinchText(t) ??
	(view.playoffsByConf !== false
		? view.confs.find((c) => c.cid === t.seasonAttrs.cid)?.name
		: undefined);

// The user's own position first, because that is what they open standings to check
const summaryItems = (view: StandingsView, t: StandingsTeam): StatItem[] => [
	{
		label: copy.terms.record.label,
		value: recordText(
			t.seasonAttrs.won,
			t.seasonAttrs.lost,
			t.seasonAttrs.tied,
		),
		note: fill(copy.standings.summary.pctNote, {
			pct: helpers.roundWinp(t.seasonAttrs.winp),
		}),
	},
	{
		label: copy.standings.summary.division,
		value: commonHelpers.ordinal(t.rank.div),
		note: divisionNote(view, t),
	},
	{
		label: copy.standings.summary.playoffSeed,
		value: seedValue(t),
		note: seedNote(view, t),
	},
	{
		label: copy.terms.pointDifferential.label,
		value: signed(t.stats.pts - t.stats.oppPts, 0),
		note: fill(copy.standings.summary.scoreNote, {
			pf: t.stats.pts,
			pa: t.stats.oppPts,
		}),
	},
	{
		label: copy.standings.summary.streak,
		value: t.seasonAttrs.streak,
		note: fill(copy.standings.summary.lastTenNote, {
			value: t.seasonAttrs.lastTen,
		}),
	},
];

const LEVELS: Option<StandingsType>[] = [
	{ id: "div", label: copy.standings.levels.division },
	{ id: "conf", label: copy.standings.levels.conference },
	{ id: "league", label: copy.standings.levels.league },
];

const goTo = (season: number, type: StandingsType) =>
	navigateLeague(["standings", season, type]);

const contextOf = (view: StandingsView, currentSeason: number, phase: Phase) =>
	view.season === currentSeason
		? `${view.season} ${PHASE_TEXT[phase]}`
		: fill(copy.standings.season, { season: view.season });

// The title bar is hidden, so the page heading carries the season and the level, and the figures under it are the user's team
const Header = ({ view }: { view: StandingsView }) => {
	const { userTid, phase, season } = useLocal(["userTid", "phase", "season"]);
	const own = findTeam(view, userTid);
	return (
		<EntityHeader
			context={contextOf(view, season, phase)}
			title={copy.standings.title}
			facts={
				own
					? [
							{
								label: copy.terms.yourTeam.label,
								value: `${own.seasonAttrs.region} ${own.seasonAttrs.name}`,
							},
						]
					: undefined
			}
			actions={
				<SeasonSelect
					value={view.season}
					onChange={(season) => goTo(season, view.type)}
				/>
			}
			summary={
				own ? <StatGrid items={summaryItems(view, own)} size="sm" /> : null
			}
			tabs={
				<Tabs
					label={copy.standings.levelLabel}
					items={LEVELS}
					value={view.type}
					onChange={(type) => goTo(view.season, type)}
				/>
			}
		/>
	);
};

const RacePanel = ({
	race,
	view,
	markOf,
	span,
}: {
	race: Race;
	view: StandingsView;
	markOf: MarkOf;
	span: 6 | 12;
}) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<Panel title={copy.standings.playoffPicture} span={span} flush>
			<Table
				dense
				columns={raceColumns({
					season: view.season,
					markOf,
					ties: view.ties,
					title: race.title,
					clinched: hasClinches(view),
				})}
				rows={race.rows}
				rowKey={(row) => row.team.tid}
				isSubject={(row) => row.team.tid === userTid}
				groupOf={(row) => ({ key: row.group, label: RACE_LABEL[row.group] })}
			/>
		</Panel>
	);
};

const SectionPanel = ({
	section,
	view,
	markOf,
}: {
	section: Section;
	view: StandingsView;
	markOf: MarkOf;
}) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<Panel title={section.title} span={12} flush>
			<Table
				columns={standingsColumns({
					...view,
					markOf,
					clinched: hasClinches(view),
					userTid,
					diffMax: diffMax(view),
				})}
				rows={section.teams}
				rowKey={(t) => t.tid}
				isSubject={(t) => t.tid === userTid}
				groupOf={section.groupOf}
			/>
		</Panel>
	);
};

const PAIRS_PER_ROW = 4;

const tiebreakerRows = (keys: StandingsView["tiebreakers"]) => {
	const pairs = keys.map((key, i) => ({
		label: fill(copy.standings.tiebreakerLabel, { n: i + 1 }),
		value: TIEBREAKERS[key],
	}));
	return Array.from(
		{ length: Math.ceil(pairs.length / PAIRS_PER_ROW) },
		(_, row) => pairs.slice(row * PAIRS_PER_ROW, (row + 1) * PAIRS_PER_ROW),
	);
};

const TiebreakersPanel = ({ view }: { view: StandingsView }) => (
	<Panel title={copy.standings.tiebreakers} span={12}>
		<Pairs rows={tiebreakerRows(view.tiebreakers)} />
	</Panel>
);

// Two conferences race side by side, a single league race takes the full width
const raceSpan = (races: Race[]) => (races.length === 2 ? 6 : 12);

const Standings = (view: StandingsView) => {
	useTitleBar({
		title: copy.standings.title,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
				{
					key: "type",
					options: dropdownOptions.standingsType,
					value: view.type,
				},
			],
			view: "standings",
		},
	});
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const markOf = useMarkOf();
	const races = racesFor(view);
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<Header view={view} />
			<Grid>
				{races.map((race) => (
					<RacePanel
						key={race.key}
						race={race}
						view={view}
						markOf={markOf}
						span={raceSpan(races)}
					/>
				))}
				{sectionsFor(view).map((section) => (
					<SectionPanel
						key={section.key}
						section={section}
						view={view}
						markOf={markOf}
					/>
				))}
				<TiebreakersPanel view={view} />
			</Grid>
		</Page>
	);
};

export default Standings;
