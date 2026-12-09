import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, test, vi } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../common/constants.ts";
import type { CoachExecutive, Executive } from "../../common/executiveTypes.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import type { LeagueDBStoreNames } from "../../common/leagueDb.ts";
import { FILE_STORE_NAMES } from "../../common/storeDefs.ts";
import { last } from "@fne/kernel";
import makeExportStream from "../../ui/util/makeExportStream.ts";
import { local } from "../../ui/util/local.ts";
import { getSettingsFromGameAttributes } from "../../ui/views/NewLeague/getSettingsFromGameAttributes.ts";
import leagueFileUpload, {
	parseJSON,
} from "../../worker/api/leagueFileUpload.ts";
import play from "../../worker/core/game/play.ts";
import { isCoach, isDc, isOc } from "../../worker/core/executive/index.ts";
import { createStream } from "../../worker/core/league/createStream/index.ts";
import loadGameAttributes from "../../worker/core/league/loadGameAttributes.ts";
import remove from "../../worker/core/league/remove.ts";
import newPhase from "../../worker/core/phase/newPhase.ts";
import { readAllRecords } from "../../worker/core/college/io/db.ts";
import { settled } from "../../worker/core/college/runtime/calendar.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import helpers from "../../worker/util/helpers.ts";
import { getDefaultSettings } from "../../worker/views/newLeague.ts";
import { closeMeta, createSimLeague } from "../smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../timeouts.ts";

vi.mock("../../ui/util/toWorker.ts", () => import("../toWorkerStub.ts"));

const SOURCE_LID = 0;
const IMPORTED_LID = 1;
const TEAMS_FILE_LID = 2;
const OLD_FILE_LID = 3;
const VERSION_1_TRAITS = [
	"development",
	"offense",
	"defense",
	"aggressiveness",
	"youth",
] as const;
const FILE_NAME = "league.json";
// The basic info lists the parts of the file only when it reports progress to a league being created
const CREATION_ID = "roundTrip";

const readStream = async (stream: ReadableStream<string>) => {
	let text = "";
	for await (const chunk of stream) {
		text += chunk;
	}
	return text;
};

const exportCurrentLeague = async () => {
	local.setState({ lid: SOURCE_LID });
	return readStream(
		await makeExportStream(FILE_STORE_NAMES, { includeCollege: true }),
	);
};

const fileRows = (text: string) =>
	new Response(text)
		.body!.pipeThrough(new TextDecoderStream())
		.pipeThrough(parseJSON());

// The same steps as the new league screen with a file: the basic info first, then the league from every part of the file
const importLeague = async (text: string, lid = IMPORTED_LID) => {
	const file = new File([text], FILE_NAME);
	const { basicInfo, schemaErrors } = await leagueFileUpload.initialCheck(
		{ file, leagueCreationID: CREATION_ID },
		{},
	);
	await createStream(fileRows(text), {
		confs: last(defaultGameAttributes.confs).value,
		divs: last(defaultGameAttributes.divs).value,
		fromFile: {
			gameAttributes: basicInfo.gameAttributes,
			hasRookieContracts: basicInfo.hasRookieContracts,
			maxGid: basicInfo.maxGid,
			startingSeason: basicInfo.startingSeason,
			teams: basicInfo.teams,
			version: basicInfo.version,
		},
		keptKeys: basicInfo.keys as Set<LeagueDBStoreNames>,
		lid,
		name: "Imported",
		setLeagueCreationStatus: () => {},
		settings: getSettingsFromGameAttributes(
			basicInfo.gameAttributes,
			getDefaultSettings(),
		),
		shuffleRosters: false,
		startingSeasonFromInput: undefined,
		teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
		tid: 0,
	});
	await loadGameAttributes();
	return { basicInfo, schemaErrors };
};

let exported: string;
let imported: Awaited<ReturnType<typeof importLeague>>;

beforeAll(async () => {
	await createSimLeague();
	await newPhase(PHASE.REGULAR_SEASON, {});
	await play(1, {});
	// The college world is built in the background after the league opens, and the export has to find it finished
	await settled();
	exported = await exportCurrentLeague();
	imported = await importLeague(exported);
	await settled();
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(async () => {
	await remove(SOURCE_LID);
	await remove(IMPORTED_LID);
	await remove(TEAMS_FILE_LID);
	await remove(OLD_FILE_LID);
	await closeMeta();
});

test("a league file exported by FNE is in the current format and fits the schema", () => {
	assert.strictEqual(JSON.parse(exported).version, LEAGUE_DATABASE_VERSION);
	assert.deepStrictEqual(imported.schemaErrors, []);
	assert.isAbove(JSON.parse(exported).college.teams.length, 0);
});

test("the imported league keeps the college league and its world", async () => {
	assert.strictEqual(g.get("lid"), IMPORTED_LID);
	assert.isTrue(g.get("collegeLeague"));
	assert.isAbove((await readAllRecords("collegeTeams")).length, 0);
});

const gameAttributesOf = () =>
	Object.fromEntries(
		Object.entries(g)
			.filter(([, value]) => typeof value !== "function")
			.map(([key, value]) => [key, JSON.stringify(value)]),
	);

// A league opened in a new worker starts from an empty g, so every game attribute has to come back from what the league stored, the team info cache included, which is never stored
const reopen = async () => {
	const lid = g.get("lid");
	helpers.resetG();
	g.setWithoutSavingToDB("lid", lid);
	await loadGameAttributes();
};

test("the imported league opens again with the same game attributes", async () => {
	const before = gameAttributesOf();
	await reopen();
	assert.deepStrictEqual(gameAttributesOf(), before);
	assert.lengthOf(
		g.get("teamInfoCache"),
		(await idb.cache.teams.getAll()).length,
	);
});

test("the imported league plays a day", async () => {
	const before = (await idb.cache.games.getAll()).length;
	await play(1, {});
	assert.isAbove((await idb.cache.games.getAll()).length, before);
});

// A file someone writes by hand with only the teams has no version, and the league makes its own players for them
test("a league file with only teams makes a league that opens again", async () => {
	const teams = helpers.getTeamsDefault();
	await importLeague(JSON.stringify({ teams }), TEAMS_FILE_LID);
	await settled();
	const before = gameAttributesOf();
	await reopen();
	assert.strictEqual(g.get("lid"), TEAMS_FILE_LID);
	assert.deepStrictEqual(gameAttributesOf(), before);
	assert.lengthOf(g.get("teamInfoCache"), teams.length);
	assert.isAbove((await idb.cache.players.getAll()).length, teams.length);
});

const version1 = (coach: CoachExecutive) => ({
	...coach,
	traits: {
		version: 1,
		...Object.fromEntries(
			VERSION_1_TRAITS.map((key) => [key, coach.traits[key]]),
		),
	},
});

// A value no founding draws, so a league founded again instead of upgraded would not carry it
const PLANTED_DEVELOPMENT = 0.123456789;

const exportedExecutives = () => {
	const { executives } = JSON.parse(exported) as { executives: Executive[] };
	const planted = executives.find(isCoach)!.eid;
	return executives.map((p) =>
		isCoach(p) && p.eid === planted
			? { ...p, traits: { ...p.traits, development: PLANTED_DEVELOPMENT } }
			: p,
	);
};

// The file the game wrote before coordinators existed, with version 1 head coaches and nobody under them
const beforeCoordinators = () =>
	JSON.stringify({
		...JSON.parse(exported),
		executives: exportedExecutives()
			.filter((p) => !isOc(p) && !isDc(p))
			.map((p) => (isCoach(p) ? version1(p) : p)),
	});

const openOn = <P extends Executive>(people: readonly P[], tid: number) =>
	people.filter((p) => p.tenures.some((t) => !t.end && t.tid === tid));

const assertUpgraded = (people: readonly Executive[]) => {
	const saved = new Map(
		exportedExecutives()
			.filter(isCoach)
			.map((c) => [c.eid, c]),
	);
	assert.include(
		people.filter(isCoach).map((c) => c.traits.development),
		PLANTED_DEVELOPMENT,
	);
	for (const coach of people.filter(isCoach)) {
		assert.strictEqual(coach.traits.version, 2);
		assert.isNumber(coach.traits.discipline);
		for (const key of VERSION_1_TRAITS) {
			assert.strictEqual(
				coach.traits[key],
				saved.get(coach.eid)!.traits[key],
				key,
			);
		}
	}
};

test("a league file from before coordinators imports, upgrading its head coaches and adding coordinators", async () => {
	const { schemaErrors } = await importLeague(
		beforeCoordinators(),
		OLD_FILE_LID,
	);
	await settled();
	assert.deepStrictEqual(schemaErrors, []);
	const people = await idb.cache.executives.getAll();
	assertUpgraded(people);
	for (const { tid, disabled } of await idb.cache.teams.getAll()) {
		const [coach] = openOn(people.filter(isCoach), tid);
		const [oc] = openOn(people.filter(isOc), tid);
		const [dc] = openOn(people.filter(isDc), tid);
		if (!disabled) {
			assert.strictEqual(oc?.scheme, coach!.scheme.offense, `team ${tid}`);
			assert.strictEqual(dc?.scheme, coach!.scheme.defense, `team ${tid}`);
		}
	}
});
