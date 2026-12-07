import { navigateLeague } from "../../util/links.ts";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { PHASE_TEXT, TIEBREAKERS } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import {
	ExplorerLayout,
	FilterBar,
	Panel,
	Segmented,
	Table,
	Text,
	teamAccentVars,
	type MarkTeam,
	type Option,
} from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { standingsColumns, type MarkOf } from "./columns.tsx";
import { PlayoffPicture } from "./PlayoffPicture.tsx";
import {
	diffMax,
	findTeam,
	hasClinches,
	racesFor,
	sectionsFor,
	type Section,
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

const Filters = ({ view }: { view: StandingsView }) => (
	<FilterBar>
		<Segmented
			label={copy.standings.levelLabel}
			items={LEVELS}
			value={view.type}
			onChange={(type) => goTo(view.season, type)}
		/>
		<SeasonSelect
			value={view.season}
			onChange={(season) => goTo(season, view.type)}
		/>
	</FilterBar>
);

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
		<Panel title={section.title} flush>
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

const tiebreakerRules = (keys: StandingsView["tiebreakers"]) =>
	keys.map((key, i) => `${i + 1} ${TIEBREAKERS[key]}`).join(", ");

const Standings = (view: StandingsView) => {
	const { teamInfoCache, userTid, phase, season } = useLocal([
		"teamInfoCache",
		"userTid",
		"phase",
		"season",
	]);
	const markOf = useMarkOf();
	const own = findTeam(view, userTid);
	const races = racesFor(view);
	return (
		<ExplorerLayout
			header={{
				title: copy.standings.title,
				context: contextOf(view, season, phase),
				facts: own
					? [
							{
								label: copy.terms.yourTeam.label,
								value: `${own.seasonAttrs.region} ${own.seasonAttrs.name}`,
							},
						]
					: undefined,
				accent: teamAccentVars(teamInfoCache[userTid]?.colors ?? []),
			}}
			filters={<Filters view={view} />}
		>
			{races.length > 0 ? (
				<PlayoffPicture races={races} view={view} own={own} />
			) : null}
			{sectionsFor(view).map((section) => (
				<SectionPanel
					key={section.key}
					section={section}
					view={view}
					markOf={markOf}
				/>
			))}
			<Text tone="sub" as="p">
				{fill(copy.standings.tiebreakersNote, {
					rules: tiebreakerRules(view.tiebreakers),
				})}
			</Text>
		</ExplorerLayout>
	);
};

export default Standings;
