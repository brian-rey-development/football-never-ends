import { useEffect, useRef, useState } from "react";
import type { View } from "@fne/contract";
import { pruneEmptyWinners } from "../../../common/awards.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import {
	addWinner,
	setWinner,
	type AwardRef,
	type SetWinnerArgs,
} from "./model.ts";

type Props = Pick<View<"editAwardWinners">, "awards" | "season">;

// The awards being edited, which restart from the loaded ones whenever the season changes, and what saving them does
export const useAwardEdits = ({ awards, season }: Props) => {
	const { busy: saving, run } = useAction();
	const [edited, setEdited] = useState(awards);
	const { setDirty } = useBlocker();

	const firstRun = useRef(true);
	useEffect(() => {
		if (firstRun.current) {
			firstRun.current = false;
		} else {
			setEdited(awards);
			setDirty(false);
		}
	}, [awards, season, setDirty]);

	const add = (ref: AwardRef) => {
		setDirty(true);
		setEdited((old) => addWinner(old, ref));
	};

	const set = (args: SetWinnerArgs) => {
		setDirty(true);
		setEdited((old) => setWinner(old, args));
	};

	const save = () =>
		run(
			async () => {
				await toWorker("main", "updateAwards", {
					season,
					awards: pruneEmptyWinners(edited),
				});
				setDirty(false);
				realtimeUpdate([], helpers.leagueUrl(["history", season]));
			},
			{ keepProcessingOnSuccess: true },
		);

	return { edited, saving, add, set, save };
};
