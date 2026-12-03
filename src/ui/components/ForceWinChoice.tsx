import { useState } from "react";
import { isTradeDeadline } from "@fne/football";
import { toWorker } from "../util/toWorker.ts";
import { useLocal } from "../util/local.ts";
import type { TeamInfo } from "../util/teamMark.ts";
import { Segmented } from "@fne/ui";
import { copy, fill } from "../copy.ts";

type Game = {
	forceWin?: number | "tie";
	gid: number;
	teams: [{ tid: number }, { tid: number }];
};

const NONE = "sim";
const TIE = "tie";

const choiceOf = (forceWin: Game["forceWin"]) =>
	forceWin === undefined ? NONE : String(forceWin);

const forceWinOf = (choice: string) =>
	choice === NONE ? undefined : choice === TIE ? TIE : Number(choice);

const choicesFor = (
	tids: readonly number[],
	teams: readonly TeamInfo[],
	allowTie: boolean,
) => [
	{ id: NONE, label: copy.forceWinChoice.simulate },
	...tids.map((tid) => ({
		id: String(tid),
		label: fill(copy.forceWinChoice.wins, { team: teams[tid]?.abbrev ?? tid }),
	})),
	...(allowTie ? [{ id: TIE, label: copy.forceWinChoice.tie }] : []),
];

// God mode decides a game before it is played. Simulate leaves the result to the game engine
export const ForceWinChoice = ({
	game,
	allowTie,
}: {
	game: Game;
	allowTie: boolean;
}) => {
	const { godMode, teamInfoCache } = useLocal(["godMode", "teamInfoCache"]);
	const [choice, setChoice] = useState(choiceOf(game.forceWin));
	const [away, home] = [game.teams[1].tid, game.teams[0].tid];
	if (!godMode || isTradeDeadline(home, away)) {
		return null;
	}
	const pick = async (next: string) => {
		setChoice(next);
		await toWorker("main", "setForceWin", {
			gid: game.gid,
			tidOrTie: forceWinOf(next),
		});
	};
	return (
		<Segmented
			label={copy.forceWinChoice.label}
			items={choicesFor([away, home], teamInfoCache, allowTie)}
			value={choice}
			onChange={(next) => void pick(next)}
		/>
	);
};
