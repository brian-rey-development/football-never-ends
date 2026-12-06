import { assert, beforeAll, test } from "vitest";
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../../../common/types/player.ts";
import { withSeededRandom } from "../../../../test/helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import loadTeams from "../../game/loadTeams.ts";
import { genLeague } from "../../../../test/engine/calibrationLeague.ts";
import { teamGoTendency, type TeamGameSim } from "@fne/football/sim";
import { GameSim } from "@fne/football/sim";
import { buildEngineTeam, resetEngineTeam } from "./engineTeam.ts";
import {
	IDENTITY_VIEW,
	positionMeans,
	PLAN_POSITIONS,
	withSeededStream,
	type Depth,
} from "@fne/college";
import { gameSimSettings } from "../../game/gameSimSettings.ts";

const LEAGUE_SEED = 1;
const TIDS = [0, 1] as const;
const GAMES = 120;
const SAME_GAMES = 10;
const OPTION_LEAN = -1.7;
const AIR_RAID_LEAN = 0.4;
const MAX_OPTION_PASS_SHARE = 0.38;
const MIN_AIR_RAID_PASS_SHARE = 0.55;
const MIN_AIR_RAID_GAIN = 0.05;

type Scheme = NonNullable<TeamGameSim["scheme"]>;
type Read<T> = (rng: () => number) => T;

let teams: [TeamGameSim, TeamGameSim];

const build = async (tid: number) => {
	const loaded = (await loadTeams([tid], {}))[tid] as unknown as {
		depth: Record<string, number[]>;
	};
	const players: Player[] = await idb.cache.players.indexGetAll(
		"playersByTid",
		tid,
	);
	return buildEngineTeam({
		team: { ctid: tid } as CollegeTeam,
		players,
		depth: Object.fromEntries(
			PLAN_POSITIONS.map((pos) => [pos, loaded.depth[pos]!]),
		) as Depth,
		season: g.get("season"),
		view: IDENTITY_VIEW,
		means: positionMeans(players),
	});
};

const play = <T>(seed: number, scheme: Scheme | undefined, read: Read<T>) =>
	withSeededStream(seed, (rng) => {
		teams.forEach(resetEngineTeam);
		teams[0].scheme = scheme;
		new GameSim({
			gid: seed,
			teams,
			doPlayByPlay: false,
			homeCourtFactor: 1,
			neutralSite: true,
			allStarGame: false,
			baseInjuryRate: 0,
			settings: gameSimSettings(),
			rng,
		}).run();
		return read(rng);
	});

// Everything a game writes, and the draw that follows it, so a game that used the stream differently cannot pass as equal
const everything: Read<unknown> = (rng) =>
	structuredClone({
		stats: teams.map((t) => t.stat),
		players: teams.map((t) => t.player.map((p) => p.stat)),
		next: rng(),
	});

const ownStat: Read<TeamGameSim["stat"]> = () => teams[0].stat;

const passShare = (scheme: Scheme) => {
	const total = { pass: 0, run: 0 };
	for (let seed = 1; seed <= GAMES; seed++) {
		const stat = play(seed, scheme, ownStat);
		total.pass += stat.pss + stat.pssSk;
		total.run += stat.rus;
	}
	return total.pass / (total.pass + total.run);
};

const ownTendency = () =>
	teamGoTendency({ lid: g.get("lid"), tid: TIDS[0], season: g.get("season") });

beforeAll(async () => {
	await withSeededRandom(LEAGUE_SEED, async () => {
		await genLeague();
		teams = [await build(TIDS[0]), await build(TIDS[1])];
	});
});

test("an option team runs far more than it passes", () => {
	const share = passShare({ passLean: OPTION_LEAN, fourthDown: 0 });
	assert.isBelow(share, MAX_OPTION_PASS_SHARE);
});

test("an air raid team passes on most plays", () => {
	const share = passShare({ passLean: AIR_RAID_LEAN, fourthDown: 0 });
	const neutral = passShare({ passLean: 0, fourthDown: 0 });
	assert.isAbove(share, MIN_AIR_RAID_PASS_SHARE);
	assert.isAbove(share, neutral + MIN_AIR_RAID_GAIN);
});

test("a scheme with no lean and the team's own tendency plays the same game as no scheme", () => {
	for (let seed = 1; seed <= SAME_GAMES; seed++) {
		const scheme = { passLean: 0, fourthDown: ownTendency() };
		assert.deepStrictEqual(
			play(seed, scheme, everything),
			play(seed, undefined, everything),
		);
	}
});

test("a team that always goes for it punts less", () => {
	const punts = (scheme: Scheme) => {
		let total = 0;
		for (let seed = 1; seed <= GAMES / 4; seed++) {
			total += play(seed, scheme, ownStat).pnt;
		}
		return total;
	};
	assert.isBelow(
		punts({ passLean: 0, fourthDown: 3 }),
		punts({ passLean: 0, fourthDown: -3 }),
	);
});
