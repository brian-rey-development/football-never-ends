import { goldenHash } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { teamsIn, type Item, type Story, type WireTeam } from "./model.ts";

const W = copy.news.wire;
const H = W.headlines;

type Values = Record<string, string | number>;

// The same story always gets the same wording, and different stories spread across the phrasings
export const choose = (options: readonly string[], seed: number) =>
	options[seed % options.length]!;

export const seedOf = (story: Story) =>
	(goldenHash(story.eid) ^ Math.imul(story.pids?.[0] ?? 0, 40503)) >>> 0;

// Newsrooms spell out numbers under ten
export const countWord = (n: number) => W.numbers[n] ?? String(n);

const lastName = (name: string | undefined) => name?.split(" ").at(-1) ?? "";

// Our own injury events end with "(Torn ACL, out for 4 weeks)", which carries the injury and the absence
const INJURY = /\(([^(),]+), out for (\d+) (weeks?|games?)\)\s*$/;

// A layoff past this many weeks reads as an extended absence rather than a count
const LONG_LAYOFF = 8;
const YEAR_WEEKS = 40;

export const injuryOf = (story: Story) => {
	const match = story.type === "injured" ? INJURY.exec(story.text) : null;
	if (!match) {
		return undefined;
	}
	const count = Number(match[2]);
	const unit = match[3]!.startsWith("game") ? W.units.game : W.units.week;
	return {
		injury: match[1]!,
		count,
		absence: `${countWord(count)} ${unit[count === 1 ? 0 : 1]}`,
	};
};

// Player feats read "<a game_log>4 sacks</a> in a 24-17 win over the Colts." and link the stat line to the box score; older saves also link the score
const GAME_LINE =
	/href="([^"]*\/game_log\/[^"]*)">([^<]+)<\/a> in an? (?:<a[^>]*>)?(\d+)-(\d+)(?:<\/a>)? (win|loss|tie)(?: (?:over|to|with) the ([^.<]+))?/;

export const gameOf = (story: Story) => {
	const match = story.type === "playerFeat" ? GAME_LINE.exec(story.text) : null;
	if (!match) {
		return undefined;
	}
	const [, href, stat, teamPts, opponentPts, outcome, opponent] = match;
	return {
		href: href!,
		stat: stat!.replaceAll("yds", "yards"),
		teamPts: teamPts!,
		opponentPts: opponentPts!,
		outcome: outcome as "win" | "loss" | "tie",
		opponent: opponent ?? "",
	};
};

// "3 interceptions, 2 sacks" reads "three interceptions, two sacks"; yardage stays in figures
const spellCounts = (stat: string) =>
	stat.replaceAll(
		/(^|, | and )(\d)(?= (?!yards))/g,
		(_, lead: string, n: string) => `${lead}${countWord(Number(n))}`,
	);

const SINGLE_STAT = /^(\d+) (sacks?|receiving yards)$/;

const FEAT_OPTIONS = {
	win: H.featWin,
	loss: H.featLoss,
	tie: H.featTie,
};

const singleOptions = (kind: string, won: boolean) => {
	if (kind.startsWith("sack")) {
		return won ? H.sacksWin : H.sacks;
	}
	return won ? H.receivingWin : H.receiving;
};

// A lone sack or receiving total gets its own wording, any other line the general one
const featTemplates = (story: Story) => {
	const game = gameOf(story);
	if (!game) {
		return undefined;
	}
	const single = game.outcome === "tie" ? null : SINGLE_STAT.exec(game.stat);
	const n = single ? Number(single[1]) : 0;
	return {
		options: single
			? singleOptions(single[2]!, game.outcome === "win")
			: FEAT_OPTIONS[game.outcome],
		values: {
			...game,
			stat: single ? n : spellCounts(game.stat),
			count: countWord(n),
		},
	};
};

const firstRoundMoved = (story: Story) =>
	story.wire?.trade?.some(({ assets }) =>
		assets.some((asset) => "round" in asset && asset.round === 1),
	) ?? false;

const tradeTemplates = (story: Story) => {
	if (!story.p?.name) {
		return H.tradeNoPlayer;
	}
	return firstRoundMoved(story) ? H.tradeFirst : H.trade;
};

const injuryTemplates = (story: Story) => {
	const injury = injuryOf(story);
	if (!injury) {
		return { options: H.injuredUnknown };
	}
	if (injury.count === 0) {
		return { options: H.injuredDayToDay };
	}
	return {
		options: injury.count >= LONG_LAYOFF ? H.injuredLong : H.injured,
		values: { absence: injury.absence },
	};
};

const templatesOf = (
	story: Story,
	earlier: Story[],
): { options: readonly string[]; values?: Values } | undefined => {
	switch (story.type) {
		case "trade":
			return { options: tradeTemplates(story) };
		case "freeAgent":
		case "reSigned":
			return story.wire?.contract
				? { options: H[story.type], values: { exp: story.wire.contract.exp } }
				: undefined;
		case "injured":
			return injuryTemplates(story);
		case "healed":
			return {
				options: earlier.some((e) => e.type === "injured")
					? H.healedAfter
					: H.healed,
			};
		case "release":
		case "draft":
		case "madePlayoffs":
		case "retired":
			return { options: H[story.type] };
		case "playerFeat":
			return featTemplates(story);
		default:
			return undefined;
	}
};

// A traded player's new team is the side that received the player
export const subjectTid = (story: Story) => {
	const pid = story.pids?.[0];
	const side = story.wire?.trade?.find(({ assets }) =>
		assets.some((asset) => "pid" in asset && asset.pid === pid),
	);
	return side?.tid ?? story.tid ?? story.tids?.[0];
};

type Found = { options: readonly string[]; values?: Values };

const gmValues = (teams: WireTeam[], tid: number | undefined) => {
	const t = tid === undefined ? undefined : teams[tid];
	return t?.gm ? { gm: t.gm, gmRegion: t.region } : undefined;
};

const tradeGmTemplates = (story: Story, teams: WireTeam[]) => {
	const tid = subjectTid(story);
	const into = gmValues(teams, tid);
	if (into) {
		return { options: H.gm.tradeIn, values: into };
	}
	const from = gmValues(
		teams,
		story.tids?.find((t) => t !== tid),
	);
	return from && { options: H.gm.tradeOut, values: from };
};

const movedBy = (
	story: Story,
	teams: WireTeam[],
	options: readonly string[],
	values?: Values,
): Found | undefined => {
	const gm = gmValues(teams, story.tid);
	return gm && { options, values: { ...gm, ...values } };
};

const signedBy = (
	story: Story,
	teams: WireTeam[],
	options: readonly string[],
) => {
	const exp = story.wire?.contract?.exp;
	return exp === undefined
		? undefined
		: movedBy(story, teams, options, { exp });
};

// A move by a team whose GM the wire knows is credited to that GM by name
const gmTemplatesOf = (story: Story, teams: WireTeam[]): Found | undefined => {
	if (!story.p?.name) {
		return undefined;
	}
	switch (story.type) {
		case "trade":
			return tradeGmTemplates(story, teams);
		case "freeAgent":
		case "reSigned":
			return signedBy(story, teams, H.gm[story.type]);
		case "release":
		case "draft":
			return movedBy(story, teams, H.gm[story.type]);
		default:
			return undefined;
	}
};

const NO_PLAYER = new Set<readonly string[]>([H.tradeNoPlayer, H.madePlayoffs]);

const teamValues = (teams: WireTeam[], tid: number | undefined) => {
	const t = tid === undefined ? undefined : teams[tid];
	return { team: t?.name ?? "", region: t?.region ?? "" };
};

// A written headline over the event, so the wire reads like coverage; undefined keeps the event's own sentence
export const headlineOf = (
	story: Story,
	teams: WireTeam[],
	earlier: Story[],
): string | undefined => {
	const found = gmTemplatesOf(story, teams) ?? templatesOf(story, earlier);
	if (!found || (!story.p?.name && !NO_PLAYER.has(found.options))) {
		return undefined;
	}
	const tid = subjectTid(story);
	const other = story.tids?.find((t) => t !== tid);
	return fill(choose(found.options, seedOf(story)), {
		player: story.p?.name ?? "",
		last: lastName(story.p?.name),
		...teamValues(teams, tid),
		other: teamValues(teams, other).team,
		...found.values,
	});
};

const positionName = (pos: string | undefined) => {
	const positions: Record<string, { one: string } | undefined> =
		copy.players.shared.positions;
	return pos ? (positions[pos]?.one.toLowerCase() ?? pos) : "";
};

// "Torn ACL" reads "torn ACL" mid-sentence, so only words that are not acronyms drop their capital
const sentenceCase = (text: string) =>
	text
		.split(" ")
		.map((word) => (word === word.toUpperCase() ? word : word.toLowerCase()))
		.join(" ");

const injuryDek = (story: Story, teams: WireTeam[]) => {
	const injury = injuryOf(story);
	if (!injury) {
		return undefined;
	}
	if (injury.count === 0) {
		return fill(W.deks.dayToDay, {
			...teamValues(teams, story.tid),
			position: positionName(story.p?.pos),
			injury: sentenceCase(injury.injury),
		});
	}
	if (injury.count >= YEAR_WEEKS) {
		return fill(W.deks.injuredYear, { last: lastName(story.p?.name) });
	}
	return fill(W.deks.injured, {
		...teamValues(teams, story.tid),
		position: positionName(story.p?.pos),
		absence: injury.absence,
		injury: sentenceCase(injury.injury),
	});
};

// The final score of a player's game, with the opponent found by its nickname
const finalOf = (story: Story, teams: WireTeam[]) => {
	const game = gameOf(story);
	const own = story.tid === undefined ? undefined : teams[story.tid];
	if (!game || !own) {
		return undefined;
	}
	const opponent = teams.find((t) => t.name === game.opponent);
	return fill(W.deks.final, {
		team: own.abbrev,
		teamPts: game.teamPts,
		opponent: opponent?.abbrev ?? game.opponent,
		opponentPts: game.opponentPts,
	});
};

// One line under a headline with what the reader needs next: the injury and its length, the final score
export const dekOf = (story: Story, teams: WireTeam[]) =>
	story.type === "injured"
		? injuryDek(story, teams)
		: story.type === "playerFeat"
			? finalOf(story, teams)
			: undefined;

type GroupedType = keyof typeof W.groups;

const isGrouped = (type: Story["type"]): type is GroupedType =>
	type in W.groups;

export const groupHeadline = (item: Item, teams: WireTeam[]) => {
	const first = item.stories[0]!;
	if (teamsIn(item).size > 1) {
		const league =
			first.type === "healed" ? W.leagueGroups.healed : W.leagueGroups.injured;
		return fill(league, { count: countWord(item.stories.length) });
	}
	const team = first.tid === undefined ? undefined : teams[first.tid];
	return isGrouped(first.type) && team
		? fill(W.groups[first.type], {
				team: team.name,
				count: countWord(item.stories.length),
			})
		: undefined;
};

// A player's injury and recovery are one story told over weeks, so a recovery knows the injury came first
export const threadKey = (story: Story) => {
	const pid = story.pids?.[0];
	if (pid === undefined) {
		return `event:${story.eid}`;
	}
	switch (story.type) {
		case "injured":
		case "healed":
			return `health:${pid}`;
		case "trade":
		case "freeAgent":
		case "reSigned":
		case "release":
			return `roster:${pid}`;
		default:
			return `event:${story.eid}`;
	}
};
