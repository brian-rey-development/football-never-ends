import { useRef, useState } from "react";
import type { View } from "@fne/contract";
import type { FieldTrack } from "../../../common/fieldTrack.ts";
import type { SheetCall, SheetPoint } from "../../../common/liveCall.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";

type Source = {
	events?: View<"liveGame">["events"];
	fieldTracks?: FieldTrack[];
	point?: SheetPoint;
};

// The events and tracks of the game on screen, which grow with every call of a coached one
export const useLiveFeed = ({ events, fieldTracks, point: first }: Source) => {
	const [coached] = useState(first !== undefined);
	const feed = useRef(coached && events ? [...events] : events);
	const tracks = useRef(
		coached && fieldTracks ? [...fieldTracks] : fieldTracks,
	);
	const [point, setPoint] = useState(first);
	const { busy, run } = useAction();

	const call = (sheet: SheetCall, onPlayed: (open: boolean) => void) =>
		run(async () => {
			const played = await toWorker("exhibitionGame", "callExhibitionPlay", {
				call: sheet,
				session: point!.session,
			});
			feed.current!.push(...(played.events as NonNullable<Source["events"]>));
			tracks.current!.push(...played.tracks);
			setPoint(played.point);
			onPlayed(played.point !== undefined);
		});

	return {
		coached,
		events: feed.current ?? events,
		tracks: tracks.current,
		point,
		busy,
		call,
	};
};
