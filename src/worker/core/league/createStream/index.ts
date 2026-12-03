import { LEAGUE_DATABASE_VERSION } from "../../../../common/constants.ts";
import { afterDBStream } from "./afterDBStream.ts";
import { beforeDBStream } from "./beforeDBStream.ts";
import { readLeagueData } from "./readInput.ts";
import { RowWriter } from "./rowWriter.ts";
import remove from "../remove.ts";
import type { CreateStreamProps, PreProcessParams } from "./types.ts";

type Before = Awaited<ReturnType<typeof beforeDBStream>>;

const preProcessParamsFrom = (
	before: Before,
	fromFile: CreateStreamProps["fromFile"],
): PreProcessParams => ({
	activeTids: before.activeTids,
	averagePopulation: before.averagePopulation,
	hasRookieContracts: fromFile.hasRookieContracts,
	noStartingInjuries: before.noStartingInjuries,
	realPlayerPhotos: before.realPlayerPhotos,
	realTeamInfo: before.realTeamInfo,
});

// League was already added to the meta database in beforeDBStream, so delete it rather than leave a broken partial league in the list. Close this connection first, otherwise it would block deleting the database (if the error happened after this league became the current league, remove will close it too, which is harmless).
const discardPartialLeague = async (before: Before, lid: number) => {
	before.db.close();
	try {
		await remove(lid);
	} catch (error) {
		console.error(error);
	}
};

const createWriter = (before: Before, props: CreateStreamProps) =>
	new RowWriter({
		db: before.db,
		keptKeys: props.keptKeys,
		maxGid: props.fromFile.maxGid,
		preProcessParams: preProcessParamsFrom(before, props.fromFile),
		setLeagueCreationStatus: props.setLeagueCreationStatus,
	});

const streamAndFinish = async (
	leagueData: ReadableStream | Record<string, unknown>,
	props: CreateStreamProps,
	before: Before,
) => {
	const { fromFile, lid, shuffleRosters } = props;
	const writer = createWriter(before, props);
	await readLeagueData(leagueData, writer);
	props.setLeagueCreationStatus("Finalizing...");
	await afterDBStream({
		...before,
		extraFromStream: writer.extraFromStream,
		fromFile,
		hasRookieContracts: fromFile.hasRookieContracts,
		lid,
		shuffleRosters,
	});
};

// League files import only in the format FNE writes now, so a file from another version is refused before anything is created
const assertCurrentFormat = (version: number | undefined) => {
	if (version !== undefined && version !== LEAGUE_DATABASE_VERSION) {
		throw new Error(
			`League file version ${version} is not supported, only version ${LEAGUE_DATABASE_VERSION} imports`,
		);
	}
};

/** Creates a league from the rows of a league file, in steps. First the teams and game attributes are worked out, then the rows are streamed into the new database, and last the players and the rest are put together. */
export const createStream = async (
	leagueData: ReadableStream | Record<string, unknown>,
	props: CreateStreamProps,
) => {
	assertCurrentFormat(props.fromFile.version);
	const before = await beforeDBStream(props);

	try {
		await streamAndFinish(leagueData, props, before);
	} catch (error) {
		await discardPartialLeague(before, props.lid);
		throw error;
	}
};
