import clsx from "clsx";
import type { ScheduleGame, ScheduleRow } from "@fne/football";
import { Tip } from "@fne/ui";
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

const Marker = ({ game, pick }: { game: ScheduleGame; pick: Picking }) =>
	game.result ? (
		<a className="sc-tl-mark sc-tl-done" href={boxScoreUrl(pick.tid, game)}>
			<OutcomeLetter outcome={game.result.outcome} />
		</a>
	) : (
		<button
			type="button"
			className={clsx(
				"sc-tl-mark",
				game.gid === pick.nextGid && "sc-tl-next",
				game.gid === pick.selectedGid && "sc-tl-selected",
			)}
			aria-pressed={game.gid === pick.selectedGid}
			onClick={() => pick.onSelect(game.gid)}
		/>
	);

const GameCell = ({ game, pick }: { game: ScheduleGame; pick: Picking }) => {
	const opp = pick.teams[game.oppTid];
	return (
		<li title={gameTitle(game, opp)}>
			<span className="sc-tl-wk">
				{game.week ?? copy.schedule.timeline.playoffsShort}
			</span>
			<Marker game={game} pick={pick} />
			<span className="sc-tl-opp">
				{game.home ? "" : "@"}
				{opp?.abbrev}
			</span>
		</li>
	);
};

// The whole season on one line: played weeks show the result and open the box score, upcoming ones pick the matchup beside the table
export const Timeline = ({
	rows,
	...pick
}: Picking & { rows: readonly ScheduleRow[] }) => (
	<ol className="sc-tl" aria-label={copy.schedule.timeline.label}>
		{rows.map((row) =>
			row.kind === "game" ? (
				<GameCell key={row.gid} game={row} pick={pick} />
			) : row.kind === "tradeDeadline" ? (
				<li key={row.gid} className="sc-tl-event">
					<Tip tip={copy.schedule.table.events.tradeDeadline}>
						{copy.schedule.timeline.tradeDeadlineShort}
					</Tip>
				</li>
			) : null,
		)}
	</ol>
);
