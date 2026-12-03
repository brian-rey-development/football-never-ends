import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { CSSProperties, ReactNode } from "react";
import { BrandBadge } from "../../components/Brand.tsx";
import { Icon, TeamMark } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { gameOf, injuryOf, subjectTid } from "./coverage.ts";
import { teamsIn, type Item, type Story, type WireTeam } from "./model.ts";

const W = copy.news.wire;
const A = W.art;

type Ctx = { teams: WireTeam[] };

type Figure = "face" | "logo" | "none";

type Hero = { value: string; label: string; note?: string };

// One composition, filled from the story: the same grid, type and brand for every kind, only the words, the figure and the band change
type Composition = {
	kind: string;
	team: WireTeam;
	kicker: string;
	title?: ReactNode;
	hero?: Hero;
	name?: string;
	sub?: string;
	figure: Figure;
	breaking?: boolean;
};

const fullName = (t: WireTeam) => `${t.region} ${t.name}`;

const YEAR_WEEKS = 40;

const outText = (story: Story) => {
	const injury = injuryOf(story);
	if (!injury) {
		return undefined;
	}
	if (injury.count === 0) {
		return A.dayToDay;
	}
	return injury.count >= YEAR_WEEKS
		? A.outYear
		: fill(A.out, { absence: injury.absence });
};

const injuryArt = (story: Story, team: WireTeam): Composition => ({
	kind: "injury",
	team,
	kicker: fullName(team),
	title: A.injury,
	name: story.p?.name,
	sub: [story.p?.pos, outText(story)].filter(Boolean).join(" · "),
	figure: "face",
	breaking: true,
});

// "210 receiving yards, 3 receiving TDs" leads with its first figure and carries the rest as a note
const LEAD_STAT = /^(\d+) ([^,]+?)(?:(?:,| and) (.+))?$/;

const spotlightArt = (story: Story, team: WireTeam): Composition => {
	const game = gameOf(story)!;
	const [, value, label, note] = LEAD_STAT.exec(game.stat) ?? [];
	return {
		kind: "spotlight",
		team,
		kicker: A.spotlight,
		hero: value ? { value, label: label!, note: note ?? undefined } : undefined,
		title: value ? undefined : game.stat,
		name: story.p?.name,
		sub: fill(A.inGame, {
			score: `${game.teamPts}-${game.opponentPts}`,
			outcome: A.outcomes[game.outcome],
		}),
		figure: "face",
	};
};

const TradeTitle = ({ from, to }: { from?: WireTeam; to: WireTeam }) => (
	<span className="news-art-move">
		{from ? (
			<TeamMark team={{ ...from, color: from.colors[0] }} size="xl" />
		) : null}
		<Icon name="arrowRight" />
		<TeamMark team={{ ...to, color: to.colors[0] }} size="xl" />
	</span>
);

const tradeArt = (story: Story, team: WireTeam, ctx: Ctx): Composition => {
	const other = story.tids?.find((tid) => ctx.teams[tid] !== team);
	return {
		kind: "trade",
		team,
		kicker: A.movement,
		title: (
			<TradeTitle
				from={other === undefined ? undefined : ctx.teams[other]}
				to={team}
			/>
		),
		name: story.p?.name,
		sub: fill(A.season, { season: story.season }),
		figure: "none",
	};
};

const signingArt = (story: Story, team: WireTeam): Composition => {
	const c = story.wire?.contract;
	return {
		kind: "signing",
		team,
		kicker: story.type === "reSigned" ? A.reSigned : A.freeAgent,
		hero: c
			? {
					value: helpers.formatCurrency(c.amount / 1000, "M"),
					label: A.perYear,
					note: fill(A.through, { exp: c.exp }),
				}
			: undefined,
		name: story.p?.name,
		sub: fullName(team),
		figure: "face",
	};
};

const personArt = (
	story: Story,
	team: WireTeam,
	kicker: string,
): Composition => ({
	kind: "person",
	team,
	kicker,
	title: story.p?.name,
	sub: [story.p?.pos, fullName(team)].filter(Boolean).join(" · "),
	figure: "face",
});

const teamArt = (
	item: Item,
	team: WireTeam,
	kicker: string,
	title: string,
) => ({
	kind: "team",
	team,
	kicker,
	title,
	sub:
		item.stories.length > 1
			? fill(A.players, { count: item.stories.length })
			: undefined,
	figure: "logo" as const,
	breaking: item.stories[0]!.type === "injured",
});

const singleArt = (story: Story, team: WireTeam, ctx: Ctx) => {
	switch (story.type) {
		case "injured":
			return injuryOf(story) ? injuryArt(story, team) : undefined;
		case "playerFeat":
			return gameOf(story) ? spotlightArt(story, team) : undefined;
		case "trade":
			return story.p?.name ? tradeArt(story, team, ctx) : undefined;
		case "freeAgent":
		case "reSigned":
			return signingArt(story, team);
		case "retired":
			return personArt(story, team, A.retired);
		case "draft":
			return personArt(story, team, A.draft);
		default:
			return undefined;
	}
};

export const compositionOf = (
	item: Item,
	ctx: Ctx,
	kindLabel: string,
): Composition | undefined => {
	const story = item.stories[0]!;
	const tid = teamsIn(item).size > 1 ? undefined : subjectTid(story);
	const team = tid === undefined ? undefined : ctx.teams[tid];
	if (!team) {
		return undefined;
	}
	if (story.type === "madePlayoffs") {
		return teamArt(item, team, A.playoffs, A.clinched);
	}
	const single =
		item.stories.length === 1 ? singleArt(story, team, ctx) : undefined;
	return single ?? teamArt(item, team, fullName(team), kindLabel);
};

const styleOf = (team: WireTeam) =>
	({
		"--news-art": team.colors[0],
		"--news-art-band": team.colors[1],
	}) as CSSProperties;

const Figure = ({ c, story }: { c: Composition; story: Story }) => {
	if (c.figure === "logo") {
		return (
			<div className="news-art-logo">
				<TeamMark team={{ ...c.team, color: c.team.colors[0] }} size="xl" />
			</div>
		);
	}
	if (c.figure === "face" && (story.p?.imgURL || story.p?.face)) {
		return (
			<div className="news-art-figure">
				<Avatar
					kind="player"
					imgURL={story.p.imgURL}
					face={story.p.face}
					colors={c.team.colors}
					number={story.p.jerseyNumber}
				/>
			</div>
		);
	}
	return null;
};

const HeroLine = ({ hero }: { hero: Hero }) => (
	<p className="news-art-hero">
		<span className="news-art-value">{hero.value}</span>
		<span className="news-art-label">
			{hero.label}
			{hero.note ? <small>{hero.note}</small> : null}
		</span>
	</p>
);

// The lead's picture, composed like a broadcast graphic from the story's own facts: the brand, a kicker, a title or a figure as the hero, the player and the team's colors
export const WireArt = ({ c, story }: { c: Composition; story: Story }) => (
	<div
		className={`news-art news-art-${c.kind}`}
		data-breaking={c.breaking === true}
		style={styleOf(c.team)}
		aria-hidden="true"
	>
		<div className="news-art-watermark">
			<TeamMark team={{ ...c.team, color: c.team.colors[0] }} size="xl" />
		</div>
		<Figure c={c} story={story} />
		<div className="news-art-copy">
			<p className="news-art-brand">
				<BrandBadge />
				<span>{W.logoWord}</span>
			</p>
			<p className="news-art-kicker">
				{c.figure === "face" ? (
					<span className="news-art-chip">
						<TeamMark team={{ ...c.team, color: c.team.colors[0] }} size="md" />
					</span>
				) : null}
				{c.kicker}
			</p>
			{c.hero ? <HeroLine hero={c.hero} /> : null}
			{c.title ? <p className="news-art-title">{c.title}</p> : null}
			<span className="news-art-rule" />
			{c.name ? <p className="news-art-name">{c.name}</p> : null}
			{c.sub ? <p className="news-art-sub">{c.sub}</p> : null}
		</div>
	</div>
);
