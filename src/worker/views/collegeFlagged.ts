import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../common/types/player.ts";
import college from "../core/college/index.ts";
import g from "../util/g.ts";
import { classLabelAt } from "./collegeHub/classLabel.ts";
import type { FlaggedCollegePlayer } from "../../common/collegeFlaggedTypes.ts";

// A college player on the watch list or the notes page. No rating, because a list has no room to say how little is known of one.
type Flag = "watch" | "note";

const NOT_WATCHED = 0;
const NO_PROGRAM = { abbrev: "", name: "" };

export const classLabelOf = (
	p: Pick<Player, "collegeCareer">,
	season: number,
) => classLabelAt(p.collegeCareer, season);

const programOf = (p: Player, teams: CollegeTeam[]) => {
	const team = teams.find((t) => t.ctid === p.collegeCareer?.ctid);
	return team ? { abbrev: team.abbrev, name: team.name } : NO_PROGRAM;
};

const shape = (p: Player, teams: CollegeTeam[]): FlaggedCollegePlayer => ({
	pid: p.pid,
	firstName: p.firstName,
	lastName: p.lastName,
	pos: p.ratings.at(-1)!.pos,
	age: g.get("season") - p.born.year,
	classLabel: classLabelOf(p, college.currentSeason()),
	program: programOf(p, teams),
	watch: p.watch ?? NOT_WATCHED,
	...(p.note === undefined ? {} : { note: p.note }),
});

const has = (flag: Flag) => (p: Player) =>
	flag === "watch" ? p.watch !== undefined : p.note !== undefined;

const byName = (a: FlaggedCollegePlayer, b: FlaggedCollegePlayer) =>
	a.lastName.localeCompare(b.lastName) || a.pid - b.pid;

export const flaggedCollegeRows = async (flag: Flag) => {
	const flagged = (await college.userPlayers.flagged()).filter(has(flag));
	if (flagged.length === 0) {
		return [];
	}
	const teams = await college.service.getTeams();
	return flagged.map((p) => shape(p, teams)).sort(byName);
};
