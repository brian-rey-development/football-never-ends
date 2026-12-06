import type { ScheduleGame, ScheduleRow } from "@fne/football";
import { SeasonStrip, Tip, type StripSlot } from "@fne/ui";
import { boxScoreUrl, scoreText, weekLabel } from "./format.ts";
import { OutcomeLetter } from "./Outcome.tsx";
import type { TeamInfo } from "../../util/teamMark.ts";
import { copy, fill } from "../../copy.ts";

type Picking = {
	tid: number;
	teams: readonly TeamInfo[];
	selectedGid: number | undefined;
	nextGid: number | undefined;
	onSelect: (gid: number) => void;
};

const gameTitle = (game: ScheduleGame, opp: TeamInfo | undefined) => {
	const where = game.home ? copy.gameShared.vs : copy.gameShared.at;
	const result = game.result
		? fill(copy.schedule.timeline.result, {
				outcome: game.result.outcome,
				score: scoreText(game.result.pts, game.result.oppPts),
			})
		: "";
	return fill(copy.schedule.timeline.gameTitle, {
		week: weekLabel(game),
		where,
		region: opp?.region ?? "",
		result,
	});
};

const markOf = (game: ScheduleGame, title: string, pick: Picking) =>
	game.result
		? {
				kind: "link" as const,
				href: boxScoreUrl(pick.tid, game),
				content: <OutcomeLetter outcome={game.result.outcome} />,
			}
		: {
				kind: "pick" as const,
				label: title,
				selected: game.gid === pick.selectedGid,
				next: game.gid === pick.nextGid,
				onPick: () => pick.onSelect(game.gid),
			};

const gameSlot = (game: ScheduleGame, pick: Picking): StripSlot => {
	const opp = pick.teams[game.oppTid];
	const title = gameTitle(game, opp);
	return {
		key: game.gid,
		kind: "game",
		top: game.week ?? copy.schedule.timeline.playoffsShort,
		bottom: `${game.home ? "" : "@"}${opp?.abbrev ?? ""}`,
		title,
		mark: markOf(game, title, pick),
	};
};

const slotOf = (row: ScheduleRow, pick: Picking): StripSlot | null => {
	if (row.kind === "game") {
		return gameSlot(row, pick);
	}
	return row.kind === "tradeDeadline"
		? {
				key: row.gid,
				kind: "event",
				content: (
					<Tip tip={copy.schedule.table.events.tradeDeadline}>
						{copy.schedule.timeline.tradeDeadlineShort}
					</Tip>
				),
			}
		: null;
};

// The whole season on one line: played weeks show the result and open the box score, upcoming ones pick the matchup beside the table
export const Timeline = ({
	rows,
	...pick
}: Picking & { rows: readonly ScheduleRow[] }) => (
	<SeasonStrip
		label={copy.schedule.timeline.label}
		slots={rows.flatMap((row) => slotOf(row, pick) ?? [])}
	/>
);
