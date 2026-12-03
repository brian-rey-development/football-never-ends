import type { StoreNames } from "@dumbmatter/idb";
import type { StoreDefOf, StoreKey, StoreName, StoreRow } from "./storeDefs.ts";

type KeyPathLike = string | readonly string[];

type ValueAt<V, K extends string> = V extends unknown
	? K extends keyof V
		? V[K]
		: never
	: never;

// "draft.year" reads year from the draft object, like an IndexedDB key path does
type PathValue<V, P extends string> = P extends `${infer Head}.${infer Rest}`
	? PathValue<NonNullable<ValueAt<V, Head>>, Rest>
	: ValueAt<V, P>;

type KeyPathValue<V, KP extends KeyPathLike> = KP extends readonly string[]
	? { -readonly [I in keyof KP]: NonNullable<PathValue<V, KP[I] & string>> }
	: NonNullable<PathValue<V, KP & string>>;

type IndexDef = { keyPath: KeyPathLike; multiEntry?: true };

type IndexKey<V, Def extends IndexDef> =
	KeyPathValue<V, Def["keyPath"]> extends (infer Item)[]
		? Def extends { multiEntry: true }
			? Item
			: KeyPathValue<V, Def["keyPath"]>
		: KeyPathValue<V, Def["keyPath"]>;

type StoreKeyOf<S extends StoreName> = "key" extends keyof StoreDefOf<S>["row"]
	? StoreKey<S>
	: KeyPathValue<StoreRow<S>, StoreDefOf<S>["keyPath"]>;

type StoreKeys = { [S in StoreName]: StoreKeyOf<S> };

type StoreRows = { [S in StoreName]: StoreRow<S> };

type AutoIncrementKeyPaths = {
	[S in StoreName]: StoreDefOf<S> extends { autoIncrement: true }
		? StoreDefOf<S>["keyPath"] & string
		: undefined;
};

type StoreIndexes = {
	[S in StoreName]: StoreDefOf<S> extends {
		indexes: infer Indexes extends Record<string, IndexDef>;
	}
		? {
				[Name in keyof Indexes & string]: IndexKey<StoreRow<S>, Indexes[Name]>;
			}
		: Record<never, never>;
};

// A type alias rather than an interface, so it satisfies the index signature of DBSchema
export type LeagueDB = {
	[S in StoreName]: {
		key: StoreKeys[S];
		value: StoreRows[S];
		autoIncrementKeyPath: AutoIncrementKeyPaths[S];
		indexes: StoreIndexes[S];
	};
};

export type LeagueDBStoreNames = StoreNames<LeagueDB>;
