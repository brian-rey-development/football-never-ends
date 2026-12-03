import { defineView, viewContext } from "../util/defineView.ts";
import type { RouteParams } from "@fne/contract";
import type { boxScoreToLiveSim } from "./liveGame.ts";

const processInputs = (
	params: RouteParams<"exhibitionGame">,
	ctxBBGM: unknown,
) => {
	const { liveSim } = viewContext<{
		liveSim?: Awaited<ReturnType<typeof boxScoreToLiveSim>>;
	}>(ctxBBGM);
	return { liveSim };
};

export default defineView({
	id: "exhibitionGame",
	processInputs,
	load: ({ inputs: { liveSim } }) => {
		const redirect = {
			redirectUrl: "/exhibition",
		};

		if (!liveSim) {
			return redirect;
		}

		return {
			liveSim,
		};
	},
});
