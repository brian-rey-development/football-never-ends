/* global document, HTMLElement -- these run inside the page through page.evaluate */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import { readLeagueIds, type Ids } from "./leagueIds.ts";

export const BUILD_DIR = path.resolve("build");
const SETTLE_TIMEOUT_MS = 20_000;
const EFFECT_GRACE_MS = 300;
const LEAGUE_TIMEOUT_MS = 120_000;
const COLLEGE_WAIT_MS = 30_000;
const POLL_MS = 1000;
const MIME: Record<string, string> = {
	".css": "text/css",
	".html": "text/html",
	".js": "text/javascript",
	".json": "application/json",
	".svg": "image/svg+xml",
	".webmanifest": "application/manifest+json",
};

export const flag = (name: string) => {
	const index = process.argv.indexOf(name);
	return index === -1 ? undefined : process.argv[index + 1];
};

export const hasFlag = (name: string) => process.argv.includes(name);

export const serveBuild = (port: number) =>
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

type ContextOptions = {
	profileDir: string;
	keepProfile?: boolean;
	viewport?: { width: number; height: number };
};

// Service workers are blocked so a stale build is never served, and every request off the local server is aborted
export const openContext = async (
	base: string,
	{ profileDir, keepProfile, viewport }: ContextOptions,
) => {
	if (!keepProfile) {
		fs.rmSync(profileDir, { recursive: true, force: true });
	}
	const context = await chromium.launchPersistentContext(profileDir, {
		serviceWorkers: "block",
		viewport,
	});
	await context.route(
		(url) => url.origin !== base,
		(route) => route.abort(),
	);
	return context;
};

export const firstPage = async (context: BrowserContext) =>
	context.pages()[0] ?? (await context.newPage());

export const createLeague = async (page: Page, base: string) => {
	await page.goto(`${base}/new_league`);
	await page.getByRole("button", { name: /Create league/ }).click();
	await page.waitForURL(/\/l\/\d+/, { timeout: LEAGUE_TIMEOUT_MS });
	return /\/l\/(\d+)/.exec(page.url())![1]!;
};

export const waitForCollege = async (page: Page, lid: string) => {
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

// The worker keeps the network busy, so network idle never arrives and only costs its timeout; a short grace after the screen settles catches effect errors
export const settleAfter = (page: Page) => page.waitForTimeout(EFFECT_GRACE_MS);

export const waitUntilSettled = (page: Page): Promise<boolean> =>
	page
		.waitForFunction(hasSettled, undefined, { timeout: SETTLE_TIMEOUT_MS })
		.then(
			() => true,
			() => false,
		);
