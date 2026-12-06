import type { PlayerInjury } from "@fne/football";
import { Tag, Tip } from "@fne/ui";
import { timeBetweenGames } from "../../common/timeBetweenGames.ts";
import { copy, fill } from "../copy.ts";

type Injury = PlayerInjury & { playingThrough?: boolean };

const BOX_SCORE_GAMES = -1;

const infoOf = (injury: Injury) => {
	if (injury.gamesRemaining === BOX_SCORE_GAMES) {
		return { title: injury.type, text: "+" };
	}
	if (injury.gamesRemaining <= 0 && injury.type === "Healthy") {
		return undefined;
	}
	const out = fill(copy.injuryIcon.out, {
		type: injury.type,
		games: injury.gamesRemaining,
		unit: timeBetweenGames(injury.gamesRemaining),
	});
	return {
		title: injury.playingThrough ? out + copy.injuryIcon.playedThrough : out,
		text: injury.gamesRemaining,
	};
};

export const InjuryIcon = ({ injury }: { injury?: Injury }) => {
	const info = injury ? infoOf(injury) : undefined;
	return info ? (
		<Tip tip={info.title}>
			<Tag tone="alert">{info.text}</Tag>
		</Tip>
	) : null;
};
