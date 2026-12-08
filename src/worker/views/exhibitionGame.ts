import { defineView, viewContext } from "../util/defineView.ts";
import type { RouteParams } from "@fne/contract";
import type { boxScoreToLiveSim } from "./liveGame.ts";
import type { FieldTrack } from "../../common/fieldTrack.ts";
import type { SheetPoint } from "../../common/liveCall.ts";

const processInputs = (
	params: RouteParams<"exhibitionGame">,
	ctxBBGM: unknown,
) => {
	const { liveSim, fieldTracks, point } = viewContext<{
		liveSim?: Awaited<ReturnType<typeof boxScoreToLiveSim>>;
		fieldTracks?: FieldTrack[];
		point?: SheetPoint;
	}>(ctxBBGM);
	return { liveSim, fieldTracks, point };
};

export default defineView({
	id: "exhibitionGame",
	processInputs,
	load: ({ inputs: { liveSim, fieldTracks, point } }) => {
		const redirect = {
			redirectUrl: "/exhibition",
		};

		if (!liveSim) {
			return redirect;
		}

		return {
			liveSim,
			fieldTracks,
			point,
		};
	},
});
