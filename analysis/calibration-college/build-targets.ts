// Downloads the public draft tables and college play-by-play into .cache/ and writes targets.json.
// Cached files are never refreshed on their own: delete .cache/ to download again.
import { writeFile } from "node:fs/promises";
import {
	STYLE_COLUMNS,
	styleCollector,
	toStylePlay,
	type StyleTargets,
} from "./collegeStyle.ts";
import { draftTargets, type Pick, type Rookie } from "./draftTargets.ts";
import { BIRTH_COLUMNS, PICK_COLUMNS, birthYears, toPick } from "./picks.ts";
import {
	COLLEGE_SEASONS,
	DRAFT_SEASONS,
	OUTCOME_SEASONS,
	PRIOR_DECADE,
	ensureCached,
	readRows,
	sourceUrl,
	type SourceName,
} from "./sources.ts";
import type { Targets } from "./targets.ts";
import { unknownSchools } from "./topTier.ts";

const OUTPUT = new URL("./targets.json", import.meta.url);
const ROOKIE_COLUMNS = ["rookie_season", "draft_round"] as const;
const NFL_SOURCES: SourceName[] = ["draft_picks", "players"];

const collegeSource = (season: number): SourceName => `college_pbp_${season}`;

const readPicks = async () => {
	const births = await birthYears(readRows("players", BIRTH_COLUMNS));
	const picks: Pick[] = [];
	for await (const r of readRows("draft_picks", PICK_COLUMNS)) {
		picks.push(toPick(r, births));
	}
	return picks;
};

const readRookies = async () => {
	const rookies: Rookie[] = [];
	for await (const r of readRows("players", ROOKIE_COLUMNS)) {
		const rookieSeason = r.number("rookie_season");
		if (rookieSeason !== undefined) {
			rookies.push({
				rookieSeason,
				drafted: r.number("draft_round") !== undefined,
			});
		}
	}
	return rookies;
};

const assertKnownSchools = (picks: readonly Pick[]) => {
	const counts = new Map<string, number>();
	for (const p of picks.filter((p) => p.season >= PRIOR_DECADE.first)) {
		counts.set(p.college, (counts.get(p.college) ?? 0) + 1);
	}
	const unknown = unknownSchools(counts);
	if (unknown.length > 0) {
		throw new Error(
			`Schools with many picks are in neither list of topTier.ts: ${unknown.join(", ")}`,
		);
	}
};

type Collector = ReturnType<typeof styleCollector>;

const readSeason = async (season: number, pooled: Collector) => {
	const single = styleCollector();
	for await (const r of readRows(collegeSource(season), STYLE_COLUMNS)) {
		const play = toStylePlay(r);
		single.add(play);
		pooled.add({
			...play,
			offense: `${season}|${play.offense}`,
			defense: `${season}|${play.defense}`,
		});
	}
	return single.result();
};

const readStyle = async () => {
	const pooled = styleCollector();
	const styleBySeason: Record<string, StyleTargets> = {};
	for (const season of COLLEGE_SEASONS) {
		styleBySeason[String(season)] = await readSeason(season, pooled);
	}
	return { style: pooled.result(), styleBySeason };
};

const main = async () => {
	const sources = [...NFL_SOURCES, ...COLLEGE_SEASONS.map(collegeSource)];
	for (const name of sources) {
		await ensureCached(name);
	}
	const picks = await readPicks();
	assertKnownSchools(picks);
	const targets: Targets = {
		seasons: {
			draft: DRAFT_SEASONS,
			outcome: OUTCOME_SEASONS,
			prior: PRIOR_DECADE,
			college: [...COLLEGE_SEASONS],
		},
		sources: sources.map(sourceUrl),
		draft: draftTargets(picks, await readRookies()),
		...(await readStyle()),
	};
	await writeFile(OUTPUT, `${JSON.stringify(targets, null, "\t")}\n`);
	console.log(`Wrote ${OUTPUT.pathname}`);
};

await main();
