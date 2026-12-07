import type { ReactNode } from "react";
import {
	Cluster,
	EmptyState,
	Panel,
	Select,
	usePages,
	useViewState,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { Tiles } from "./Tiles.tsx";
import {
	LAST_REGULAR_WEEK,
	countText,
	type BodyOf,
	type Ready,
} from "./model.ts";

type Scores = BodyOf<"scores">;
type Week = Scores["weeks"][number];
type Game = Week["games"][number];

const text = copy.college.scores;
const shared = copy.college.common;
const WEEK_NOTES: Record<string, string> = text.weekNotes;

const weekLabel = (week: number) => {
	const note = WEEK_NOTES[week];
	return note
		? fill(text.weekNote, { week, note })
		: fill(shared.week, { week });
};

const ALL_CONFERENCES = "";
const PAGE_SIZE = 24;
const NO_BYES = 0;

const byeCount = (byes: Week["byes"], conference: string) =>
	conference === ALL_CONFERENCES
		? Object.values(byes).reduce((sum, count) => sum + count, NO_BYES)
		: (byes[conference] ?? NO_BYES);

const metaText = (
	shown: number,
	entry: Week | undefined,
	conference: string,
) => {
	const parts = [countText(shown, shared.units.game)];
	if (entry && entry.week <= LAST_REGULAR_WEEK) {
		const byes = byeCount(entry.byes, conference);
		parts.push(
			fill(text.byes, { programs: countText(byes, shared.units.program) }),
		);
	}
	return parts.join(", ");
};

type WeekProps = {
	week: number;
	season: number;
	entry: Week | undefined;
	games: Game[];
	conference: string;
	filters: ReactNode;
};

const WeekPanel = ({
	week,
	season,
	entry,
	games,
	conference,
	filters,
}: WeekProps) => {
	const { shown, pager } = usePages(
		games,
		PAGE_SIZE,
		`${week}-${conference}`,
		"scores",
	);
	return (
		<Panel
			title={weekLabel(week)}
			sub={metaText(games.length, entry, conference)}
			actions={filters}
		>
			{games.length === 0 ? (
				<EmptyState>{text.empty}</EmptyState>
			) : (
				<Tiles games={shown} season={season} />
			)}
			{pager}
		</Panel>
	);
};

type Picks = {
	week: number;
	conference: string;
	conferences: string[];
	revealed: number;
	onWeek: (week: number) => void;
	onConference: (conference: string) => void;
};

const Filters = (picks: Picks) => (
	<Cluster>
		<Select
			aria-label={copy.terms.week.label}
			value={picks.week}
			onChange={(e) => picks.onWeek(Number(e.target.value))}
		>
			{Array.from({ length: picks.revealed }, (_, i) => i + 1).map((week) => (
				<option key={week} value={week}>
					{weekLabel(week)}
				</option>
			))}
		</Select>
		<Select
			aria-label={shared.conference}
			value={picks.conference}
			onChange={(e) => picks.onConference(e.target.value)}
		>
			<option value={ALL_CONFERENCES}>{shared.allConferences}</option>
			{picks.conferences.map((name) => (
				<option key={name} value={name}>
					{name}
				</option>
			))}
		</Select>
	</Cluster>
);

const Notice = ({ children }: { children: string }) => (
	<Panel title={copy.college.league.tabs.scores}>
		<EmptyState>{children}</EmptyState>
	</Panel>
);

export const ScoresTab = ({ view, body }: { view: Ready; body: Scores }) => {
	const [picked, setPicked] = useViewState<number | undefined>(
		"scores-week",
		undefined,
	);
	const [conference, setConference] = useViewState(
		"scores-conference",
		ALL_CONFERENCES,
	);
	if (view.revealedWeek === 0) {
		return <Notice>{text.notStarted}</Notice>;
	}
	if (!body.kept) {
		return <Notice>{text.notKept}</Notice>;
	}
	const week = Math.min(picked ?? view.revealedWeek, view.revealedWeek);
	const entry = body.weeks.find((candidate) => candidate.week === week);
	const all = entry?.games ?? [];
	const games =
		conference === ALL_CONFERENCES
			? all
			: all.filter((row) => row.conferences.includes(conference));
	return (
		<WeekPanel
			week={week}
			season={view.season}
			entry={entry}
			games={games}
			conference={conference}
			filters={
				<Filters
					week={week}
					conference={conference}
					conferences={body.conferences}
					revealed={view.revealedWeek}
					onWeek={setPicked}
					onConference={setConference}
				/>
			}
		/>
	);
};
