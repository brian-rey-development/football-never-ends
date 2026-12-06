/* global document, HTMLElement -- these run inside the page through page.evaluate */
import { execFileSync } from "node:child_process";
import path from "node:path";
import type { BrowserContext, ConsoleMessage, Page } from "playwright";
import knownFailures from "./known-failures.json" with { type: "json" };
import { planRoutes } from "./leagueIds.ts";
import {
	createLeague,
	firstPage,
	flag,
	openContext,
	serveBuild,
	settleAfter,
	waitForCollege,
	waitUntilSettled,
} from "./browser.ts";

const PROFILE_DIR = path.resolve("tools/smoke/.profile");
const DEFAULT_PORT = 3100;
const ROUTE_WIDTH = 48;
const ISSUE_WIDTH = 110;
const VIEW_ERROR_PREFIX = "Error from view:";
// Service workers are blocked so a stale build is never served, which makes initServiceWorker read a missing registration
const BLOCKED_SW_ERROR = "reading 'waiting'";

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

const structuralIssues = (
	settled: boolean,
	main: Awaited<ReturnType<typeof inspectMain>>,
): string[] => [
	...(settled ? [] : ["never finished loading"]),
	...(main ? [] : ["no main content element"]),
	...(main?.empty ? ["empty content"] : []),
	...(main?.boundary ? ["error boundary"] : []),
];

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

const smoke = async (
	context: BrowserContext,
	base: string,
	only: string | undefined,
): Promise<Result> => {
	const page = await firstPage(context);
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
		context = await openContext(base, { profileDir: PROFILE_DIR });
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
