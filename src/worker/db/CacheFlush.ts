import type {
	IDBPDatabase,
	IDBPTransaction,
	StoreNames,
} from "@dumbmatter/idb";
import type { LeagueDB } from "../../common/leagueDb.ts";
import updateMeta from "../core/league/updateMeta.ts";
import local from "../util/local.ts";
import lock from "../util/lock.ts";
import * as sim from "../util/sim.ts";
import { CacheRecords } from "./CacheRecords.ts";
import { STORES, type Store } from "./cacheStores.ts";

const AUTO_FLUSH_INTERVAL = 4000; // 4 seconds

type FlushStore = StoreNames<LeagueDB>;

export type FlushTransaction = IDBPTransaction<
	LeagueDB,
	FlushStore[],
	"readwrite"
>;

export type FlushParticipant = {
	stores: readonly FlushStore[];
	// Resolves once nothing of the participant is being written outside a flush
	ready: () => Promise<void>;
	// True when it has changes it can put in a transaction now
	hasWork: () => boolean;
	// True while any change of it is not in the database, in a transaction or not
	unsaved: () => boolean;
	// Queues its writes in the flush's transaction before it first waits, and resolves when all of them were accepted
	join: (tx: FlushTransaction) => Promise<void>;
	landed: () => void;
	failed: () => void;
};

type PendingWrites = {
	store: Store;
	deletes: Set<number | string>;
	dirtyRecords: Set<number | string>;
};

const quiet = (request: unknown) => {
	Promise.resolve(request).catch(() => {});
};

const flushStores = (
	stores: Store[],
	joining: FlushParticipant[],
): FlushStore[] => [
	...new Set<FlushStore>([
		...stores,
		...joining.flatMap((participant) => participant.stores),
	]),
];

export class CacheFlush extends CacheRecords {
	// The league database this cache was filled from. Flushes always write here, rather than to whatever idb.league currently is, so a cache can never write into a different league's database.
	_db: IDBPDatabase<LeagueDB> | undefined;

	_stopAutoFlush: boolean;

	// Work that is saved with the league. Each one runs after a flush that succeeded, and never while Auto Save is off.
	flushListeners: (() => Promise<void>)[];

	// Data kept outside the cache that has to be saved in the same transaction as the league, so a save that is cut short never leaves the two a step apart
	flushParticipants: FlushParticipant[];

	constructor() {
		super();
		this._db = undefined;
		this._stopAutoFlush = false;
		this.flushListeners = [];
		this.flushParticipants = [];
	}

	_hasPendingWrites() {
		return (
			STORES.some(
				(store) =>
					this._deletes[store].size > 0 || this._dirtyRecords[store].size > 0,
			) || this.flushParticipants.some((participant) => participant.unsaved())
		);
	}

	// A participant that is being written on its own is left to finish, since its writes cannot be in two transactions
	async _participantsReady() {
		for (const participant of this.flushParticipants.slice()) {
			await participant.ready();
		}
	}

	_takePending(stores: Store[]) {
		return stores.map((store) => {
			const deletes = this._deletes[store];
			const dirtyRecords = this._dirtyRecords[store];
			this._deletes[store] = new Set();
			this._dirtyRecords[store] = new Set();
			return { store, deletes, dirtyRecords };
		});
	}

	// Deletes are applied before puts, and puts use the current value in the cache, so this is correct even if some of these records were updated or deleted while waiting for the transaction
	_returnPending(pending: PendingWrites[]) {
		for (const { store, deletes, dirtyRecords } of pending) {
			for (const id of deletes) {
				this._deletes[store].add(id);
			}
			for (const id of dirtyRecords) {
				this._dirtyRecords[store].add(id);
			}
		}
		this._dirty = true;
	}

	// Synchronous, to prevent any race condition. A request of a transaction that aborts fails with it, and the transaction is what the flush waits for, so the request's own failure is not reported twice
	_queueWrites(tx: FlushTransaction, pending: PendingWrites[]) {
		for (const { store, deletes, dirtyRecords } of pending) {
			const objectStore = tx.objectStore(store);
			for (const id of deletes) {
				quiet(objectStore.delete(id));
			}

			for (const id of dirtyRecords) {
				const record = this._data[store][id];

				// If record was deleted after being marked as dirty, it will be undefined here
				if (record !== undefined) {
					quiet(
						objectStore.put(record as Parameters<typeof objectStore.put>[0]),
					); // The cache holds every store's rows as generic records
				}
			}
		}
	}

	// Take current contents in database and write to disk
	async flush(storesToCheck = STORES) {
		if (!local.autoSave) {
			return;
		}

		this._validateStatus("full");

		const db = this._db;
		if (db === undefined) {
			throw new Error("Should never happen");
		}

		await this._participantsReady();

		// Only open transaction on stores with dirty records - code below does nothing unless this._deletes or this._dirtyRecords has something in it
		const stores = storesToCheck.filter(
			(store) =>
				this._deletes[store].size > 0 || this._dirtyRecords[store].size > 0,
		);
		const joining = this.flushParticipants.filter((participant) =>
			participant.hasWork(),
		);
		if (stores.length === 0 && joining.length === 0) {
			// storesToCheck might not include every dirty store
			this._dirty = this._hasPendingWrites();

			// Skip making any transaction if possible
			await this._runFlushListeners();
			return;
		}

		const updateLastPlayed = this._dirty;

		// Take the pending writes out of the cache up front, so that writes that happen while waiting for the transaction go into new sets. If the transaction fails, these are merged back in so they will be retried on the next flush.
		const pending = this._takePending(stores);

		let tx: FlushTransaction | undefined;
		try {
			tx = db.transaction(flushStores(stores, joining), "readwrite");
			const done = tx.done;
			done.catch(() => {});

			this._queueWrites(tx, pending);

			// The participants queue their first requests before this returns, behind the league's own, so the transaction is still open for them
			await Promise.all(joining.map((participant) => participant.join(tx!)));
			await done;
		} catch (error) {
			// If put or delete threw synchronously, the transaction is still active and would commit a partial write
			try {
				tx?.abort();
			} catch {}

			this._returnPending(pending);
			for (const participant of joining) {
				participant.failed();
			}

			throw error;
		}

		for (const participant of joining) {
			participant.landed();
		}

		// Recompute rather than setting to false, because there may be new writes that happened while waiting for the transaction, or dirty stores not in storesToCheck
		this._dirty = this._hasPendingWrites();

		if (updateLastPlayed) {
			// Update lastPlayed
			await updateMeta({
				lastPlayed: new Date(),
			});
		}

		await this._runFlushListeners();
	}

	async _runFlushListeners() {
		// A copy, so a listener that is removed while they run does not make the next one skip
		for (const listener of this.flushListeners.slice()) {
			try {
				await listener();
			} catch (error) {
				// The pro data is already saved, and a listener keeps what it could not write for the next flush
				console.error("A flush listener failed", error);
			}
		}
	}

	async _autoFlush() {
		if (this._stopAutoFlush) {
			return;
		}

		// Only flush if cache is dirty and nothing is going on
		if (this._dirty) {
			const skipFlush =
				this._status !== "full" ||
				sim.isActive() ||
				lock.get("newPhase") ||
				!!local.autoPlayUntil;

			if (!skipFlush) {
				await this.flush();
			}
		}

		setTimeout(() => {
			void this._autoFlush();
		}, AUTO_FLUSH_INTERVAL);
	}

	startAutoFlush() {
		this._stopAutoFlush = false;
		setTimeout(() => {
			void this._autoFlush();
		}, AUTO_FLUSH_INTERVAL);
	}

	stopAutoFlush() {
		this._stopAutoFlush = true;
	}
}
