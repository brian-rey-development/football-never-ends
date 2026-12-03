import type { IDBPDatabase } from "@dumbmatter/idb";
import { PLAYER } from "../../../../common/constants.ts";
import { isCollegePlayer } from "../../../../common/isCollegePlayer.ts";
import type {
	LeagueDB,
	LeagueDBStoreNames,
} from "../../../../common/leagueDb.ts";
import type { PlayerWithoutKey } from "../../../../common/types/player.ts";
import type { CollegeExport } from "../../college/index.ts";
import { COLLEGE_FILE_KEY, CUMULATIVE_OBJECTS } from "../leagueFileObjects.ts";
import { preProcessPlayer, preProcessRow } from "./preProcessRow.ts";
import { RowBuffer } from "./RowBuffer.ts";
import type {
	CreateStreamProps,
	ExtraFromStream,
	FileRow,
	PreProcessParams,
	StoreRow,
} from "./types.ts";

type RowKey = LeagueDBStoreNames | typeof COLLEGE_FILE_KEY;
type PlayerRow = FileRow & { pid?: number; tid: number };

// Skipped because meta does not get written to the database, and gameAttributes, startingSeason, version and teams are already known from the basic info of the file
const isSkippedKey = (key: RowKey) =>
	CUMULATIVE_OBJECTS.has(key) || key === "teams";

const isActivePlayer = (p: PlayerWithoutKey) =>
	p.tid >= PLAYER.UNDRAFTED || p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP;

type RowWriterOptions = {
	db: IDBPDatabase<LeagueDB>;
	keptKeys: Set<LeagueDBStoreNames>;
	maxGid: number | undefined;
	preProcessParams: PreProcessParams;
	setLeagueCreationStatus: CreateStreamProps["setLeagueCreationStatus"];
};

/** The sink that rows of a league file are written to, one at a time. Active players and a few other rows are kept for later, and the rest go to the database. */
export class RowWriter {
	readonly extraFromStream: ExtraFromStream = {
		activePlayers: [],
		college: undefined,
		hasEvents: false,
		teamHasRosterOrder: new Set(),
	};

	private readonly buffer: RowBuffer;
	private readonly keptKeys: Set<LeagueDBStoreNames>;
	private readonly options: RowWriterOptions;
	private currentScheduleGid: number;
	private currentPid = -1;
	private prevKey: LeagueDBStoreNames | undefined;

	constructor(options: RowWriterOptions) {
		this.options = options;
		this.keptKeys = options.keptKeys;
		this.buffer = new RowBuffer(options.db, options.keptKeys);
		this.currentScheduleGid = options.maxGid ?? -1;
	}

	close = () => this.buffer.finalize();

	write = async ({ key, value }: { key: RowKey; value: FileRow }) => {
		if (key === COLLEGE_FILE_KEY) {
			this.keepCollege(value as CollegeExport);
		} else if (!isSkippedKey(key)) {
			this.announce(key);
			await this.writeStoreRow(key, value);
		}
	};

	private keepCollege(value: CollegeExport) {
		this.extraFromStream.college = this.keptKeys.has("players")
			? value
			: undefined;
	}

	private announce(key: LeagueDBStoreNames) {
		if (key !== this.prevKey) {
			this.options.setLeagueCreationStatus(`Processing ${key}...`);
			this.prevKey = key;
		}
	}

	private async writeStoreRow(key: LeagueDBStoreNames, value: FileRow) {
		this.noteRow(key, value);
		if (!this.keptKeys.has(key)) {
			return;
		}

		await (key === "players"
			? this.writePlayer(value as PlayerRow)
			: this.writeProcessed(key, value));
	}

	private writeProcessed(key: LeagueDBStoreNames, value: FileRow) {
		const processed = preProcessRow(key, value, this.options.preProcessParams);
		return this.writeRow(key, processed as StoreRow);
	}

	// Overwrite schedule with known safe gid (higher than any game) in case it is somehow conflicting with games, because schedule gids are not referenced anywhere else but game gids are
	private renumberScheduleGame(value: FileRow) {
		this.currentScheduleGid += 1;
		value.gid = this.currentScheduleGid;
	}

	// Rows that are fixed or noticed on their way through, whether or not they are kept
	private noteRow(key: LeagueDBStoreNames, value: FileRow) {
		if (key === "schedule" && this.keptKeys.has("schedule")) {
			this.renumberScheduleGame(value);
		}
		if (key === "events" && this.keptKeys.has("events")) {
			this.extraFromStream.hasEvents = true;
		}
	}

	private numberPlayer(value: PlayerRow) {
		if (value.pid === undefined) {
			this.currentPid += 1;
			value.pid = this.currentPid;
		} else if (value.pid > this.currentPid) {
			this.currentPid = value.pid;
		}
	}

	private async writePlayer(value: PlayerRow) {
		// College rows come with the college world, not as pro players
		if (isCollegePlayer(value)) {
			return;
		}

		this.numberPlayer(value);
		const processed = await preProcessPlayer(
			value,
			this.options.preProcessParams,
		);
		if (isActivePlayer(processed)) {
			this.extraFromStream.activePlayers.push(processed);
			this.extraFromStream.teamHasRosterOrder.add(value.tid);
		} else {
			await this.writeRow("players", processed as StoreRow);
		}
	}

	private async writeRow(key: LeagueDBStoreNames, row: StoreRow) {
		this.buffer.addRow([key, row]);
		if (this.buffer.isFull()) {
			await this.buffer.flush();
		}
	}
}
