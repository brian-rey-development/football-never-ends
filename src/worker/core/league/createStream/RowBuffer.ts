import type { IDBPDatabase, IDBPTransaction } from "@dumbmatter/idb";
import type {
	LeagueDB,
	LeagueDBStoreNames,
} from "../../../../common/leagueDb.ts";
import type { StoreRow } from "./types.ts";

type Row = [LeagueDBStoreNames, StoreRow];

const MAX_BUFFER_SIZE = 10000;

/** Collects the rows of a league file and writes them in a few big transactions, which is much faster than one transaction per row. */
export class RowBuffer {
	private readonly db: IDBPDatabase<LeagueDB>;
	private readonly keptKeys: Set<string>;
	private keys = new Set<LeagueDBStoreNames>();
	private rows: Row[] = [];
	private previousTransaction:
		| IDBPTransaction<LeagueDB, LeagueDBStoreNames[], "readwrite">
		| undefined;

	constructor(db: IDBPDatabase<LeagueDB>, keptKeys: Set<string>) {
		this.db = db;
		this.keptKeys = keptKeys;
	}

	addRow(row: Row) {
		const key = row[0];

		if (!this.keptKeys.has(key)) {
			return;
		}

		this.keys.add(key);
		this.rows.push(row);
	}

	private clear() {
		this.keys = new Set();
		this.rows = [];
	}

	isFull() {
		return this.rows.length >= MAX_BUFFER_SIZE;
	}

	// This is so flush does not have to wait for the writes to complete before we start filling the buffer again
	private async waitForPreviousTransaction() {
		if (this.previousTransaction) {
			await this.previousTransaction.done;
		}
	}

	async flush() {
		await this.waitForPreviousTransaction();

		if (this.keys.size > 0) {
			const transaction = this.db.transaction(
				Array.from(this.keys),
				"readwrite",
			);

			for (const row of this.rows) {
				transaction.objectStore(row[0]).put(row[1]);
			}

			this.previousTransaction = transaction;

			this.clear();
		}
	}

	async finalize() {
		await this.flush();
		await this.waitForPreviousTransaction();
	}
}
