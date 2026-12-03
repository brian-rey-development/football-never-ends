import type { CSSProperties, ReactNode } from "react";
import { BrandBadge } from "../../components/Brand.tsx";
import { TeamMark } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type {
	CollegeStory,
	WireSide,
} from "../../../common/collegeWireTypes.ts";
import { markOf } from "../CollegeProgram/parts.tsx";
import { collegeKicker, ranked } from "./college.ts";

const W = copy.news.wire;
const A = W.college.art;

const FALLBACK = "#1f2a44";

const styleOf = (abbrev: string) => {
	const color = markOf(abbrev).color ?? FALLBACK;
	return { "--news-art": color, "--news-art-band": color } as CSSProperties;
};

const Board = ({ side, won }: { side: WireSide; won: boolean }) => (
	<p className="news-art-board-row" data-won={won}>
		<span className="news-art-board-mark">
			<TeamMark team={markOf(side.abbrev)} size="lg" />
		</span>
		<span className="news-art-board-name">
			{ranked(side)}
			{side.record ? <small>{side.record}</small> : null}
		</span>
		<span className="news-art-board-pts">{side.pts}</span>
	</p>
);

type Of<Kind extends CollegeStory["kind"]> = Extract<
	CollegeStory,
	{ kind: Kind }
>;

type Game = Extract<
	CollegeStory,
	{ kind: "upset" | "showdown" | "postseason" }
>;

const isGame = (story: CollegeStory): story is Game =>
	story.kind === "upset" ||
	story.kind === "showdown" ||
	story.kind === "postseason";

const Brand = () => (
	<p className="news-art-brand">
		<BrandBadge />
		<span>{W.logoWord}</span>
	</p>
);

type FrameProps = { abbrev: string; kicker: string; children: ReactNode };

const Frame = ({ abbrev, kicker, children }: FrameProps) => (
	<div
		className="news-art news-art-college"
		style={styleOf(abbrev)}
		aria-hidden="true"
	>
		<div className="news-art-watermark">
			<TeamMark team={markOf(abbrev)} size="xl" />
		</div>
		<div className="news-art-copy">
			<Brand />
			<p className="news-art-kicker">{kicker}</p>
			{children}
		</div>
	</div>
);

const GameArt = ({ story }: { story: Game }) => (
	<Frame
		abbrev={story.winner.abbrev}
		kicker={`${A.final} · ${collegeKicker(story)}`}
	>
		<div className="news-art-board">
			<Board side={story.winner} won />
			<Board side={story.loser} won={false} />
		</div>
	</Frame>
);

type ProgramArtProps = {
	abbrev: string;
	title: string;
	name: string;
	sub?: string;
};

const ProgramArt = ({ abbrev, title, name, sub }: ProgramArtProps) => (
	<Frame abbrev={abbrev} kicker={title}>
		<span className="news-art-rule" />
		<p className="news-art-name">{name}</p>
		{sub ? <p className="news-art-sub">{sub}</p> : null}
		<div className="news-art-logo">
			<TeamMark team={markOf(abbrev)} size="xl" />
		</div>
	</Frame>
);

const numberOneArt = (story: Of<"numberOne">): ProgramArtProps => ({
	abbrev: story.program.abbrev,
	title: A.numberOne,
	name: story.program.name,
	sub: story.record && fill(A.record, { record: story.record }),
});

const coachArt = (story: Of<"coach">): ProgramArtProps => ({
	abbrev: story.program.abbrev,
	title: A.coach,
	name: story.coach,
	sub: story.program.name,
});

const bestArt = ({ winner }: Of<"playerOfTheYear">): ProgramArtProps => ({
	abbrev: winner.program.abbrev,
	title: winner.award,
	name: winner.name,
	sub: winner.program.name,
});

const programArtOf = (story: CollegeStory) => {
	switch (story.kind) {
		case "numberOne":
			return numberOneArt(story);
		case "coach":
			return coachArt(story);
		case "playerOfTheYear":
			return bestArt(story);
		default:
			return undefined;
	}
};

// The lead's picture, like the pro wire's: a final as a broadcast scoreboard, a new number one or head coach over the school's colors
export const CollegeArt = ({ story }: { story: CollegeStory }) => {
	if (isGame(story)) {
		return <GameArt story={story} />;
	}
	const props = programArtOf(story);
	return props ? <ProgramArt {...props} /> : null;
};
