import { collegeJerseyNumber } from "../../core/college/index.ts";
import { classLabel } from "../collegeHub/classLabel.ts";
import { POSITIONS } from "@fne/football";
import type { CollegeRoster, CollegeTeam } from "@fne/college";
import { STARTERS } from "@fne/college";
import type { SeasonFacts, BoardPlace } from "../../core/college/index.ts";
import { roundOf } from "../collegeDraftClass.ts";
import {
	type Stats,
	type RosterGroup,
	type Places,
	type Roles,
	type RosterBio,
	type RosterRow,
	type ProspectRow,
	type RosterData,
	NO_ROLES,
	fullName,
} from "./types.ts";
import { LINE_BY_POSITION, lineOf } from "./leaders.ts";

const NO_PLACES: Places = new Map();

const OFFENSE = new Set(["QB", "RB", "WR", "TE", "OL"]);

const DEFENSE = new Set(["DL", "LB", "CB", "S"]);

const groupOf = (pos: string): RosterGroup => {
	if (OFFENSE.has(pos)) {
		return "offense";
	}
	return DEFENSE.has(pos) ? "defense" : "special";
};

const lastRow = (bio: RosterBio) => bio.collegeCareer?.seasons.at(-1);

type StatSource = {
	season: number | undefined;
	of: (bio: RosterBio) => Stats | undefined;
};

const factsSource = (facts: SeasonFacts): StatSource => ({
	season: facts.season,
	of: (bio) => facts.players.get(bio.pid)?.stats,
});

const careerSource = (bios: readonly RosterBio[]): StatSource => {
	const seasons = bios.flatMap((bio) => lastRow(bio)?.season ?? []);
	const latest = seasons.length > 0 ? Math.max(...seasons) : undefined;
	return {
		season: latest,
		of: (bio) => {
			const row = lastRow(bio);
			return row && row.season === latest ? row.stats : undefined;
		},
	};
};

const statSourceOf = (
	bios: readonly RosterBio[],
	facts: SeasonFacts | undefined,
): StatSource =>
	facts && facts.week > 0 ? factsSource(facts) : careerSource(bios);

const awardsOf = (bio: RosterBio) =>
	[...(bio.collegeCareer?.awards ?? [])]
		.sort((a, b) => b.season - a.season)
		.map((award) => `${award.type} ${award.season}`);

const transferredFromOf = (
	bio: RosterBio,
	season: number,
	teams: readonly CollegeTeam[],
) => {
	const arrival = bio.collegeCareer?.transfers.find(
		(move) => move.season === season,
	);
	return arrival
		? teams.find((t) => t.ctid === arrival.fromCtid)?.abbrev
		: undefined;
};

const isStarter = (pos: string, depth: number) =>
	depth < (STARTERS[pos as keyof typeof STARTERS] ?? 0);

const classOf = (record: CollegeRoster, index: number) => {
	const classYear = record.classYear[index]!;
	const redshirt = record.redshirt[index] === 1;
	return { classYear, redshirt, classLabel: classLabel(classYear, redshirt) };
};

const bodyOf = (bio: RosterBio, season: number) => ({
	age: season - bio.born.year,
	hgt: bio.hgt,
	weight: bio.weight,
	stars: bio.collegeCareer?.stars,
	awards: awardsOf(bio),
});

const rosterRowOf = (
	record: CollegeRoster,
	index: number,
	bio: RosterBio,
	stats: Stats | undefined,
	draft: BoardPlace | undefined,
	teams: readonly CollegeTeam[],
): RosterRow => {
	const pos = POSITIONS[record.pos[index]!]!;
	return {
		pid: bio.pid,
		name: fullName(bio),
		number: collegeJerseyNumber({ ...bio, pos }),
		pos,
		group: groupOf(pos),
		depth: record.depth[index]!,
		starter: isStarter(pos, record.depth[index]!),
		...classOf(record, index),
		transferredFrom: transferredFromOf(bio, record.season, teams),
		...bodyOf(bio, record.season),
		gp: stats?.gp,
		line: stats ? lineOf(LINE_BY_POSITION[pos] ?? [], stats) : [],
		draft,
	};
};

const prospectBio = ({ pid, name, pos, classLabel }: RosterRow) => ({
	pid,
	name,
	pos,
	classLabel,
});

const byPositionThenDepth = (a: RosterRow, b: RosterRow) =>
	POSITIONS.indexOf(a.pos as never) - POSITIONS.indexOf(b.pos as never) ||
	a.depth - b.depth;

const rowsOf = (
	team: CollegeTeam,
	record: CollegeRoster,
	bios: readonly RosterBio[],
	source: StatSource,
	places: Places,
	teams: readonly CollegeTeam[],
) => {
	const byPid = new Map(bios.map((bio) => [bio.pid, bio]));
	return [...record.pid].flatMap((pid, index) => {
		const bio = byPid.get(pid);
		return bio && record.ctid[index] === team.ctid
			? [
					rosterRowOf(
						record,
						index,
						bio,
						source.of(bio),
						places.get(pid),
						teams,
					),
				]
			: [];
	});
};

export const shapeRoster = (
	team: CollegeTeam,
	record: CollegeRoster | undefined,
	bios: readonly RosterBio[],
	facts: SeasonFacts | undefined,
	places: Places = NO_PLACES,
	teams: readonly CollegeTeam[] = [],
): RosterData => {
	if (!record) {
		return { season: undefined, statSeason: undefined, rows: [] };
	}
	const source = statSourceOf(bios, facts);
	const rows = rowsOf(team, record, bios, source, places, teams);
	return {
		season: record.season,
		statSeason: source.season,
		rows: rows.sort(byPositionThenDepth),
	};
};

export const shapeProspects = (
	rows: readonly RosterRow[],
	roles: Roles = NO_ROLES,
): ProspectRow[] =>
	rows
		.flatMap((row) => {
			const rank = row.draft?.rank;
			return row.draft && rank !== undefined
				? [{ ...prospectBio(row), standing: row.draft.standing, rank }]
				: [];
		})
		.map((row) => ({
			...row,
			round: roundOf(row.rank),
			role: roles.get(row.pid),
		}))
		.sort((a, b) => a.rank - b.rank);
