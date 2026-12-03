// Check all properties of an object for NaN, recursively. This runs on every object written to IndexedDB, so it needs to be fast.
type Row = Record<string, unknown>;

const checkObject = (obj: Row, replace: boolean): boolean => {
	let foundNaN = false;

	// for...in rather than Object.keys, to not allocate an array of keys for every nested object. Objects written to IndexedDB are plain data, so there are no inherited enumerable properties to skip.
	for (const prop in obj) {
		const value = obj[prop];
		if (typeof value === "object") {
			if (value !== null && checkObject(value as Row, replace)) {
				foundNaN = true;
			}
		} else if (Number.isNaN(value)) {
			foundNaN = true;

			if (replace) {
				obj[prop] = 0;
			}
		}
	}

	return foundNaN;
};

type Method = (...args: unknown[]) => unknown;

const wrap = (parent: object, name: string, wrapper: (x: Method) => Method) => {
	const original: Method = Reflect.get(parent, name);
	Reflect.set(parent, name, wrapper(original));
};

const wrapperNaNChecker = (_super: Method): Method => {
	return function (this: unknown, obj: unknown, ...args: unknown[]) {
		checkObject(obj as Row, true); // This will update obj

		return _super.call(this, obj, ...args);
	};
};

export const checkNaNs = () => {
	wrap(IDBObjectStore.prototype, "add", wrapperNaNChecker);
	wrap(IDBObjectStore.prototype, "put", wrapperNaNChecker);
	wrap(IDBCursor.prototype, "update", wrapperNaNChecker);
};
