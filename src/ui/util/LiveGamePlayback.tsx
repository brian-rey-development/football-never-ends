import type { PlayByPlayEventOutput, PlayByPlayEventStat } from "@fne/football";
import { copy } from "../copy.ts";
import type { ReactNode } from "react";
import { formatClock } from "../../common/formatClock.ts";
import { formatScoringSummaryEvent } from "@fne/football";
import {
	addStat,
	getEventTeam,
	hasStat,
	LiveGamePlaybackBase,
	setStat,
	type LiveGameEntry,
	type LiveGameFastForward,
} from "./LiveGamePlaybackBase.ts";
import { applyClock, settlePreviousPlay } from "./playback/clock.tsx";
import { getText } from "./playback/getText.ts";
import { isPossessionChange } from "./playback/possession.ts";
import {
	processOffsettingPenalties,
	processPenalty,
} from "./playback/penalties.ts";
import {
	countsTowardsPlay,
	startShootoutShot,
	startShootoutState,
	startSubPlay,
	startsSubPlay,
	updatePlayTags,
	updatePlayYards,
} from "./playback/playEvents.ts";
import {
	addPlay,
	getCurrentPlay,
	getDefaultSportState,
} from "./playback/plays.ts";
import type { BoxScore, Event, PlayEvent } from "./playback/types.ts";

const T = copy.liveGamePlayback;

const TEXT_ONLY_EVENTS = new Set<Event["type"]>([
	"twoMinuteWarning",
	"gameOver",
	"shootoutStart",
	"shootoutTie",
]);

export class LiveGamePlayback extends LiveGamePlaybackBase<
	PlayByPlayEventOutput,
	BoxScore
> {
	override readonly sportState = getDefaultSportState();

	// Was the latest entry from `next` a change of possession? See isPossessionChange for details.
	private possessionChange = false;

	override next() {
		this.possessionChange = false;
		return super.next();
	}

	// Only meaningful right after an entry that changed the score
	private get latestScoreInfo() {
		return this.sportState.plays.at(-1)?.scoreInfo;
	}

	protected override getScoreLabel() {
		if (this.boxScore.shootout) {
			return "It's good!";
		}

		// If no score type, then it must be a penalty overturning a score
		return `${this.latestScoreInfo?.long ?? "Penalty overturned score"}!`;
	}

	protected override getScoreTeam(entry: LiveGameEntry) {
		// A safety is credited to the other team
		if (this.latestScoreInfo?.type === "SF" && entry.t !== undefined) {
			return entry.t === 0 ? 1 : 0;
		}

		return entry.t;
	}

	// The time is shown with the down and distance, not on each entry
	protected override getClockText() {
		return undefined;
	}

	override getFastForwards(): LiveGameFastForward[] {
		if (this.boxScore.shootout) {
			return [];
		}

		return [
			{
				label: T.changeOfPossession,
				keyboardShortcut: "c",
				start: () => {
					// If currently on a change of possession, play through it before looking for the next one
					let waitingForCurrentToEnd = this.possessionChange;

					return () => {
						if (waitingForCurrentToEnd && !this.possessionChange) {
							waitingForCurrentToEnd = false;
						}

						return !waitingForCurrentToEnd && this.possessionChange;
					};
				},
			},
		];
	}

	protected override processStat(e: PlayByPlayEventStat) {
		this.addPeriodPts(e);

		const t = this.boxScore.teams[e.t];
		if (hasStat(t, e.s) && e.s !== "min") {
			if (e.pid != undefined) {
				const p = this.playersByPid[e.pid]!;
				if (e.s.endsWith("Lng")) {
					setStat(p, e.s, e.amt);
				} else {
					addStat(p, e.s, e.amt);
				}
			}
			addStat(t, e.s, e.amt);
		}
	}

	// A clock event comes before each play, with the situation at the snap
	private processClock(
		e: Extract<Event, { type: "clock" }>,
	): LiveGameEntry | undefined {
		const { boxScore, sportState } = this;
		const eventT = getEventTeam(e);
		const { entry, awaitingKickoff } = applyClock(
			e,
			boxScore,
			sportState,
			eventT,
		);

		addPlay(sportState, {
			down: e.down,
			toGo: e.toGo,
			scrimmage: e.scrimmage,
			intendedPossessionChange: awaitingKickoff,
			subPlay: false,
			t: eventT,
		});
		settlePreviousPlay(sportState, e);

		boxScore.possession = eventT;

		return entry;
	}

	// Some events are not shown in the play-by-play, like the handoff on a QB keeper
	private getPlayEntry(e: PlayEvent, text: ReactNode): LiveGameEntry {
		if (e.type === "injury") {
			this.playersByPid[e.injuredPID]!.injury = {
				type: "Injured",
				gamesRemaining: -1,
			};
		}

		this.boxScore.time = formatClock(e.clock);
		getCurrentPlay(this.sportState).texts.push(text);

		return {
			t: getEventTeam(e),
			text,
			textOnly: TEXT_ONLY_EVENTS.has(e.type),
		};
	}

	private processPlayFlags(e: PlayEvent, text: ReactNode) {
		const { sportState } = this;

		if (e.type === "flag") {
			getCurrentPlay(sportState).flags.push(null);
		} else if (e.type === "penalty" && e.offsetStatus !== "offset") {
			processPenalty(sportState, this.upcomingEvents(), e, text);
		} else if (e.type === "penaltyCount" && e.offsetStatus === "offset") {
			processOffsettingPenalties(sportState, this.upcomingEvents(), text);
		} else if (countsTowardsPlay(e) && !sportState.awaitingAfterTouchdown) {
			const play = getCurrentPlay(sportState);
			play.countsTowardsNumPlays = true;
			play.countsTowardsYards = true;
		}
	}

	private processPlayEvent(
		e: PlayEvent,
		isScoringEvent: boolean,
	): LiveGameEntry | undefined {
		const { boxScore, sportState } = this;

		if (e.type === "interception") {
			// Interceptions are always turnovers, so set it here. But for fumbles we need to wait for the recovery, done elsewhere
			getCurrentPlay(sportState).turnover = true;
		}

		const text = getText(e, boxScore.numPeriods);
		const entry = text === undefined ? undefined : this.getPlayEntry(e, text);

		this.processPlayFlags(e, text);
		updatePlayYards(sportState, e);
		updatePlayTags(sportState, e, isScoringEvent);

		return entry;
	}

	private processPeriod(
		e: Extract<Event, { type: "quarter" | "overtime" }>,
	): LiveGameEntry {
		const { boxScore, sportState } = this;
		const text = getText(e, boxScore.numPeriods);
		boxScore.time = formatClock(e.clock);
		if (e.startsWithKickoff) {
			sportState.newPeriodText = text;
			sportState.plays = [];
		}
		return {
			t: undefined,
			text,
			textOnly: true,
		};
	}

	private beforeEvent(e: Event, eventT: ReturnType<typeof getEventTeam>) {
		if (e.type === "shootoutStart") {
			this.startShootout();
			startShootoutState(this.sportState);
		}

		if (startsSubPlay(e)) {
			startSubPlay(this.sportState, e, eventT);
		}

		if (e.type === "shootoutShot") {
			startShootoutShot(this.sportState, eventT);
		}
	}

	private dispatchEvent(
		e: Event,
		isScoringEvent: boolean,
	): LiveGameEntry | undefined {
		const { boxScore } = this;

		if (e.type === "clock") {
			return this.processClock(e);
		}
		if (e.type === "stat") {
			this.processStat(e);
		} else if (e.type === "removeLastScore") {
			// This happens a tick after sportState is updated, which I think is okay
			boxScore.scoringSummary.pop();
		} else if (e.type === "quarter" || e.type === "overtime") {
			return this.processPeriod(e);
		} else if (e.type === "timeouts") {
			boxScore.teams[0].timeouts = e.timeouts[0];
			boxScore.teams[1].timeouts = e.timeouts[1];
		} else if (e.type !== "init") {
			return this.processPlayEvent(e, isScoringEvent);
		}
	}

	private applyPossessionChange(
		e: Event,
		eventT: ReturnType<typeof getEventTeam>,
	) {
		this.possessionChange = isPossessionChange(e);

		if (
			e.type === "puntReturn" ||
			e.type === "kickoffReturn" ||
			e.type === "interception" ||
			(e.type === "fumbleRecovery" && e.lost)
		) {
			this.boxScore.possession = eventT;
		} else if (e.type === "turnoverOnDowns") {
			this.boxScore.possession = eventT === 0 ? 1 : 0;
		}
	}

	protected override processEvent(e: Event): LiveGameEntry | undefined {
		const eventT = getEventTeam(e);

		const scoringSummaryEvent = formatScoringSummaryEvent(
			e,
			this.numPeriodsStarted,
		);

		this.startPeriodIfNeeded(e.type === "quarter" || e.type === "overtime");
		this.beforeEvent(e, eventT);

		const entry = this.dispatchEvent(e, scoringSummaryEvent !== undefined);

		if (entry) {
			this.applyPossessionChange(e, eventT);
		}

		if (scoringSummaryEvent) {
			this.boxScore.scoringSummary.push(scoringSummaryEvent);
		}

		return entry;
	}
}
