import type { DBSchema, IDBPDatabase } from "@dumbmatter/idb";
import type { GamePrediction, Options } from "../../common/types/ui.ts";
import type { League } from "../../common/types/league.ts";
import type { RealPlayerPhotos, RealTeamInfo } from "../../common/schemas.ts";
import type { Settings } from "../../common/settingsTypes.ts";
import connectIndexedDB from "./connectIndexedDB.ts";
import type { KeyboardShortcutsLocal } from "../../common/keyboardShortcuts.ts";

// Value type for each key in the attributes store
export type MetaAttributes = {
	defaultSettingsOverrides: Partial<Settings>;
	gamePrediction: GamePrediction;
	keyboardShortcuts: KeyboardShortcutsLocal;
	options: Partial<Options>;
	realPlayerPhotos: RealPlayerPhotos;
	realTeamInfo: RealTeamInfo;
};

// export is needed just for https://github.com/microsoft/TypeScript/issues/59951, and @public keeps knip from reporting it
/** @public */
export interface MetaDB extends DBSchema {
	achievements: {
		key: number;
		value: {
			slug: string;
			difficulty?: "normal" | "hard" | "insane";
		};
	};
	attributes: {
		key: keyof MetaAttributes;
		value: MetaAttributes[keyof MetaAttributes];
	};
	leagues: {
		value: League;
		key: number;
		autoIncrementKeyPath: "lid";
	};
}

const create = (db: IDBPDatabase<MetaDB>) => {
	db.createObjectStore("achievements", {
		keyPath: "aid",
		autoIncrement: true,
	});
	db.createObjectStore("attributes");
	db.createObjectStore("leagues", {
		keyPath: "lid",
		autoIncrement: true,
	});
};

const META_DATABASE_VERSION = 9;

// No FNE meta database is older than its first version, so an older one belongs to another game
const rejectOlderDatabase = ({ oldVersion }: { oldVersion: number }) =>
	Promise.reject(
		new Error(
			`Meta database version ${oldVersion} was not made by this game, the oldest it opens is ${META_DATABASE_VERSION}`,
		),
	);

const connectMeta = () =>
	connectIndexedDB<MetaDB>({
		name: "meta",
		version: META_DATABASE_VERSION,
		lid: -1,
		create,
		migrate: rejectOlderDatabase,
	});

export default connectMeta;
