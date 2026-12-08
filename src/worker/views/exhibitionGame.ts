import { defineView, viewContext } from "../util/defineView.ts";
import type { RouteParams } from "@fne/contract";
import type { boxScoreToLiveSim } from "./liveGame.ts";
import type { FieldTrack } from "../../common/fieldTrack.ts";

const processInputs = (
	params: RouteParams<"exhibitionGame">,
	ctxBBGM: unknown,
) => {
	const { liveSim, fieldTracks } = viewContext<{
		liveSim?: Awaited<ReturnType<typeof boxScoreToLiveSim>>;
		fieldTracks?: FieldTrack[];
	}>(ctxBBGM);
	return { liveSim, fieldTracks };
};

export default defineView({
	id: "exhibitionGame",
	processInputs,
	load: ({ inputs: { liveSim, fieldTracks } }) => {
		const redirect = {
			redirectUrl: "/exhibition",
		};

		if (!liveSim) {
			return redirect;
		}

		return {
			liveSim,
			fieldTracks,
		};
	},
});
