import { useLayoutEffect, useState } from "react";
import { toWorker } from "../../util/toWorker.ts";
import type { ExhibitionLeague } from "./types.ts";

export const useLeagues = () => {
	const [leagues, setLeagues] = useState<ExhibitionLeague[] | undefined>();

	useLayoutEffect(() => {
		const run = async () => {
			const newLeagues = await toWorker(
				"exhibitionGame",
				"getLeagues",
				undefined,
			);
			setLeagues(newLeagues);
		};

		run();
	}, []);

	return leagues;
};
