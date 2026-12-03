import type { League } from "../../../common/types/league.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";

const MULTI_TEAM_LOGO_URL = "/ico/icon.svg";

const applyUserTeamInfo = (l: League) => {
	// Upgrade
	l.startingSeason ??= g.get("startingSeason");

	// Just do this here, rather than figuring out when it should be updated exactly
	const teamInfo = g.get("teamInfoCache")[g.get("userTid")];
	if (!teamInfo) {
		return;
	}

	if (g.get("userTids").length > 1) {
		l.teamName = "Multi Team Mode";
		l.teamRegion = "";
		l.imgURL = MULTI_TEAM_LOGO_URL;
	} else {
		l.teamName = teamInfo.name;
		l.teamRegion = teamInfo.region;
		l.imgURL = teamInfo.imgURLSmall ?? teamInfo.imgURL;
	}
};

const applyExtraStuff = (l: League) => {
	// Hacky try/catch, but basically want to ignore any errors from a g variable not being set
	try {
		if (g.get("lid") !== undefined) {
			applyUserTeamInfo(l);
		}
	} catch (error) {
		console.error(error);
	}
};

type MetaUpdates = Partial<Exclude<League, "lid">>;

const getLeagueRow = async (
	tx: Awaited<ReturnType<typeof openLeaguesTransaction>>,
	lid: number,
) => {
	const l = await tx.store.get(lid);
	if (!l) {
		throw new Error(`No league with lid ${lid} found`);
	}
	return l;
};

const openLeaguesTransaction = () =>
	idb.meta.transaction("leagues", "readwrite");

const updateMeta = async (
	updates?: MetaUpdates,
	lidInput?: number,
	noExtraStuff?: boolean,
) => {
	if (__NODE_ENV === "test" || !local.autoSave) {
		return;
	}

	const tx = await openLeaguesTransaction();
	const l = await getLeagueRow(tx, lidInput ?? g.get("lid"));

	Object.assign(l, updates);
	if (!noExtraStuff) {
		applyExtraStuff(l);
	}

	await Promise.all([tx.store.put(l), tx.done]);
};

export default updateMeta;
