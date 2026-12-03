import type { Row } from "./cacheIndexKeys.ts";
import type { Store } from "./cacheStores.ts";

export type Status = "empty" | "error" | "filling" | "full";

export class CacheBase {
	_data: Record<Store, Record<number | string, Row>>;

	_requestInd: number;

	_requestQueue: Map<
		number,
		{
			resolve: () => void;
			// ReturnType rather than number because bbgm-rosters type checks this with Node types
			timeoutID: ReturnType<typeof setTimeout>;
			validStatuses: Status[];
		}
	>;

	_status: Status;

	_season: number | undefined;

	constructor() {
		this._status = "empty";
		this._data = {} as Record<Store, Record<number | string, Row>>;
		this._requestQueue = new Map();
		this._requestInd = 0;
	}

	_validateStatus(...validStatuses: Status[]) {
		if (!validStatuses.includes(this._status)) {
			throw new Error(`Invalid cache status "${this._status}"`);
		}
	}

	_waitForStatus(...validStatuses: Status[]): Promise<void> | void {
		if (!validStatuses.includes(this._status)) {
			return new Promise((resolve, reject) => {
				this._requestInd += 1;
				const ind = this._requestInd;

				const timeoutID = setTimeout(() => {
					reject(
						new Error(
							`Timeout while waiting for valid status (${validStatuses.join(
								"/",
							)})`,
						),
					);

					this._requestQueue.delete(ind);
				}, 30000);

				this._requestQueue.set(ind, {
					resolve,
					timeoutID,
					validStatuses,
				});
			});
		}
	}

	_setStatus(status: Status) {
		this._status = status;

		for (const [ind, entry] of this._requestQueue.entries()) {
			if (entry.validStatuses.includes(status)) {
				clearTimeout(entry.timeoutID);
				entry.resolve();

				this._requestQueue.delete(ind);
			}
		}
	}
}
