import { useEffect, useRef, useState } from "react";
import type { TeamNum } from "@fne/football";
import { FieldBall, FieldMark } from "@fne/ui";
import {
	frameAtMs,
	trackFrame,
	trackLength,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";

const PLAYERS_PER_SIDE = 11;

export type LiveSnap = {
	index: number;
	track: FieldTrack;
	paused: boolean;
	// Above one the snap runs slower than it did, below one faster
	pace: number;
	jerseys: ReadonlyMap<number, string>;
};

const useTrackClock = ({ track, paused, pace }: LiveSnap) => {
	const [frame, setFrame] = useState(0);
	const elapsed = useRef(0);
	// A snap reached with the playback already paused, by stepping, still runs
	const [steppedInto] = useState(paused);
	const running = !paused || steppedInto;
	const length = trackLength(track);
	useEffect(() => {
		if (!running) {
			return undefined;
		}
		let previous = performance.now();
		const tick = (now: number) => {
			elapsed.current += (now - previous) / pace;
			previous = now;
			const next = frameAtMs(elapsed.current, length);
			setFrame(next);
			if (next < length - 1) {
				request = requestAnimationFrame(tick);
			}
		};
		let request = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(request);
	}, [running, pace, length]);
	return frame;
};

type Project = (x: number, z: number) => [number, number];

export const TrackLayer = ({
	live,
	offense,
	project,
}: {
	live: LiveSnap;
	offense: TeamNum;
	project: Project;
}) => {
	const { track, jerseys } = live;
	const { players, ball } = trackFrame(track, useTrackClock(live));
	const ids = [...track.offense, ...track.defense];
	const defense = offense === 0 ? 1 : 0;
	const [bx, by] = project(ball[0]!, ball[2]!);
	return (
		<g>
			{players.map(([x, z], i) => {
				const [px, py] = project(x, z);
				const defending = i >= PLAYERS_PER_SIDE;
				return (
					<FieldMark
						key={ids[i]}
						x={px}
						y={py}
						team={defending ? defense : offense}
						defense={defending}
						number={jerseys.get(ids[i]!) ?? ""}
					/>
				);
			})}
			<FieldBall x={bx} y={by} />
		</g>
	);
};
