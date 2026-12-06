# @fne/ui

`@fne/ui` is the design system of FNE, made of presentational React components, chart marks and the design tokens they share, and every component renders only its props. Nothing here reads the worker, the router or app state, so a screen in `src/ui/views` loads its data from the worker and hands it down, and the same component looks the same on every screen.

## Design rules

These rules come from the user's reviews of past screens, and every component and screen follows them. The pattern that puts the components together into a screen is under Screens in `ARCHITECTURE.md`.

- The look is a sober front-office workstation with the editorial sense of a sports publication, close to the dense live-sports apps. One typeface in three weights with tabular numerals, neutral surfaces with one team accent, thin separators instead of boxes, a radius of 3 to 6 px, and shadows only on menus and dialogs. Compact rows win over cards, icons appear only for actions and meaningful states, and badges only for exceptional conditions.
- Color never carries meaning alone, so a signal in color repeats what its words already say.
- Some things read as generated filler and are never built, namely tinted square chips with icons in panel headers, colored badges everywhere, a card inside a card (any tinted or sunken box, band or footer inside a panel), cute section titles, gradient heroes with KPI tiles, colored insight boxes, and verdict prose that interprets the game for the player.
- A screen never shows what the user's organization could not know, such as another team's ratings or interest.
- Header facts are labeled pairs, such as "College USC" and "Drafted 2024 round 1", made with `Pairs` and never joined by dots.
- Actions live where they act. On a full page each action sits beside the content it changes, with no "more" menu. On a sheet or card, one primary action and at most one or two toggles sit in the header, and the rest go into a `Menu` with the destructive one last.
- Content inside a `Panel` starts at the same left edge as the panel's title. Rows whose tint means something, such as selected or live, bleed with `--row-bleed`, and plain list rows mark hover with the text color only.
- Every number and mark is named. Two numbers in a row get column names, a bar sits under the name of what it measures, every chart axis has a title, a key says whose data a mark is, and one cell holds one scale.
- A list past about 50 rows paginates with `usePages` and the pager, never with a scroller inside the page.
- Hidden scores, such as prestige, show as 1 to 5 stars with a rank and never as a decimal. Percentiles use the one `PercentileTrack`, red for poor through green for great.
- A page that compares two teams does it in one surface, with one panel per question, both teams side by side at equal width, marked with their logos, and saying whether the values are from that time or current.
- Words are plain, such as "Notes", "Watchlist" and "Your tasks", with no jargon a screen has to explain, and labels that are unclear get written out while labels that do not matter get dropped. All copy lives in `src/ui/copy.json` and follows `docs/ux-writing.md`.

## Entry and folders

The package has one entry, `@fne/ui` (`src/index.ts`), which exports the components and the host setters. Each component keeps its styles beside it as an SCSS partial, as `_panel.scss` sits next to `Panel.tsx`.

| Folder      | Holds                                                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout/`   | `Page` and the grid in `Layout.tsx`, `Panel`, `Dialog`, `PageHeader`, `PageLoading`                                                          |
| `text/`     | `Text` and its tones, `Icon`, `Tip`, `Pairs`, `VisuallyHidden`, `Toast`, empty and tag feedback, value formatters                            |
| `controls/` | Buttons, fields and `Checkbox` in `Controls.tsx`, `Menu`, `Tabs`, `Pages` (the pager), `FilterBar`, `CountStrip`                             |
| `data/`     | `Table`, `StatLine`, bars, ranked lists, percentile bars, tier and grade marks, timelines                                                    |
| `charts/`   | The chart frame and axes, lines, columns, scatter, histogram, heatmap and the other marks, with the math of each in a tested `*Math.ts` file |
| `identity/` | `TeamMark`, `EntityHeader`, `Scoreboard`, `ScoreboardRow`, `Pregame`, `Bracket`                                                              |

`src/tokens.scss` holds the design tokens, such as `--canvas`, `--surface`, `--ink` and `--line`, for both themes from one set of role names. `src/index.scss` lists the partials in cascade order, and `public/css/light.scss` imports it once, with `public/css/dark.scss` reaching it through `light.scss`. A new partial goes into that list where its rules must win or lose against their neighbours, since two rules of equal weight are settled by the one that comes last. The app's own screen styles stay in `public/css/` and use the same tokens.

## What the app provides

The package never imports app code, so `src/ui` hands it three things once, before the first render.

| Setter                  | Called in          | Provides                                                                                    |
| ----------------------- | ------------------ | ------------------------------------------------------------------------------------------- |
| `configureUiStrings`    | `src/ui/copy.ts`   | Every word a component prints (`UiStrings` in `src/host.ts`), taken from `src/ui/copy.json` |
| `configureUiNavigation` | `src/ui/index.tsx` | How a clickable chart point or link opens a page inside the app                             |
| `configureUiGuards`     | `src/ui/index.tsx` | Whether the development checks for layout mistakes, such as a card inside a card, throw     |

## Imports

The package imports `@fne/kernel` and its React and charting libraries, never another workspace package and never `src/`, which the `leaf-imports-beyond-kernel` and `package-imports-app` rules in `.dependency-cruiser.cjs` enforce. The inline copy rule in `eslint.config.js` also applies here, so a label, title or tip written as a literal fails lint.

## Example

```tsx
import { Panel, Table, type Column } from "@fne/ui";
import { copy } from "../../copy.ts";

type Row = { pid: number; name: string; yards: number };

const columns: Column<Row>[] = [
	{
		key: "name",
		label: copy.leaders.player,
		fill: true,
		cell: (row) => row.name,
	},
	{
		key: "yards",
		label: copy.leaders.yards,
		align: "right",
		cell: (row) => row.yards,
	},
];

export const Leaders = ({ rows }: { rows: Row[] }) => (
	<Panel title={copy.leaders.title}>
		<Table columns={columns} rows={rows} rowKey={(row) => row.pid} />
	</Panel>
);
```

The example lives in a screen under `src/ui/views/`, and its labels come from the app's copy catalog, so the package itself never holds a word of screen text. The `copy.leaders` keys stand for whatever entries the screen adds to `src/ui/copy.json`.

## Tests

The chart math has `*.test.ts` files that run in the `packages` project of `vitest.config.ts`, and `src/ui.test.browser.tsx` renders the components in headless Chromium in the `browser` project. The `/design` route, which exists only in development builds, shows every component in one catalog, and its Screen tab shows the screen pattern with fixture data.
