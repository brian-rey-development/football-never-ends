import { useEffect, useState } from "react";
import { toWorker } from "../../util/toWorker.ts";
import type { FormPlayer } from "./types.ts";

export const useAutoPos = (
	initialAutoPos: string,
	lastRatings: FormPlayer["ratings"][number] | undefined,
) => {
	const [autoPos, setAutoPos] = useState(initialAutoPos);

	useEffect(() => {
		let mounted = true;
		(async () => {
			const pos = await toWorker("main", "getAutoPos", lastRatings);

			if (mounted) {
				setAutoPos(pos);
			}
		})();

		return () => {
			mounted = false;
		};
	}, [lastRatings]);

	return autoPos;
};
