/* global indexedDB, IDBDatabase -- these run inside the page through page.evaluate */
import type { Page } from "playwright";
import { routeInfos } from "@fne/contract";

export type Ids = Record<string, string | undefined>;

type Row = {
	tid?: number;
	abbrev?: string;
	pid?: number;
	eid?: number;
	role?: string;
};

const DEFAULT_PARAMS: Ids = {
	tab: "overview",
	pos: "QB",
	playoffs: "regularSeason",
	statType: "totals",
	teamOpponent: "team",
	week: "1",
	day: "1",
	x: "x",
	type: "combined",
};

// Params whose valid values depend on the screen, keyed by view id
const VIEW_PARAMS: Record<string, Ids> = {
	standings: { type: "league" },
	teamFinances: { show: "10" },
	freeAgents: { type: "both" },
	leadersYears: { stat: "pssYds" },
	leadersProgressive: { stat: "pssYds" },
	customizePlayer: { type: "clone" },
	teamRecords: { byType: "by_team", filter: "all" },
	awardsRecords: { awardType: "champion" },
	transactions: { eventType: "all" },
	frivolitiesTeamSeasons: { type: "best" },
	frivolitiesTrades: { type: "biggest" },
	most: { type: "goat" },
	news: { level: "all", order: "newest" },
	notes: { type: "player" },
	advancedPlayerSearch: {
		singleSeason: "singleSeason",
		filters: "[]",
		showStatTypes: "[]",
	},
	playerGraphs: {
		statTypeX: "totals",
		statTypeY: "totals",
		statX: "age",
		statY: "pssYds",
		minGames: "1",
	},
	teamGraphs: {
		statTypeX: "totals",
		statTypeY: "totals",
		statX: "pts",
		statY: "oppPts",
	},
};

const SKIPPED: Record<string, string> = {
	"/exhibition/game": "needs a configured exhibition game",
};

type Attr = { key: string; value: unknown };

type StoreQuery = { leagueId: string; name: string };

const readAllInPage = async ({
	leagueId,
	name,
}: StoreQuery): Promise<unknown[]> => {
	const db = await new Promise<IDBDatabase>((resolve, reject) => {
		const open = indexedDB.open(`league${leagueId}`);
		open.onsuccess = () => resolve(open.result);
		open.onerror = () => reject(open.error);
	});
	try {
		return await new Promise<unknown[]>((resolve, reject) => {
			const get = db.transaction(name).objectStore(name).getAll();
			get.onsuccess = () => resolve(get.result);
			get.onerror = () => reject(get.error);
		});
	} finally {
		db.close();
	}
};

const readStore = <T>(page: Page, lid: string, store: string): Promise<T[]> =>
	page.evaluate(readAllInPage, { leagueId: lid, name: store }) as Promise<T[]>;

const attrValue = (attrs: Attr[], key: string): string => {
	const value = attrs.find((a) => a.key === key)?.value;
	return String(Array.isArray(value) ? value.at(-1).value : value);
};

const executiveIds = (execs: Row[]): Ids => {
	const find = (match: (role: string) => boolean) =>
		String(execs.find((e) => match(e.role!))?.eid);
	return {
		gmEid: find((role) => role === "gm"),
		coachEid: find((role) => role !== "gm" && role !== "owner"),
	};
};

export const readLeagueIds = async (page: Page, lid: string): Promise<Ids> => {
	const read = <T>(store: string) => readStore<T>(page, lid, store);
	const attrs = await read<Attr>("gameAttributes");
	const tid = Number(attrValue(attrs, "userTid"));
	const [teams, players, execs, colleges] = await Promise.all([
		read<Row>("teams"),
		read<Row>("players"),
		read<Row>("executives"),
		read<Row>("collegeTeams"),
	]);
	return {
		lid,
		season: attrValue(attrs, "season"),
		team: `${teams[tid]!.abbrev}_${tid}`,
		pid: String(players.find((p) => p.tid === tid)?.pid),
		...executiveIds(execs),
		abbrev: colleges[0]?.abbrev,
	};
};

const paramsFor = (template: string, ids: Ids): Ids => {
	const view = routeInfos[template as keyof typeof routeInfos];
	const { season, pid } = ids;
	return {
		...DEFAULT_PARAMS,
		seasonX: season,
		seasonY: season,
		seasonStart: season,
		seasonEnd: season,
		playoffsX: "regularSeason",
		playoffsY: "regularSeason",
		...VIEW_PARAMS[view],
		info: `${pid}-${season}`,
		...ids,
		eid: view === "coach" ? ids.coachEid : ids.gmEid,
	};
};

const skipReason = (template: string, params: Ids) => {
	const prefix = Object.keys(SKIPPED).find((p) => template.startsWith(p));
	const missing = [...template.matchAll(/:(\w+)/g)]
		.map((m) => m[1]!)
		.filter((n) => params[n] === undefined || params[n] === "undefined");
	return prefix
		? SKIPPED[prefix]
		: missing.length > 0
			? `no value for :${missing.join(", :")}`
			: undefined;
};

export const planRoutes = (ids: Ids, only: string | undefined) => {
	const visit: string[] = [];
	const skipped: string[] = [];
	for (const template of Object.keys(routeInfos).filter(
		(t) => !only || t.includes(only),
	)) {
		const params = paramsFor(template, ids);
		const reason = skipReason(template, params);
		if (reason) {
			skipped.push(`${template}  (${reason})`);
		} else {
			visit.push(
				template.replace(/:(\w+)/g, (_, name: string) =>
					encodeURIComponent(params[name]!),
				),
			);
		}
	}
	return { visit, skipped };
};
