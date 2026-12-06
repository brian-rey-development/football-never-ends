/* global indexedDB, IDBDatabase -- these run inside the page through page.evaluate */
import fs from "node:fs";
import path from "node:path";
import type { Page } from "playwright";
import { planRoutes } from "./leagueIds.ts";
import {
	BUILD_DIR,
	createLeague,
	firstPage,
	flag,
	hasFlag,
	openContext,
	serveBuild,
	settleAfter,
	waitForCollege,
	waitUntilSettled,
} from "./browser.ts";

const PROFILE_DIR = path.resolve("tools/smoke/.profile-shots");
const VIEWPORT = { width: 1440, height: 900 };
const USAGE =
	"pnpm shots --port <n> --out <dir> [--only <route substring>] [--reuse]";

// The file name keeps the route readable: /l/3/roster/BOS_0 becomes league_roster_BOS_0.png
const shotName = (route: string) => {
	const name = route
		.replace(/^\/l\/\d+/, "/league")
		.replace(/[^\w-]+/g, "_")
		.replace(/^_+|_+$/g, "");
	return `${name === "" ? "home" : name}.png`;
};

// Opening a database that does not exist would create an empty one under the app's name, so the list of databases is read first
const readLeagueIdsInPage = async () => {
	const names = (await indexedDB.databases()).map((db) => db.name);
	if (!names.includes("meta")) {
		return [];
	}
	return new Promise<number[]>((resolve, reject) => {
		const open = indexedDB.open("meta");
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db: IDBDatabase = open.result;
			const keys = db
				.transaction("leagues")
				.objectStore("leagues")
				.getAllKeys();
			keys.onsuccess = () => {
				db.close();
				resolve(keys.result.map(Number));
			};
			keys.onerror = () => reject(keys.error);
		};
	});
};

// With --reuse the league of the last run stays, so shots taken before and after a change show the same players
const leagueFor = async (page: Page, base: string, reuse: boolean) => {
	if (reuse) {
		await page.goto(`${base}/`);
		const [lid] = await page.evaluate(readLeagueIdsInPage);
		if (lid !== undefined) {
			return String(lid);
		}
	}
	return createLeague(page, base);
};

const shoot = async (page: Page, base: string, route: string, out: string) => {
	await page.goto(base + route);
	const settled = await waitUntilSettled(page);
	await settleAfter(page);
	await page.screenshot({
		path: path.join(out, shotName(route)),
		fullPage: true,
	});
	console.log(`${settled ? "shot " : "slow "} ${route}`);
};

type Options = ReturnType<typeof options>;

const options = () => {
	const port = Number(flag("--port"));
	const out = flag("--out");
	if (!port || !out) {
		throw new Error(USAGE);
	}
	if (!fs.existsSync(path.join(BUILD_DIR, "index.html"))) {
		throw new Error("build/ has no index.html, run pnpm run build first");
	}
	return {
		port,
		out: path.resolve(out),
		only: flag("--only"),
		reuse: hasFlag("--reuse"),
	};
};

const shootAll = async (page: Page, base: string, opts: Options) => {
	const ids = await waitForCollege(
		page,
		await leagueFor(page, base, opts.reuse),
	);
	const { visit, skipped } = planRoutes(ids, opts.only);
	for (const route of visit) {
		await shoot(page, base, route, opts.out);
	}
	skipped.forEach((line) => console.log(`skip  ${line}`));
};

const main = async () => {
	const opts = options();
	const base = `http://127.0.0.1:${opts.port}`;
	fs.mkdirSync(opts.out, { recursive: true });
	const server = await serveBuild(opts.port);
	const context = await openContext(base, {
		profileDir: PROFILE_DIR,
		keepProfile: opts.reuse,
		viewport: VIEWPORT,
	});
	try {
		await shootAll(await firstPage(context), base, opts);
	} finally {
		await context.close();
		server.close();
	}
};

await main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
