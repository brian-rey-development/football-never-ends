import { useLayoutEffect, useState } from "react";
import { toWorker } from "../../util/toWorker.ts";

type ConflictInfo =
	| {
			type: "player";
			name: string;
			pid: number;
	  }
	| {
			type: "multiple";
	  }
	| {
			type: "retiredJerseyNumber";
	  }
	| undefined;

export const useJerseyNumberConflictInfo = (
	pid: number | undefined,
	tid: number,
	jerseyNumber: string,
) => {
	const [jerseyNumberConflictInfo, setJerseyNumberConflictInfo] =
		useState<ConflictInfo>();
	useLayoutEffect(() => {
		let mounted = true;

		(async () => {
			if (tid >= 0) {
				const conflictInfo = await toWorker("main", "getJerseyNumberConflict", {
					pid,
					tid,
					jerseyNumber,
				});

				if (!mounted) {
					return;
				}

				setJerseyNumberConflictInfo(conflictInfo);
			}
		})();

		return () => {
			mounted = false;
		};
	}, [jerseyNumber, pid, tid]);

	return jerseyNumberConflictInfo;
};
