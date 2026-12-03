import { signed } from "@fne/kernel";
import { Tip, Text } from "@fne/ui";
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
	return shown > 0 ? "ds-win" : shown < 0 ? "ds-loss" : undefined;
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
			<div className="mc-last">
				<Text tone="muted" as="p">
					{copy.liveGame.lastPlay.none}
				</Text>
			</div>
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
		<div className={`mc-last t${play.t}`}>
			<div>
				<p className="ctx">
					{fill(copy.liveGame.lastPlay.heading, {
						kind: playKindLabel(play).toLowerCase(),
						period: periodLabel(play.quarter, numPeriods),
						clock: formatClock(play.clock),
					})}
				</p>
				<p className="what">
					<span className="mc-team-ink">{teams[play.t].abbrev}</span>{" "}
					{text?.title ?? playText(play)}
				</p>
				<p className="more">{more}</p>
			</div>
			{play.epa !== undefined ? (
				<div className="mc-delta">
					<small>
						<Tip tip={copy.liveGame.lastPlay.epaTip}>
							{copy.terms.epa.label}
						</Tip>
					</small>
					<b className={tone(play.epa)}>{signed(play.epa, EPA_DIGITS)}</b>
				</div>
			) : null}
			{wpa !== undefined ? (
				<div className="mc-delta">
					<small>
						<Tip
							tip={fill(copy.liveGame.lastPlay.winProbTip, {
								team: teams[play.t].abbrev,
							})}
						>
							{copy.liveGame.lastPlay.winProb}
						</Tip>
					</small>
					<b className={tone(wpa)}>{wpDelta(wpa)}</b>
				</div>
			) : null}
		</div>
	);
};
