import { hashString31 } from "@fne/kernel";
import type {
	CollegeStory,
	WireGame,
} from "../../../common/collegeWireTypes.ts";
import { plainOf } from "../../components/Rich.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { countWord } from "./coverage.ts";

const W = copy.news.wire;
const C = W.college;
const H = C.headlines;

type Of<Kind extends CollegeStory["kind"]> = Extract<
	CollegeStory,
	{ kind: Kind }
>;

const NAMES_SHOWN = 4;

// The same story always gets the same wording, and different stories spread across the phrasings
const choose = (options: readonly string[], key: string) =>
	options[hashString31(key) % options.length]!;

export const ranked = ({ name, rank }: { name: string; rank?: number }) =>
	rank === undefined ? name : fill(C.ranked, { rank, name });

const capitalize = (text: string) =>
	text.charAt(0).toUpperCase() + text.slice(1);

// "Playoff quarterfinal" reads "playoff quarterfinal" mid-sentence, while a conference keeps its proper name
const midSentence = (label: string) =>
	label.charAt(0).toLowerCase() + label.slice(1);

const sides = (game: WireGame) => ({
	winner: ranked(game.winner),
	loser: ranked(game.loser),
});

const postHeadline = (story: Of<"postseason">) =>
	fill(choose(H[story.stage], story.key), {
		...sides(story),
		label: story.stage === "playoff" ? midSentence(story.label) : story.label,
	});

const enteredHeadline = ({ programs }: Of<"entered">) =>
	programs.length === 1
		? fill(H.enteredOne, {
				program: programs[0]!.name,
				rank: programs[0]!.rank ?? "",
			})
		: fill(H.enteredMany, { count: capitalize(countWord(programs.length)) });

const awardHeadline = ({ winner }: Of<"playerOfTheYear">) =>
	fill(H.playerOfTheYear, {
		player: winner.name,
		program: winner.program.name,
		award: winner.award,
	});

const coachValues = (story: Of<"coach">) => ({
	program: story.program.name,
	coach: story.coach,
	previous: story.previous,
});

const BOWL_NAMES = 2;

const bowlsHeadline = ({ games }: Of<"bowls">) => {
	const names = games
		.slice(0, BOWL_NAMES)
		.map((game) => game.winner.name)
		.join(", ");
	const count = games.length - BOWL_NAMES;
	return count > 0
		? fill(H.bowls, { names, count: countWord(count) })
		: fill(H.bowlsFew, { names });
};

const numberOneHeadline = (story: Of<"numberOne">) =>
	fill(choose(H.numberOne, story.key), {
		program: story.program.name,
		previous: story.previous.name,
	});

const awardsHeadline = ({ winners }: Of<"awards">) =>
	fill(H.awards, { count: capitalize(countWord(winners.length)) });

export const collegeHeadline = (story: CollegeStory): string => {
	switch (story.kind) {
		case "postseason":
			return postHeadline(story);
		case "bowls":
			return bowlsHeadline(story);
		case "numberOne":
			return numberOneHeadline(story);
		case "entered":
			return enteredHeadline(story);
		case "playerOfTheYear":
			return awardHeadline(story);
		case "awards":
			return awardsHeadline(story);
		case "coach":
			return fill(choose(H.coach, story.key), coachValues(story));
		default:
			return fill(choose(H[story.kind], story.key), sides(story));
	}
};

const D = C.deks;

const gameValues = ({ winner, loser }: WireGame) => ({
	winner: ranked(winner),
	loser: ranked(loser),
	winnerName: winner.name,
	loserName: loser.name,
	winnerPts: winner.pts,
	loserPts: loser.pts,
	winnerRecord: winner.record ?? "",
	loserRecord: loser.record ?? "",
});

const U = D.unknownRecord;

const known = (game: WireGame) =>
	game.winner.record !== undefined && game.loser.record !== undefined;

const gameDek = (story: Of<"upset" | "showdown">) =>
	fill(
		known(story) ? choose(D[story.kind], story.key) : U[story.kind],
		gameValues(story),
	);

const postDek = (story: Of<"postseason">) =>
	fill(known(story) ? choose(D[story.stage], story.key) : U[story.stage], {
		...gameValues(story),
		label: story.stage === "playoff" ? midSentence(story.label) : story.label,
	});

// A long list names its first few and counts the rest
const listed = (names: string[]) => {
	const shown = names.slice(0, NAMES_SHOWN).join(", ");
	const others = names.length - NAMES_SHOWN;
	return others > 0 ? fill(W.andMore, { names: shown, count: others }) : shown;
};

const awardsDek = ({ winners }: Of<"awards">) =>
	listed(winners.map((w) => fill(D.award, { award: w.award, name: w.name })));

const bowlsDek = ({ games }: Of<"bowls">) =>
	listed(
		games.map((game) =>
			fill(D.bowlGame, { winner: game.winner.name, loser: game.loser.name }),
		),
	);

const numberOneDek = ({ program, previous, record }: Of<"numberOne">) =>
	fill(record === undefined ? U.numberOne : D.numberOne, {
		program: program.name,
		previous: previous.name,
		record: record ?? "",
	});

// A single program entering is the headline itself
const enteredDek = ({ programs }: Of<"entered">) =>
	programs.length > 1 ? listed(programs.map(ranked)) : undefined;

const playerDek = ({ winner }: Of<"playerOfTheYear">) =>
	fill(D.player, { pos: winner.pos, program: winner.program.name });

const resultDek = (story: Of<"upset" | "showdown" | "postseason">) =>
	story.kind === "postseason" ? postDek(story) : gameDek(story);

// The line under a headline, with its facts marked **bold** for the wire to render
export const collegeDek = (story: CollegeStory): string | undefined => {
	switch (story.kind) {
		case "upset":
		case "showdown":
		case "postseason":
			return resultDek(story);
		case "bowls":
			return bowlsDek(story);
		case "numberOne":
			return numberOneDek(story);
		case "entered":
			return enteredDek(story);
		case "playerOfTheYear":
			return playerDek(story);
		case "awards":
			return awardsDek(story);
		default:
			return fill(D.coach, coachValues(story));
	}
};

// Postseason games, bowls and awards already say when they happened
const SELF_DATED: ReadonlySet<CollegeStory["kind"]> = new Set([
	"postseason",
	"bowls",
	"awards",
	"playerOfTheYear",
]);

const kindText = (story: CollegeStory) =>
	story.kind === "postseason" ? C.kinds[story.stage] : C.kinds[story.kind];

const whenText = (story: CollegeStory) =>
	story.phase === "season"
		? fill(C.week, { week: story.week })
		: C[story.phase];

export const collegeKicker = (story: CollegeStory) =>
	SELF_DATED.has(story.kind)
		? kindText(story)
		: `${kindText(story)} · ${whenText(story)}`;

const hubUrl = (story: CollegeStory, tab?: string) =>
	helpers.leagueUrl(["college", story.season, tab]);

export const collegeHref = (story: CollegeStory) => {
	switch (story.kind) {
		case "upset":
		case "showdown":
			return hubUrl(story, "scores");
		case "postseason":
		case "bowls":
			return hubUrl(story, "postseason");
		case "numberOne":
		case "entered":
			return hubUrl(story, "rankings");
		case "playerOfTheYear":
			return helpers.leagueUrl(["college_player", story.winner.pid]);
		case "awards":
			return hubUrl(story);
		case "coach":
			return helpers.leagueUrl(["college_program", story.program.abbrev]);
	}
};

// The program a story is about, whose logo leads its row
export const collegeProgram = (story: CollegeStory) => {
	switch (story.kind) {
		case "upset":
		case "showdown":
		case "postseason":
			return story.winner;
		case "numberOne":
		case "coach":
			return story.program;
		case "entered":
			return story.programs[0];
		case "playerOfTheYear":
			return story.winner.program;
		case "awards":
		case "bowls":
			return undefined;
	}
};

const FRONT_POOL = 16;
const HEADLINES = 5;

// The two biggest of the newest stories lead, the next newest run down the side
export const collegeFront = (stories: CollegeStory[]) => {
	const pool = stories.slice(0, FRONT_POOL);
	const [lead, second] = pool.toSorted((a, b) => b.weight - a.weight);
	const headlines = pool
		.filter((story) => story !== lead && story !== second)
		.slice(0, HEADLINES);
	const front = new Set([lead, second, ...headlines]);
	return {
		lead,
		second,
		headlines,
		rest: stories.filter((s) => !front.has(s)),
	};
};

export const matchesQuery = (story: CollegeStory, query: string) => {
	const text =
		`${collegeHeadline(story)} ${plainOf(collegeDek(story) ?? "")}`.toLowerCase();
	return query
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean)
		.every((term) => text.includes(term));
};
