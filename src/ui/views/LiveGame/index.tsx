import { clamp } from "@fne/kernel";
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { View } from "@fne/contract";
import { getSeconds } from "../../../common/formatClock.ts";
import useLocalStorageState from "use-local-storage-state";
import { LiveGamePlayback } from "../../util/LiveGamePlayback.tsx";
import type { LiveGameEntry } from "../../util/LiveGamePlaybackBase.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import {
	PlayPauseNext,
	type FastForward,
} from "../../components/PlayPauseNext.tsx";
import { Confetti } from "./Confetti.tsx";
import { getPeriodName } from "../../../common/getPeriodName.ts";
import { updateRecordForGameResult } from "../../../common/updateRecordForGameResult.ts";
import { useMatchCenter, type CenterProps } from "./MatchCenter.tsx";
import { SpeedPresets } from "./SpeedPresets.tsx";
import type { MatchEvent } from "../../util/matchCenter/index.ts";
import { copy, fill } from "../../copy.ts";
import { trackMs, type FieldTrack } from "../../../common/fieldTrack.ts";
import { snapStarted } from "./fieldGame.ts";
import { PlaySheet } from "./PlaySheet.tsx";
import { useLiveFeed } from "./useLiveFeed.ts";
import type { SheetCall, SheetPoint } from "../../../common/liveCall.ts";
import {
	MatchFrame,
	MatchNotice,
	PageLoading,
	ProfileLayout,
	usePageTitle,
} from "@fne/ui";

const onLiveSimOver = () => {
	// Send to worker, rather than doing `localActions.update({ liveGameInProgress: false });`, so it works in all tabs
	toWorker("main", "onLiveSimOver", undefined);
};

type PlayByPlayEntryInfo = LiveGameEntry & {
	key: number;
};

const DEFAULT_SPEED = 7;

const speedToMs = (speed: number) => {
	return 4000 / 1.2 ** speed;
};

const getNavigateWarning = (exhibition: boolean | undefined) => {
	return exhibition
		? copy.liveGame.navigateWarning.exhibition
		: copy.liveGame.navigateWarning.saved;
};

type MatchPageProps = CenterProps & { overlay: ReactNode; notice: ReactNode };

// The match page is one entity profile: the game's identity and tabs, the scoreboard, then the panels of the chosen tab
const MatchPage = ({ overlay, notice, ...props }: MatchPageProps) => {
	const { colors, identity, board, ...parts } = useMatchCenter(props);
	return (
		<MatchFrame colors={colors} embedded>
			{overlay}
			<ProfileLayout
				identity={identity}
				lead={
					<>
						{notice}
						{board}
					</>
				}
				{...parts}
			/>
		</MatchFrame>
	);
};

export const LiveGame = (
	props: View<"liveGame"> & {
		fieldTracks?: FieldTrack[];
		point?: SheetPoint;
	},
) => {
	const feed = useLiveFeed(props);
	const [paused, setPaused] = useState(false);
	const pausedRef = useRef(paused);
	const [speed, setSpeed] = useLocalStorageState("live-game-speed", {
		defaultValue: String(DEFAULT_SPEED),
	});
	const speedRef = useRef(Number.parseInt(speed));
	// The value is never read, setting it is what re-renders as the playback mutates the box score
	const [, setPlayIndex] = useState(-1);
	const [started, setStarted] = useState(false);
	const [confetti, setConfetti] = useState<{
		colors?: [string, string, string];
		display: boolean;
	}>({
		display: false,
	});

	// Empty until the game loads
	const boxScore = useRef(
		props.initialBoxScore ?? ({} as NonNullable<typeof props.initialBoxScore>),
	);

	// All state about the playback of the game lives in here. It's created as soon as the game is available, so the first render of the game already has it.
	const playback = useRef<LiveGamePlayback | undefined>(undefined);
	if (!playback.current && feed.events) {
		boxScore.current = props.initialBoxScore;
		playback.current = new LiveGamePlayback(props.initialBoxScore, feed.events);
		playback.current.open = feed.coached;
	}

	const playByPlayDiv = useRef<HTMLDivElement | null>(null);
	const componentIsMounted = useRef(false);
	const playbackTimeoutId = useRef<number | undefined>(undefined);

	const playByPlayEntries = useRef<PlayByPlayEntryInfo[]>([]);

	const navigateWarning = getNavigateWarning(boxScore.current.exhibition);

	const { setDirty } = useBlocker({
		message: navigateWarning,
		initialDirty: true,
	});

	const clearPlaybackTimeout = useCallback(() => {
		window.clearTimeout(playbackTimeoutId.current);
		playbackTimeoutId.current = undefined;
	}, []);

	// A snap on the field takes as long as it took to play, quicker or slower with the chosen speed
	const waitAfter = useCallback(
		(before: number, after: number) => {
			const step = speedToMs(speedRef.current);
			const pace = step / speedToMs(DEFAULT_SPEED);
			const snap = snapStarted(
				feed.tracks,
				feed.events as MatchEvent[] | undefined,
				{ before, after },
			);
			return snap ? Math.max(step, trackMs(snap) * pace) : step;
		},
		[feed.events, feed.tracks],
	);

	// Make sure to call setPlayIndex after calling this! Can't be done inside because React is not always smart enough to batch renders
	const processToNextPause = useCallback(
		function processToNextPauseInner(force?: boolean): number {
			const pb = playback.current;
			if (
				!componentIsMounted.current ||
				(pausedRef.current && !force) ||
				!pb ||
				boxScore.current.gameOver ||
				// A coached game that has shown everything waits for the next call
				(pb.open && pb.done)
			) {
				return 0;
			}

			const startSeconds = getSeconds(boxScore.current.time);

			const before = pb.eventsPlayed;
			const entry = pb.next();
			if (entry) {
				playByPlayEntries.current.unshift({
					...entry,
					key: playByPlayEntries.current.length,
				});
			}

			if (!pb.done) {
				if (!pausedRef.current) {
					clearPlaybackTimeout();
					playbackTimeoutId.current = window.setTimeout(
						() => {
							processToNextPauseInner();
							setPlayIndex((prev) => prev + 1);
						},
						waitAfter(before, pb.eventsPlayed),
					);
				}
			} else if (!pb.open) {
				// Update team records with result of game
				if (!boxScore.current.exhibition) {
					for (const t of boxScore.current.teams) {
						updateRecordForGameResult(t, boxScore.current, props.otl, 1);

						if (
							props.confetti &&
							boxScore.current.playoffs &&
							t.playoffs &&
							boxScore.current.won.tid === t.tid
						) {
							setConfetti({
								display: true,
								colors: t.colors,
							});
						}
					}
				}

				if (!boxScore.current.exhibition) {
					setDirty(false);
				}
				onLiveSimOver();
			}

			const endSeconds = getSeconds(boxScore.current.time);

			// This is negative when rolling over to a new quarter
			const elapsedSeconds = startSeconds - endSeconds;
			return elapsedSeconds;
		},
		[clearPlaybackTimeout, props.confetti, props.otl, setDirty, waitAfter],
	);

	useEffect(() => {
		componentIsMounted.current = true;

		return () => {
			componentIsMounted.current = false;
			clearPlaybackTimeout();
			onLiveSimOver();
		};
	}, [clearPlaybackTimeout]);

	useEffect(() => {
		if (props.events && !started) {
			setStarted(true);

			clearPlaybackTimeout();
			playbackTimeoutId.current = window.setTimeout(() => {
				processToNextPause();
				setPlayIndex((prev) => prev + 1);
			}, speedToMs(DEFAULT_SPEED));
		}
	}, [clearPlaybackTimeout, processToNextPause, props.events, started]);

	const setSpeedValue = (value: number) => {
		setSpeed(String(value));
		speedRef.current = value;
	};

	const handlePause = useCallback(() => {
		setPaused(true);
		pausedRef.current = true;
		clearPlaybackTimeout();
	}, [clearPlaybackTimeout]);

	const handlePlay = useCallback(() => {
		setPaused(false);

		// Only restart playback if it was actually paused, otherwise there would be two timers running
		if (pausedRef.current) {
			pausedRef.current = false;
			processToNextPause();
		}

		setPlayIndex((prev) => prev + 1);
	}, [processToNextPause]);

	const handleNextPlay = useCallback(() => {
		processToNextPause(true);
		setPlayIndex((prev) => prev + 1);
	}, [processToNextPause]);

	const handleCall = (call: SheetCall) =>
		feed.call(call, (open) => {
			playback.current!.open = open;
			processToNextPause(pausedRef.current);
			setPlayIndex((prev) => prev + 1);
		});

	// The fast forward menu changes when a new period starts
	const { teams } = boxScore.current;
	const numPeriodStarts = teams
		? teams[0].ptsQtrs.length + teams[1].ptsQtrs.length
		: 0;

	const fastForwardMenuItems = useMemo(() => {
		// boxScore is still empty before the game loads, and these all assume it has teams
		if (!started) {
			return [];
		}

		// Plays up to `cutoffs` seconds, or until end of quarter
		const playSeconds = (cutoff: number) => {
			let seconds = 0;
			let numPlays = 0;

			while (seconds < cutoff && !boxScore.current.gameOver) {
				const elapsedSeconds = processToNextPause(true);
				numPlays += 1;
				if (elapsedSeconds > 0) {
					seconds += elapsedSeconds;
				} else if (elapsedSeconds < 0) {
					// End of quarter, always stop
					break;
				}
			}
			setPlayIndex((prev) => prev + numPlays);
		};

		const playUntilLastTwoMinutes = () => {
			// No period has started yet early in the game
			const initialQuarter = Math.max(
				1,
				boxScore.current.teams[0].ptsQtrs.length,
			);

			const quartersToPlay =
				initialQuarter >= boxScore.current.numPeriods
					? 0
					: boxScore.current.numPeriods - initialQuarter;
			for (let i = 0; i < quartersToPlay; i++) {
				playSeconds(Infinity);
			}

			const currentSeconds = getSeconds(boxScore.current.time);
			const targetSeconds = 125; // 2 minutes plus 5 seconds, cause can't always be exact
			const secondsToPlay = currentSeconds - targetSeconds;
			if (secondsToPlay > 0) {
				playSeconds(secondsToPlay);
			}
		};

		const playUntilNextScore = () => {
			const initialPts =
				boxScore.current.teams[0].pts + boxScore.current.teams[1].pts;
			let currentPts = initialPts;
			let numPlays = 0;
			while (initialPts === currentPts && !boxScore.current.gameOver) {
				processToNextPause(true);
				currentPts =
					boxScore.current.teams[0].pts + boxScore.current.teams[1].pts;
				numPlays += 1;
			}
			setPlayIndex((prev) => prev + numPlays);
		};

		const playUntil = (shouldStop: () => boolean) => {
			let numPlays = 0;
			while (!boxScore.current.gameOver) {
				processToNextPause(true);
				numPlays += 1;

				if (shouldStop()) {
					break;
				}
			}
			setPlayIndex((prev) => prev + numPlays);
		};
		const sportFastForwards: FastForward[] = (
			playback.current?.getFastForwards() ?? []
		).map(({ label, keyboardShortcut, start }) => ({
			label,
			keyboardShortcut,
			onClick: () => {
				playUntil(start());
			},
		}));

		let skipMinutes = [
			{
				minutes: 1,
				keyboardShortcut: "o",
			},
			{
				minutes: clamp(Math.round(props.quarterLength / 4), 1, Infinity),
				keyboardShortcut: "t",
			},
			{
				minutes: clamp(Math.round(props.quarterLength / 2), 1, Infinity),
				keyboardShortcut: "s",
			},
		];

		// Dedupe
		const skipMinutesValues = new Set();
		skipMinutes = skipMinutes.filter(({ minutes }) => {
			if (skipMinutesValues.has(minutes)) {
				return false;
			}

			skipMinutesValues.add(minutes);
			return true;
		});

		const menuItems: FastForward[] = skipMinutes.map(
			({ minutes, keyboardShortcut }) =>
				({
					label: `${minutes} ${helpers.plural(copy.liveGame.fastForward.minute, minutes)}`,
					keyboardShortcut,
					onClick: () => {
						playSeconds(60 * minutes);
					},
				}) as FastForward,
		);

		menuItems.push(
			{
				label: fill(copy.liveGame.fastForward.endOf, {
					period: boxScore.current.overtime
						? copy.liveGame.fastForward.endOfPeriod
						: getPeriodName(boxScore.current.numPeriods),
				}),
				keyboardShortcut: "q",
				onClick: () => {
					playSeconds(Infinity);
				},
			},
			{
				label: copy.liveGame.fastForward.lastTwoMinutes,
				keyboardShortcut: "u",
				onClick: () => {
					playUntilLastTwoMinutes();
				},
			},
			...sportFastForwards,
			{
				label: copy.liveGame.fastForward.nextScore,
				keyboardShortcut: "g",
				onClick: () => {
					playUntilNextScore();
				},
			},
		);

		return menuItems;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		boxScore.current.overtime,
		numPeriodStarts,
		processToNextPause,
		props.quarterLength,
		started,
	]);

	const [showWarning, setShowWarning] = useLocalStorageState(
		"showLiveSimWarning",
		{
			defaultValue: true,
		},
	);

	if (boxScore.current.gid >= 0 && playback.current && props.events) {
		return (
			<MatchPage
				overlay={
					confetti.display ? <Confetti colors={confetti.colors} /> : null
				}
				notice={
					showWarning ? (
						<MatchNotice
							dismiss={copy.liveGame.notice.dismiss}
							onDismiss={() => setShowWarning(false)}
						>
							{boxScore.current.exhibition
								? copy.liveGame.notice.exhibition
								: copy.liveGame.notice.saved}
						</MatchNotice>
					) : null
				}
				boxScore={boxScore.current}
				events={feed.events as MatchEvent[]}
				processed={playback.current.eventsPlayed}
				quarterLength={props.quarterLength}
				feed={playByPlayEntries.current}
				feedRef={playByPlayDiv}
				next={playback.current.done ? feed.point : undefined}
				sheet={
					feed.point && playback.current.done ? (
						<PlaySheet
							// A new moment gets a new sheet, which starts its play clock again
							key={playback.current.eventsPlayed}
							point={feed.point}
							teams={boxScore.current.teams}
							busy={feed.busy}
							paused={paused}
							onCall={handleCall}
						/>
					) : undefined
				}
				controls={
					<>
						<PlayPauseNext
							disabled={boxScore.current.gameOver}
							// Skipping ahead would run past the calls the coach is there to make
							fastForwards={feed.coached ? undefined : fastForwardMenuItems}
							onPlay={handlePlay}
							onPause={handlePause}
							onNext={handleNextPlay}
							paused={paused}
							titlePlay={copy.liveGame.playback.resume}
							titlePause={copy.liveGame.playback.pause}
							titleNext={copy.liveGame.playback.next}
						/>
						<SpeedPresets
							speed={Number.parseInt(speed)}
							onChange={setSpeedValue}
						/>
					</>
				}
				pictures={props.pictures}
				field={
					feed.tracks && {
						tracks: feed.tracks,
						paused,
						pace: speedToMs(Number.parseInt(speed)) / speedToMs(DEFAULT_SPEED),
					}
				}
			/>
		);
	}

	return <PageLoading />;
};

const LiveGameWrapper = (props: View<"liveGame">) => {
	usePageTitle(copy.liveGame.title);

	return <LiveGame {...props} />;
};

export default LiveGameWrapper;
