import type { View } from "@fne/contract";
import { copy } from "../../copy.ts";

export type StandingsView = View<"standings">;
export type StandingsTeam =
	StandingsView["rankingGroups"]["league"][number][number];
export type StandingsType = StandingsView["type"];

type Clinch = NonNullable<StandingsTeam["seasonAttrs"]["clinchedPlayoffs"]>;

// Plain words for the clinch letters the engine stores
const CLINCH_TEXT: Record<Clinch, string> = {
	z: copy.standings.clinch.z,
	y: copy.standings.clinch.y,
	x: copy.standings.clinch.x,
	w: copy.standings.clinch.w,
	o: copy.standings.clinch.o,
};

export const clinchText = (t: StandingsTeam) => {
	const clinch = t.seasonAttrs.clinchedPlayoffs;
	return clinch ? CLINCH_TEXT[clinch] : undefined;
};

export type RaceGroup = "seeded" | "playIn" | "hunt";

export const RACE_LABEL: Record<RaceGroup, string> = {
	seeded: copy.standings.race.seeded,
	playIn: copy.standings.race.playIn,
	hunt: copy.standings.race.hunt,
};

// Seeds above the play-in line go straight in, the next ones play in, and everyone below chases them
const raceGroup = (
	rank: number,
	seeds: Pick<StandingsView, "maxPlayoffSeed" | "maxPlayoffSeedNoPlayIn">,
): RaceGroup => {
	if (rank <= seeds.maxPlayoffSeedNoPlayIn) {
		return "seeded";
	}
	return rank <= seeds.maxPlayoffSeed ? "playIn" : "hunt";
};

// The first teams out are the race the user follows, the rest of the league is in the tables below
const CHASERS = 3;

export type RaceRow = {
	team: StandingsTeam;
	seed: number;
	group: RaceGroup;
	back?: number;
};

const margin = (t: StandingsTeam) => t.seasonAttrs.won - t.seasonAttrs.lost;

// Games behind, the way standings count them: half a game per win or loss of difference
const gamesBehind = (ahead: StandingsTeam, t: StandingsTeam) =>
	(margin(ahead) - margin(t)) / 2;

export const playoffRace = (
	ranked: StandingsTeam[],
	seeds: Pick<StandingsView, "maxPlayoffSeed" | "maxPlayoffSeedNoPlayIn">,
): RaceRow[] => {
	const lastSeed = ranked[seeds.maxPlayoffSeed - 1];
	return ranked.slice(0, seeds.maxPlayoffSeed + CHASERS).map((team, i) => {
		const group = raceGroup(i + 1, seeds);
		return {
			team,
			seed: i + 1,
			group,
			back:
				group === "hunt" && lastSeed ? gamesBehind(lastSeed, team) : undefined,
		};
	});
};

export type Section = {
	key: string;
	title: string;
	teams: StandingsTeam[];
	groupOf?: (t: StandingsTeam) => { key: string; label: string };
};

const byDivision =
	(divs: StandingsView["divs"]) =>
	(t: StandingsTeam): { key: string; label: string } => {
		const div = divs.find((d) => d.did === t.seasonAttrs.did);
		return { key: String(t.seasonAttrs.did), label: div?.name ?? "" };
	};

const byRace =
	(view: StandingsView, rankOf: (t: StandingsTeam) => number) =>
	(t: StandingsTeam) => {
		const group = raceGroup(rankOf(t), view);
		return { key: group, label: RACE_LABEL[group] };
	};

// The playoff line only means something where the seeds are counted, so the race groups appear on that level alone
const confSections = (view: StandingsView): Section[] => {
	const seededHere = view.playoffsByConf !== false || view.confs.length === 1;
	return view.confs.map((conf, i) => ({
		key: `conf-${conf.cid}`,
		title: conf.name,
		teams: view.rankingGroups.conf[i] ?? [],
		groupOf: seededHere ? byRace(view, (t) => t.rank.conf) : undefined,
	}));
};

const divSections = (view: StandingsView): Section[] =>
	view.confs.map((conf) => ({
		key: `div-${conf.cid}`,
		title: conf.name,
		teams: view.divs.flatMap((div, j) =>
			div.cid === conf.cid ? (view.rankingGroups.div[j] ?? []) : [],
		),
		groupOf: byDivision(view.divs),
	}));

const leagueSection = (view: StandingsView): Section => ({
	key: "league",
	title: copy.standings.levels.league,
	teams: view.rankingGroups.league[0] ?? [],
	groupOf:
		view.playoffsByConf === false
			? byRace(view, (t) => t.rank.league)
			: undefined,
});

export const sectionsFor = (view: StandingsView): Section[] => {
	if (view.type === "league") {
		return [leagueSection(view)];
	}
	return view.type === "conf" ? confSections(view) : divSections(view);
};

export type Race = {
	key: string;
	title: string;
	rows: RaceRow[];
	cid?: number;
};

// Divisions do not decide the seeds on their own, so the division view adds the race that does, one per conference when seeds are counted that way
export const racesFor = (view: StandingsView): Race[] => {
	if (view.type !== "div") {
		return [];
	}
	if (view.playoffsByConf !== false) {
		return view.confs
			.filter(
				(conf) => view.divs.filter((div) => div.cid === conf.cid).length > 1,
			)
			.map((conf) => ({
				key: `race-${conf.cid}`,
				title: conf.name,
				cid: conf.cid,
				rows: playoffRace(
					view.rankingGroups.conf[view.confs.indexOf(conf)] ?? [],
					view,
				),
			}));
	}
	return view.divs.length > 1
		? [
				{
					key: "race-league",
					title: copy.standings.levels.league,
					rows: playoffRace(view.rankingGroups.league[0] ?? [], view),
				},
			]
		: [];
};

export const findTeam = (view: StandingsView, tid: number) =>
	view.rankingGroups.league[0]?.find((t) => t.tid === tid);

// Nothing is settled early in the season, so the status column waits until a team has clinched or been eliminated
export const hasClinches = (view: StandingsView) =>
	view.rankingGroups.league[0]?.some(
		(t) => t.seasonAttrs.clinchedPlayoffs !== undefined,
	) ?? false;

// One scale for every team, so equal margins draw equal bars on every level of the standings
export const diffMax = (view: StandingsView) =>
	Math.max(
		0,
		...(view.rankingGroups.league[0] ?? []).map((t) =>
			Math.abs(t.stats.pts - t.stats.oppPts),
		),
	);

export type RaceBubble = {
	yours?: RaceRow;
	lastIn?: RaceRow;
	firstOut?: RaceRow;
};

// Whether the user's team plays in this race, and the teams either side of the playoff line
export const raceBubble = (
	race: Race,
	view: Pick<StandingsView, "maxPlayoffSeed">,
	own: StandingsTeam | undefined,
): RaceBubble & { includesYou: boolean } => ({
	includesYou:
		own !== undefined &&
		(race.cid === undefined || race.cid === own.seasonAttrs.cid),
	yours: race.rows.find((row) => row.team.tid === own?.tid),
	lastIn: race.rows.find((row) => row.seed === view.maxPlayoffSeed),
	firstOut: race.rows.find((row) => row.seed === view.maxPlayoffSeed + 1),
});
