import {
	GRID_COLOR,
	MUTED_COLOR,
	TEXT_COLOR,
	escapeHtml,
	renderChart,
} from "./chart.ts";
import type { Comparisons } from "./compare.ts";
import {
	dispersionCharts,
	stabilityChart,
	summaryCharts,
} from "./reportCharts.ts";
import { renderFourthDown } from "./reportFourth.ts";
import { SUMMARY_IDS } from "./reportShared.ts";
import {
	renderCounts,
	renderDispersionTable,
	renderRatingLinks,
	renderSimOnly,
	renderStabilityTable,
	renderSummaryTable,
} from "./reportTables.ts";
import { describeThresholds } from "./status.ts";
import type { RatingLink, SimOnlyRow, Targets } from "./types.ts";

export { renderTextReport } from "./reportText.ts";

export type ReportInput = {
	comparisons: Comparisons;
	simGames: number;
	targets: Targets;
	ratingLinks: readonly RatingLink[];
	simOnly: readonly SimOnlyRow[];
};

const STYLE = `
body { margin: 0; background: #f6f7f9; color: ${TEXT_COLOR}; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 920px; margin: 0 auto; padding: 32px 20px 64px; }
h1 { font-size: 26px; margin: 0 0 4px; }
h2 { font-size: 19px; margin: 16px 0 12px; }
h3 { font-size: 15px; margin: 28px 0 8px; }
p, li { color: ${MUTED_COLOR}; }
section { background: #ffffff; border: 1px solid ${GRID_COLOR}; border-radius: 8px; padding: 8px 20px 20px; margin-top: 24px; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: 7px 10px; border-bottom: 1px solid #edf0f3; text-align: left; }
th { font-size: 13px; color: ${MUTED_COLOR}; font-weight: 600; }
.num { text-align: right; }
.chip { display: inline-block; min-width: 44px; padding: 1px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; text-align: center; }
.ok { background: #dff3e6; color: #17653a; }
.warn { background: #fff0cc; color: #7a5200; }
.off { background: #fbdedb; color: #9b2220; }
.na { background: #e8ebef; color: ${MUTED_COLOR}; }
td.cell { text-align: center; font-size: 13px; }
td.cell small { display: block; color: ${MUTED_COLOR}; font-size: 11px; }
figure { margin: 24px 0 0; }
figcaption { font-weight: 600; margin-bottom: 4px; }
svg { width: 100%; height: auto; display: block; }
`;

const noteItems = ({ targets, simGames }: ReportInput) => [
	`The simulation sample is ${simGames} games. The NFL sample is ${targets.sample.games} regular season games from ${targets.seasons.join(", ")} (${targets.sample.scrimmagePlays} scrimmage plays and ${targets.sample.fourthDowns} fourth down plays).`,
	"Scrimmage plays exclude kneels, spikes, two-point tries and plays nullified by an accepted penalty. A scramble counts as a dropback. A nullified snap is an accepted penalty that erases the play (nflverse no_play rows with a down, other than special teams, and simulated plays with an accepted penalty that is not tacked on to the play), and its share is shown as its own row so the two sides can be compared. Penalties that leave the play standing keep their play on both sides.",
	"An aborted dropback is a dropback where the QB fumbles before throwing and the simulation records no sack. On the NFL side it is a sack play with a fumble, and sacks exclude those plays. The combined row is independent of that split.",
	"Pass depth is air yards on both sides: the simulation logs the intended air yards of every attempt and the NFL side uses air_yards.",
	"Every simulated game draws a random pair from a 32 team league, and the league is regenerated every 816 games. Player seasons are a team's 17 game blocks within one league (players tracked by player id), against NFL regular seasons by player id. Between blocks every simulated player ages one season with the game's own development, but there is no draft, free agency or retirement, so rosters stay more stable than in the NFL.",
	"Intervals are 95% (1.96 standard errors). Rates and averages over plays and team games use a cluster-robust standard error with one cluster per team (a team in one simulated league, or a team in one NFL season), because a team's plays share its roster. Standard deviations use sd / sqrt(2(n - 1)), correlations the Fisher z interval (z = atanh r, standard error 1 / sqrt(n - 3), mapped back with tanh). Player-seasons of the same team share a roster, so these intervals are narrower than the true uncertainty, and shares of games and fourth down plays the plain binomial error.",
	"Passing yards per team game sum the yards of pass plays (sacks excluded), rushing yards sum designed carries and scrambles. Points per team game and margins come from final scores.",
	"Receiver catch rate uses targets with a named receiver, so NFL throwaways are not counted as targets.",
	describeThresholds(),
];

const renderNotes = (input: ReportInput) =>
	`<ul>\n${noteItems(input)
		.map((n) => `<li>${escapeHtml(n)}</li>`)
		.join("\n")}\n</ul>`;

const renderSection = (title: string, body: string) =>
	`<section>\n<h2>${title}</h2>\n${body}\n</section>`;

const renderPlayerSections = ({
	comparisons,
	ratingLinks,
	simOnly,
}: ReportInput) => [
	renderSection("Simulation only", renderSimOnly(simOnly)),
	renderSection(
		"Player dispersion",
		[
			"<p>Spread between qualified player-seasons. The status compares the standard deviation. Rates are in percent.</p>",
			renderDispersionTable(comparisons.dispersion),
			...dispersionCharts(comparisons).map(renderChart),
		].join("\n"),
	),
	renderSection(
		"Signal",
		[
			"<p>Correlation of the same player's stat between consecutive seasons (NFL) or consecutive 17 game blocks (simulation). Simulated players age one season between blocks, and the interval counts distinct players, not pairs.</p>",
			renderStabilityTable(comparisons.stability),
			renderChart(stabilityChart(comparisons.stability)),
			"<h3>Rating link in the simulation</h3>",
			renderRatingLinks(ratingLinks),
		].join("\n"),
	),
];

const summarySection = (comparisons: Comparisons) => {
	const statuses = comparisons.scalars
		.filter((c) => SUMMARY_IDS.has(c.metric.id))
		.map((c) => c.status);
	const counts = `<p>${renderCounts(statuses)}</p>`;
	return renderSection(
		"Summary",
		`${counts}\n${renderSummaryTable(comparisons.scalars)}`,
	);
};

const renderPage = (body: string) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FNE calibration report</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>FNE calibration report</h1>
<p>How far the game simulation is from NFL play-by-play data.</p>
${body}
</main>
</body>
</html>
`;

export const renderReport = (input: ReportInput): string => {
	const { comparisons } = input;
	const charts = summaryCharts(comparisons).map(renderChart).join("\n");
	return renderPage(
		[
			summarySection(comparisons),
			renderSection("Charts", charts),
			...renderPlayerSections(input),
			renderSection("Fourth down", renderFourthDown(comparisons)),
			renderSection("Notes", renderNotes(input)),
		].join("\n"),
	);
};
