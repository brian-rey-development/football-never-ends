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
import { reportChanges } from "./compareShots.ts";

const PROFILE_DIR = path.resolve("tools/smoke/.profile-shots");
const VIEWPORT = { width: 1440, height: 900 };
const USAGE =
	"pnpm shots --port <n> --out <dir> [--only <part of a route pattern, such as free_agents, or design for the catalog of a development build>] [--reuse] [--compare <dir of earlier shots>]";

// The file name keeps the route readable: /l/3/roster/BOS_0 becomes league_roster_BOS_0.png
const shotName = (route: string) => {
	const name = route
		.replace(/^\/l\/\d+/, "/league")
		.replace(/[^\w-]+/g, "_")
		.replace(/^_+|_+$/g, "");
	return `${name === "" ? "home" : name}.png`;
};

const LEAGUE_LINK = 'a[href^="/l/"]';

// The league list links every league as /l/<lid>, so the first link is the league the last run made
const existingLeague = async (page: Page, base: string) => {
	await page.goto(`${base}/`);
	await waitUntilSettled(page);
	const links = page.locator(LEAGUE_LINK);
	if ((await links.count()) === 0) {
		return undefined;
	}
	const href = await links.first().getAttribute("href");
	return /^\/l\/(\d+)/.exec(href ?? "")?.[1];
};

// With --reuse the league of the last run stays, so shots taken before and after a change show the same players
const leagueFor = async (page: Page, base: string, reuse: boolean) =>
	(reuse ? await existingLeague(page, base) : undefined) ??
	createLeague(page, base);

const shoot = async (page: Page, base: string, route: string, out: string) => {
	await page.goto(base + route);
	const settled = await waitUntilSettled(page);
	await settleAfter(page);
	const name = shotName(route);
	await page.screenshot({
		path: path.join(out, name),
		fullPage: true,
		animations: "disabled",
	});
	console.log(`${settled ? "shot " : "slow "} ${route}`);
	return name;
};

type Options = ReturnType<typeof options>;

const compareDir = (dir: string | undefined) => {
	if (dir !== undefined && !fs.existsSync(dir)) {
		throw new Error(`--compare ${dir} does not exist`);
	}
	return dir === undefined ? undefined : path.resolve(dir);
};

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
		compare: compareDir(flag("--compare")),
	};
};

const DESIGN_SECTIONS = [
	"foundations",
	"components",
	"charts",
	"patterns",
	"screen",
	"editorial",
];
const ARCHETYPES = [
	"overview",
	"explorer",
	"workspace",
	"profile",
	"analytics",
	"decisionFlow",
	"pieces",
];

// The /design catalog needs no league and exists only in a development build, so --only design shoots each section and archetype straight away
const DESIGN_ROUTES = [
	...DESIGN_SECTIONS.map((section) => `/design?section=${section}`),
	...ARCHETYPES.map((kind) => `/design?section=archetypes&archetype=${kind}`),
];

const shootRoutes = async (
	page: Page,
	base: string,
	routes: readonly string[],
	out: string,
) => {
	const names: string[] = [];
	for (const route of routes) {
		names.push(await shoot(page, base, route, out));
	}
	return names;
};

const shootAll = async (page: Page, base: string, opts: Options) => {
	if (opts.only === "design") {
		return shootRoutes(page, base, DESIGN_ROUTES, opts.out);
	}
	const ids = await waitForCollege(
		page,
		await leagueFor(page, base, opts.reuse),
	);
	const { visit, skipped } = planRoutes(ids, opts.only);
	const names = await shootRoutes(page, base, visit, opts.out);
	skipped.forEach((line) => console.log(`skip  ${line}`));
	return names;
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
		const names = await shootAll(await firstPage(context), base, opts);
		if (opts.compare) {
			reportChanges(names, opts.out, opts.compare);
		}
	} finally {
		await context.close();
		server.close();
	}
};

await main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
