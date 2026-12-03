import { navigateLeague } from "../../util/links.ts";
import {
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	SectionHeading,
	StatGrid,
	Tabs,
	TeamMark,
	Timeline,
	usePages,
} from "@fne/ui";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect, teamSlug } from "../../components/TeamSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import {
	MOVE_LABEL,
	MOVE_TYPES,
	bySeason,
	countsByType,
	moveTypeOf,
	type Move,
	type TransactionsView,
} from "./model.ts";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

// A full season holds every draft pick and signing, so the list opens on the latest moves and grows on request
const PAGE_SIZE = 100;

const TEAM_CHOICES = [
	{ value: "all" as const, label: copy.terms.allTeams.label },
	{ value: "watch" as const, label: copy.terms.watchlist.label },
];

const SEASON_CHOICES = [
	{ value: "all" as const, label: copy.terms.allSeasons.label },
];

type Route = { team: string; season: number | "all"; type: string };

const goTo = ({ team, season, type }: Route) =>
	navigateLeague(["transactions", team, season, type]);

const scopeName = (view: TransactionsView, teams: readonly TeamInfo[]) => {
	if (typeof view.team === "number") {
		const info = teams[view.team];
		return info ? `${info.region} ${info.name}` : copy.transactions.team;
	}
	return view.team === "watch"
		? copy.terms.watchlist.label
		: copy.transactions.league;
};

const moveItem = (move: Move, teams: readonly TeamInfo[]) => {
	const tid = move.tids?.[0];
	const info = tid === undefined ? undefined : teams[tid];
	return {
		key: String(move.eid),
		when: MOVE_LABEL[move.type] ?? move.type,
		content: (
			<p>
				{info ? <TeamMark team={markOfInfo(info)} size="sm" /> : null}{" "}
				<SafeHtml dirty={move.text} />
			</p>
		),
	};
};

const MoveList = ({ view }: { view: TransactionsView }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const { shown, pager } = usePages(view.events, PAGE_SIZE);
	const groups = bySeason(shown);
	const named = view.season === "all";
	return (
		<>
			{groups.map((group) => (
				<div key={group.season}>
					{named ? <SectionHeading>{group.season}</SectionHeading> : null}
					<Timeline
						label={fill(copy.transactions.movesIn, { season: group.season })}
						items={group.moves.map((m) => moveItem(m, teamInfoCache))}
						wide
					/>
				</div>
			))}
			{pager}
		</>
	);
};

// Every roster move in one dated list, filtered by team, season and kind, so a GM can trace how a rival was built
const Transactions = (view: TransactionsView) => {
	useTitleBar({
		title: copy.transactions.pageTitle,
		hideBar: true,
		dropdown: {
			fields: [
				{
					key: "team",
					options: { type: "teams", all: true, watch: true },
					value: view.team,
				},
				{
					key: "season",
					options: { type: "seasons", all: true },
					value: view.season,
				},
				{
					key: "eventType",
					options: dropdownOptions.eventType,
					value: view.eventType,
				},
			],
			view: "transactions",
		},
	});
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const type = moveTypeOf(view.eventType);
	const route: Route = {
		team: teamSlug(view.team),
		season: view.season,
		type,
	};
	return (
		<Page>
			<EntityHeader
				context={scopeName(view, teamInfoCache)}
				title={copy.transactions.pageTitle}
				actions={
					<>
						<TeamSelect
							value={view.team}
							extra={TEAM_CHOICES}
							onChange={(_, team) => goTo({ ...route, team })}
						/>
						<SeasonSelect
							value={view.season}
							extra={SEASON_CHOICES}
							onChange={(season) => goTo({ ...route, season })}
						/>
					</>
				}
				summary={
					type === "all" && view.events.length > 0 ? (
						<StatGrid items={countsByType(view.events)} size="sm" />
					) : null
				}
				tabs={
					<Tabs
						label={copy.transactions.kindsLabel}
						items={MOVE_TYPES}
						value={type}
						onChange={(next) => goTo({ ...route, type: next })}
					/>
				}
			/>
			<Panel title={copy.transactions.moves}>
				{view.events.length === 0 ? (
					<EmptyState>{EMPTY.filtered("moves")}</EmptyState>
				) : (
					<MoveList view={view} />
				)}
			</Panel>
		</Page>
	);
};

export default Transactions;
