import { medianOr } from "@fne/kernel";
import type { DraftedPlayer } from "@fne/football";
import { Key, KeyItem, Panel } from "@fne/ui";
import { Scatter, type ScatterPoint } from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";

const HEIGHT = 300;
const MIN_PICKS = 2;

// The first round holds one pick per team, so its last pick is the class's picks per round
const picksPerRound = (players: readonly DraftedPlayer[]) =>
	Math.max(...players.filter((p) => p.round === 1).map((p) => p.pick), 0);

const pointsOf = (
	players: readonly DraftedPlayer[],
	userTid: number,
	abbrevOf: (tid: number) => string | undefined,
): ScatterPoint[] => {
	const perRound = picksPerRound(players);
	return players
		.map((p) => ({
			id: p.pid,
			name: p.name,
			abbrev: abbrevOf(p.tid),
			x: perRound * (p.round - 1) + p.pick,
			y: p.av,
			mine: false,
			subject: p.tid === userTid,
			href: helpers.leagueUrl(["player", p.pid]),
		}))
		.toSorted((a, b) => Number(b.subject) - Number(a.subject) || b.y - a.y);
};

// What each pick of the class became over a career, with the user's picks in the accent. The best of them is named
export const PickChart = ({
	players,
}: {
	players: readonly DraftedPlayer[];
}) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const points = pointsOf(
		players,
		userTid,
		(tid) => teamInfoCache[tid]?.abbrev,
	);
	if (points.length < MIN_PICKS) {
		return null;
	}
	return (
		<Panel
			title={copy.draftHistory.chart.title}
			span={12}
			actions={
				<Key>
					{points.some((p) => p.subject) ? (
						<KeyItem kind="dot" color="var(--accent)">
							{copy.draftHistory.chart.yourPicks}
						</KeyItem>
					) : null}
					<KeyItem kind="dot">{copy.draftHistory.chart.otherTeams}</KeyItem>
					<KeyItem kind="dashed">{copy.draftHistory.chart.median}</KeyItem>
				</Key>
			}
		>
			<Scatter
				points={points}
				x={{
					label: copy.draftHistory.chart.x,
					format: String,
					median: medianOr(
						points.map((p) => p.x),
						0,
					),
				}}
				y={{
					label: copy.draftHistory.chart.y,
					format: String,
					median: medianOr(
						points.map((p) => p.y),
						0,
					),
				}}
				height={HEIGHT}
				label={copy.draftHistory.chart.aria}
			/>
		</Panel>
	);
};
