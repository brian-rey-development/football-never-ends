import { signed } from "@fne/kernel";
import { LastPlayCard, LastPlayText, PlayDelta, Tip, Text } from "@fne/ui";
import type { Play } from "../../util/matchCenter/index.ts";
import { describePlay } from "./feedText.ts";
import {
	periodLabel,
	playKindLabel,
	playText,
	LANE_LABELS,
	wpDelta,
	situationText,
	type TeamLabel,
	EPA_DIGITS,
} from "./format.ts";
import { formatClock } from "../../../common/formatClock.ts";
import { copy, fill } from "../../copy.ts";

const lastResolved = (plays: readonly Play[]) =>
	plays.findLast(
		(p) => p.closed && p.kind !== "other" && p.kind !== "conversion",
	);

const PASS_SIDE: Record<string, string> = copy.liveGame.lastPlay.sides;

const detail = (play: Play) => {
	if (play.pass) {
		const air =
			play.pass.airYds === undefined
				? ""
				: fill(copy.liveGame.lastPlay.airSuffix, { n: play.pass.airYds });
		return fill(copy.liveGame.lastPlay.passDetail, {
			side: PASS_SIDE[play.pass.loc ?? "middle"] ?? "",
			air,
		});
	}
	if (play.run?.lane) {
		return fill(copy.liveGame.lastPlay.runDetail, {
			lane: LANE_LABELS[play.run.lane][1].toLowerCase(),
		});
	}
	return undefined;
};

const outcome = (play: Play) =>
	play.touchdown
		? copy.liveGame.lastPlay.outcomes.touchdown
		: play.turnover
			? copy.liveGame.lastPlay.outcomes.turnover
			: play.firstDown
				? copy.liveGame.lastPlay.outcomes.firstDown
				: undefined;

const TONE_STEP = 100;

// Rounded first, so a value shown as zero is never colored as a gain or a loss
const tone = (value: number) => {
	const shown = Math.round(value * TONE_STEP);
	return shown > 0 ? "win" : shown < 0 ? "loss" : undefined;
};

export const LastPlay = ({
	plays,
	teams,
	numPeriods,
}: {
	plays: readonly Play[];
	teams: readonly [TeamLabel, TeamLabel];
	numPeriods: number;
}) => {
	const play = lastResolved(plays);
	if (!play) {
		return (
			<LastPlayCard>
				<Text tone="muted" as="p">
					{copy.liveGame.lastPlay.none}
				</Text>
			</LastPlayCard>
		);
	}
	const wpa =
		play.wpa === undefined ? undefined : play.t === 0 ? play.wpa : -play.wpa;
	const text = describePlay(play, teams);
	const situation =
		play.kind === "kickoff" || play.kind === "conversion"
			? undefined
			: situationText(play, teams);
	const more = [text?.detail, detail(play), situation, outcome(play)]
		.filter(Boolean)
		.join(" · ");
	return (
		<LastPlayCard side={play.t}>
			<LastPlayText
				heading={fill(copy.liveGame.lastPlay.heading, {
					kind: playKindLabel(play).toLowerCase(),
					period: periodLabel(play.quarter, numPeriods),
					clock: formatClock(play.clock),
				})}
				team={teams[play.t].abbrev}
				title={text?.title ?? playText(play)}
				more={more}
			/>
			{play.epa !== undefined ? (
				<PlayDelta
					label={
						<Tip tip={copy.liveGame.lastPlay.epaTip}>
							{copy.terms.epa.label}
						</Tip>
					}
					value={signed(play.epa, EPA_DIGITS)}
					tone={tone(play.epa)}
				/>
			) : null}
			{wpa !== undefined ? (
				<PlayDelta
					label={
						<Tip
							tip={fill(copy.liveGame.lastPlay.winProbTip, {
								team: teams[play.t].abbrev,
							})}
						>
							{copy.liveGame.lastPlay.winProb}
						</Tip>
					}
					value={wpDelta(wpa)}
					tone={tone(wpa)}
				/>
			) : null}
		</LastPlayCard>
	);
};
