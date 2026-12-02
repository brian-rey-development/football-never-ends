/* global document, HTMLElement -- these run inside the page through page.evaluate */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {
	chromium,
	type BrowserContext,
	type ConsoleMessage,
	type Page,
} from "playwright";
import knownFailures from "./known-failures.json" with { type: "json" };
import { planRoutes, readLeagueIds, type Ids } from "./leagueIds.ts";

const BUILD_DIR = path.resolve("build");
const PROFILE_DIR = path.resolve("tools/smoke/.profile");
const SETTLE_TIMEOUT_MS = 20_000;
const EFFECT_GRACE_MS = 300;
const DEFAULT_PORT = 3100;
const LEAGUE_TIMEOUT_MS = 120_000;
const COLLEGE_WAIT_MS = 30_000;
const POLL_MS = 1000;
const ROUTE_WIDTH = 48;
const ISSUE_WIDTH = 110;
const VIEW_ERROR_PREFIX = "Error from view:";
// Service workers are blocked so a stale build is never served, which makes initServiceWorker read a missing registration
const BLOCKED_SW_ERROR = "reading 'waiting'";
const MIME: Record<string, string> = {
	".css": "text/css",
	".html": "text/html",
	".js": "text/javascript",
	".json": "application/json",
	".svg": "image/svg+xml",
	".webmanifest": "application/manifest+json",
};

type Finding = { route: string; issues: string[] };
type Sink = { current: string[] };
type Visit = {
	route: string;
	sink: string[];
	structural: string[];
	unavailable: boolean;
};
type Run = { findings: Finding[]; unavailable: string[] };
type Result = { routes: string[]; skipped: string[]; run: Run };

const flag = (name: string) => {
	const index = process.argv.indexOf(name);
	return index === -1 ? undefined : process.argv[index + 1];
};

const serveBuild = (port: number) =>
	new Promise<http.Server>((resolve) => {
		const server = http.createServer((req, res) => {
			const file = path.join(BUILD_DIR, new URL(req.url!, "http://x").pathname);
			const served =
				file.startsWith(BUILD_DIR) &&
				fs.existsSync(file) &&
				fs.statSync(file).isFile()
					? file
					: path.join(BUILD_DIR, "index.html");
			res.writeHead(200, {
				"Content-Type":
					MIME[path.extname(served)] ?? "application/octet-stream",
			});
			fs.createReadStream(served).pipe(res);
		});
		server.listen(port, "127.0.0.1", () => resolve(server));
	});

const createLeague = async (page: Page, base: string) => {
	await page.goto(`${base}/new_league`);
	await page.getByRole("button", { name: /Create league/ }).click();
	await page.waitForURL(/\/l\/\d+/, { timeout: LEAGUE_TIMEOUT_MS });
	return /\/l\/(\d+)/.exec(page.url())![1]!;
};

const waitForCollege = async (page: Page, lid: string) => {
	const deadline = Date.now() + COLLEGE_WAIT_MS;
	let ids: Ids = await readLeagueIds(page, lid);
	while (ids.abbrev === undefined && Date.now() < deadline) {
		await page.waitForTimeout(POLL_MS);
		ids = await readLeagueIds(page, lid);
	}
	if (ids.abbrev === undefined) {
		throw new Error(
			`college teams were not generated within ${COLLEGE_WAIT_MS / 1000}s`,
		);
	}
	return ids;
};

const firstLine = (text: string) => text.split("\n")[0]!.slice(0, ISSUE_WIDTH);

const attachListeners = (page: Page, base: string, sink: Sink) => {
	const onConsole = (message: ConsoleMessage) => {
		const own = message.location().url.startsWith(base);
		if (
			message.type() === "error" &&
			own &&
			message.text() !== VIEW_ERROR_PREFIX
		) {
			sink.current.push(`console: ${firstLine(message.text())}`);
		}
	};
	page.on("console", onConsole);
	page.on("worker", (worker) => worker.on("console", onConsole));
	page.on("pageerror", (error) => {
		if (!error.message.includes(BLOCKED_SW_ERROR)) {
			sink.current.push(`pageerror: ${firstLine(error.message)}`);
		}
	});
};

const inspectMain = (page: Page) =>
	page.evaluate(() => {
		const main = document.querySelector<HTMLElement>(
			"main#actual-actual-content",
		);
		if (!main) {
			return undefined;
		}
		const text = main.innerText.trim();
		return {
			empty: text.length === 0 && !main.querySelector("svg,canvas,img,table"),
			boundary:
				!!main.querySelector(":scope > p + pre") ||
				[...main.querySelectorAll("span.text-danger")].some(
					(e) => e.textContent === "Error:",
				),
			unavailable: text.includes("Not available"),
		};
	});

const hasSettled = () => {
	const main = document.querySelector<HTMLElement>(
		"main#actual-actual-content",
	);
	return (
		!!main &&
		!main.querySelector(".ds-loading-bar") &&
		main.innerText.trim().length > 0
	);
};

const structuralIssues = (
	settled: boolean,
	main: Awaited<ReturnType<typeof inspectMain>>,
): string[] => [
	...(settled ? [] : ["never finished loading"]),
	...(main ? [] : ["no main content element"]),
	...(main?.empty ? ["empty content"] : []),
	...(main?.boundary ? ["error boundary"] : []),
];

// The worker keeps the network busy, so network idle never arrives and only costs its timeout; a short grace after the screen settles catches effect errors
const settleAfter = (page: Page) => page.waitForTimeout(EFFECT_GRACE_MS);

const waitUntilSettled = (page: Page): Promise<boolean> =>
	page
		.waitForFunction(hasSettled, undefined, { timeout: SETTLE_TIMEOUT_MS })
		.then(
			() => true,
			() => false,
		);

const visit = async (
	page: Page,
	base: string,
	route: string,
	sink: Sink,
): Promise<Visit> => {
	const routeSink: string[] = [];
	sink.current = routeSink;
	await page.goto(base + route);
	const settled = await waitUntilSettled(page);
	await settleAfter(page);
	const main = await inspectMain(page);
	const structural = structuralIssues(settled, main);
	return {
		route,
		sink: routeSink,
		structural,
		unavailable: main?.unavailable ?? false,
	};
};

const summarize = (visits: Visit[]): Run => ({
	findings: visits
		.map((v) => ({
			route: v.route,
			issues: [...new Set([...v.sink, ...v.structural])],
		}))
		.filter((f) => f.issues.length > 0),
	unavailable: visits.filter((v) => v.unavailable).map((v) => v.route),
});

const runRoutes = async (page: Page, base: string, routes: string[]) => {
	const sink: Sink = { current: [] };
	attachListeners(page, base, sink);
	const visits: Visit[] = [];
	for (const route of routes) {
		visits.push(await visit(page, base, route, sink));
	}
	await settleAfter(page);
	return summarize(visits);
};

const isKnownFailure = (f: Finding) =>
	knownFailures.some((known) =>
		f.route.replace(/^\/l\/\d+/, "/l/:lid").startsWith(known),
	);

const printReport = (result: Result, seconds: number) => {
	const { routes, skipped, run } = result;
	const failed = run.findings.filter((f) => !isKnownFailure(f));
	console.log(
		`visited ${routes.length}, skipped ${skipped.length}, "Not available" ${run.unavailable.length}, known failures ${run.findings.length - failed.length}, NEW FAILURES ${failed.length}, ${seconds.toFixed(0)}s`,
	);
	skipped.forEach((line) => console.log(`skip  ${line}`));
	run.unavailable.forEach((route) => console.log(`n/a   ${route}`));
	failed.forEach((f) =>
		console.log(`FAIL  ${f.route.padEnd(ROUTE_WIDTH)} ${f.issues.join(" | ")}`),
	);
	return failed.length;
};

const buildApp = () =>
	execFileSync("node", ["tools/build/cli.ts"], {
		stdio: "pipe",
	});

const openContext = async (base: string) => {
	fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
	const context = await chromium.launchPersistentContext(PROFILE_DIR, {
		serviceWorkers: "block",
	});
	await context.route(
		(url) => url.origin !== base,
		(route) => route.abort(),
	);
	return context;
};

const smoke = async (
	context: BrowserContext,
	base: string,
	only: string | undefined,
): Promise<Result> => {
	const page = context.pages()[0] ?? (await context.newPage());
	const ids = await waitForCollege(page, await createLeague(page, base));
	const { visit: routes, skipped } = planRoutes(ids, only);
	return { routes, skipped, run: await runRoutes(page, base, routes) };
};

const main = async (): Promise<number> => {
	const started = Date.now();
	const port = Number(flag("--port") ?? DEFAULT_PORT);
	const base = `http://127.0.0.1:${port}`;
	buildApp();
	const server = await serveBuild(port);
	let context: BrowserContext | undefined;
	try {
		context = await openContext(base);
		const result = await smoke(context, base, flag("--only"));
		const failures = printReport(result, (Date.now() - started) / 1000);
		if (result.routes.length === 0) {
			console.error("FAIL  no routes were visited");
		}
		return failures > 0 || result.routes.length === 0 ? 1 : 0;
	} finally {
		await context?.close();
		server.close();
	}
};

const describeFailure = (error: unknown): string => {
	const message = error instanceof Error ? error.message : String(error);
	const timedOut = error instanceof Error && error.name === "TimeoutError";
	return `smoke aborted${timedOut ? " on a timeout" : ""}: ${firstLine(message)}`;
};

const exitCode = await main().catch((error: unknown) => {
	console.error(describeFailure(error));
	return 1;
});
process.exit(exitCode);
