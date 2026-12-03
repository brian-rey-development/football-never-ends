import type { IDBPDatabase } from "@dumbmatter/idb";
import type { LeagueDB, LeagueDBStoreNames } from "../../../common/leagueDb.ts";
import type { League } from "../../../common/types/league.ts";
import connectLeague from "../../db/connectLeague.ts";
import { idb } from "../../db/idb.ts";
import { getNewLeagueLid } from "../../util/getNewLeagueLid.ts";
import remove from "./remove.ts";

type DB = IDBPDatabase<LeagueDB>;

const BATCH_SIZE = 1000;

const readBatch = async (
	db: DB,
	store: LeagueDBStoreNames,
	range: IDBKeyRange | undefined,
) => {
	const records = [];
	let lastKey: IDBValidKey | undefined;
	let cursor = await db.transaction(store).store.openCursor(range);
	while (cursor) {
		records.push(cursor.value);
		lastKey = cursor.key;
		if (records.length >= BATCH_SIZE) {
			break;
		}
		cursor = await cursor.continue();
	}

	console.log(`Done batch of ${records.length} object`);
	return { records, lastKey, done: !cursor };
};

// IDB doesn't play nice with streams, so not worth it to use real streams
const makeDBStream = (db: DB, store: LeagueDBStoreNames) => {
	let prevKey: IDBValidKey | undefined;

	return {
		async pull() {
			const range =
				prevKey !== undefined
					? IDBKeyRange.lowerBound(prevKey, true)
					: undefined;
			const { records, lastKey, done } = await readBatch(db, store, range);
			prevKey = lastKey ?? prevKey;
			return { done, records };
		},
	};
};

const formatCloneName = (root: string, number: number) =>
	`${root} (clone${number > 1 ? ` ${number}` : ""})`;

export const getCloneName = (nameOld: string, namesOld: string[]) => {
	const matches = nameOld.match(
		/^(?<root>.*?)( \(clone( (?<number>\d+))?\))?$/,
	);

	const root = matches?.groups?.root;
	if (root === undefined) {
		return `${nameOld} (clone)`;
	}

	const numberString = matches?.groups?.number;
	let number =
		numberString !== undefined ? Number.parseInt(numberString) + 1 : 1;

	while (namesOld.includes(formatCloneName(root, number))) {
		number += 1;
	}
	return formatCloneName(root, number);
};

const copyStore = async (dbOld: DB, dbNew: DB, store: LeagueDBStoreNames) => {
	console.log("Start", store);
	const dbStream = makeDBStream(dbOld, store);

	let done = false;
	while (!done) {
		const batch = await dbStream.pull();
		done = batch.done;

		const tx = dbNew.transaction(store, "readwrite");
		for (const record of batch.records) {
			tx.store.put(record);
		}
		await tx.done;
	}

	console.log("Done", store);
};

const addClonedLeagueMeta = (leagueOld: League, lid: number, name: string) => {
	const leagueNew = {
		lid,
		name,
		tid: leagueOld.tid,
		phaseText: leagueOld.phaseText,
		teamName: leagueOld.teamName,
		teamRegion: leagueOld.teamRegion,
		difficulty: leagueOld.difficulty,
		startingSeason: leagueOld.startingSeason,
		season: leagueOld.season,
		imgURL: leagueOld.imgURL,
		created: new Date(),
		lastPlayed: new Date(),
	};
	return idb.meta.add("leagues", leagueNew);
};

const getNameForClone = async (leagueOld: League) => {
	const leagues = await idb.meta.getAll("leagues");
	return getCloneName(
		leagueOld.name,
		leagues.map((league) => league.name),
	);
};

const createCloneMeta = async (leagueOld: League, name: string) => {
	const lid = await getNewLeagueLid();
	await remove(lid);
	return addClonedLeagueMeta(leagueOld, lid, name);
};

const getLeagueToClone = async (lid: number) => {
	const league = await idb.meta.get("leagues", lid);
	if (!league) {
		throw new Error("League not found");
	}
	return league;
};

const copyAllStores = async (dbOld: DB, dbNew: DB) => {
	for (const store of dbOld.objectStoreNames) {
		await copyStore(dbOld, dbNew, store);
	}
};

const clone = async (lidOld: number) => {
	let dbOld;
	let dbNew;
	let name = "";

	try {
		dbOld = await connectLeague(lidOld);
		const leagueOld = await getLeagueToClone(lidOld);
		name = await getNameForClone(leagueOld);
		dbNew = await connectLeague(await createCloneMeta(leagueOld, name));
		await copyAllStores(dbOld, dbNew);
	} finally {
		dbOld?.close();
		dbNew?.close();
	}

	return name;
};

export default clone;
