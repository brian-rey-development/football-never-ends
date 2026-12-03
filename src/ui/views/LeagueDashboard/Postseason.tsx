import type {
	PostseasonPath,
	RoundState,
} from "../../../common/postseasonPath.ts";
import {
	Lead,
	Panel,
	Progression,
	TextLink,
	type Step,
	type StepState,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";

const P = copy.leagueDashboard.postseason;

type Round = PostseasonPath["rounds"][number];

const STEP_STATE: Record<RoundState, StepState> = {
	won: "done",
	bye: "skipped",
	playing: "current",
	lost: "failed",
	ahead: "ahead",
};

const NOTE: Partial<Record<RoundState, string>> = P.states;

const inSentence = (name: string) =>
	name.charAt(0).toLowerCase() + name.slice(1);

const stateIs = (state: RoundState) => (round: Round) => round.state === state;

const advanced = (round: Round) =>
	round.state === "won" || round.state === "bye";

// The round the team is in or went out in, else the last one it got through
const titleOf = (rounds: readonly Round[]) => {
	if (rounds.every(advanced)) {
		return P.champions;
	}
	const lost = rounds.find(stateIs("lost"));
	if (lost) {
		return fill(P.outIn, { round: inSentence(lost.name) });
	}
	const playing = rounds.find(stateIs("playing"));
	if (playing) {
		return playing.name;
	}
	const through = rounds.findLast(advanced);
	return through?.state === "bye" || !through
		? P.bye
		: fill(P.wonRound, { round: inSentence(through.name) });
};

const useNote = (path: PostseasonPath) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const { seed, opponent, rounds } = path;
	if (opponent) {
		const team = teamInfoCache[opponent.tid];
		return fill(P.playing, {
			seed,
			oppSeed: opponent.seed,
			team: team ? `${team.region} ${team.name}` : "",
		});
	}
	const next = rounds.find(stateIs("ahead"));
	const out = rounds.some(stateIs("lost"));
	return next && !out
		? fill(P.waiting, { seed, round: inSentence(next.name) })
		: fill(P.seed, { seed });
};

const stepsOf = (rounds: readonly Round[]): Step[] =>
	rounds.map((round) => ({
		key: round.name,
		label: round.name,
		state: STEP_STATE[round.state],
		note: NOTE[round.state],
	}));

// The team's run through the bracket: where it stands now in words, beside every round from the first to the final
export const PostseasonPanel = ({ path }: { path: PostseasonPath }) => {
	const note = useNote(path);
	return (
		<Panel
			title={P.title}
			actions={
				<TextLink href={helpers.leagueUrl(["playoffs"])}>{P.link}</TextLink>
			}
		>
			<Lead title={titleOf(path.rounds)} note={note}>
				<Progression steps={stepsOf(path.rounds)} label={P.label} />
			</Lead>
		</Panel>
	);
};
