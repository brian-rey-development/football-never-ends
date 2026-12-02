import { formatScoringSummaryEvent } from "../../scoringSummary.ts";
import {
	type PlayByPlayEvent,
	type PlayByPlayEventInput,
	type PlayByPlayEventInputScore,
	type PlayByPlayEventOutput,
	type PlayByPlayEventScore,
	type TeamNum,
} from "../../playByPlay.ts";

type ClockSnap = {
	awaitingKickoff: TeamNum | undefined;
	awaitingAfterTouchdown: boolean;
	clock: number;
	down: number;
	quarter: number;
	scoreDiff: number;
	scrimmage: number;
	t: TeamNum;
	toGo: number;
};

// Collects the play-by-play of a game when active, and the scoring summary always
export class PlayByPlayLogger {
	active: boolean;

	playByPlay: PlayByPlayEvent<PlayByPlayEventOutput>[] = [];

	scoringSummary: (
		| PlayByPlayEventScore
		| {
				type: "removeLastScore";
		  }
	)[] = [];

	private quarter = 1;

	// Scoring events from the current play, which need their clock updated by setClockForScores because a score happens at the end of a play, not when the play started
	private currentPlayScores: {
		playByPlayEvent: PlayByPlayEventInputScore | undefined;
		scoringSummaryEvent: PlayByPlayEventScore;
	}[] = [];

	constructor(active: boolean) {
		this.active = active;
	}

	logEvent(event: PlayByPlayEventInput) {
		if (event.type === "quarter" || event.type === "overtime") {
			this.quarter += 1;
		}

		let playByPlayEvent;
		if (this.active) {
			playByPlayEvent = {
				...event,
			};
			this.playByPlay.push(playByPlayEvent);
		}

		const scoringSummaryEvent = formatScoringSummaryEvent(event, this.quarter);
		if (scoringSummaryEvent) {
			this.scoringSummary.push(scoringSummaryEvent);
			this.currentPlayScores.push({
				playByPlayEvent: playByPlayEvent as
					| PlayByPlayEventInputScore
					| undefined,
				scoringSummaryEvent,
			});
		}
	}

	logStat(t: TeamNum, pid: number | undefined | null, s: string, amt: number) {
		if (!this.active) {
			return;
		}

		this.playByPlay.push({
			type: "stat",
			t,
			pid,
			s,
			amt,
		});
	}

	setClockForScores(clock: number) {
		for (const {
			playByPlayEvent,
			scoringSummaryEvent,
		} of this.currentPlayScores) {
			if (playByPlayEvent) {
				playByPlayEvent.clock = clock;
			}
			scoringSummaryEvent.clock = clock;
		}
		this.currentPlayScores = [];
	}

	logClock(snap: ClockSnap) {
		if (!this.active) {
			return;
		}

		// Spelled out so the event keeps its key order whatever order the caller built the snap in
		this.playByPlay.push({
			type: "clock",
			awaitingKickoff: snap.awaitingKickoff,
			awaitingAfterTouchdown: snap.awaitingAfterTouchdown,
			clock: snap.clock,
			down: snap.down,
			quarter: snap.quarter,
			scoreDiff: snap.scoreDiff,
			scrimmage: snap.scrimmage,
			t: snap.t,
			toGo: snap.toGo,
		});
	}

	removeLastScore() {
		if (this.active) {
			this.playByPlay.push({
				type: "removeLastScore",
			});
		}

		this.scoringSummary.push({
			type: "removeLastScore",
		});
	}

	// The scores that stood, without the ones a penalty took back
	finalScoringSummary() {
		return this.scoringSummary.filter(
			(current, i): current is PlayByPlayEventScore =>
				current.type !== "removeLastScore" &&
				this.scoringSummary[i + 1]?.type !== "removeLastScore",
		);
	}

	getPlayByPlay(): PlayByPlayEvent<PlayByPlayEventOutput>[] | undefined {
		if (!this.active) {
			return;
		}

		return [
			{
				type: "init",
			},
			...this.playByPlay,
		];
	}
}
