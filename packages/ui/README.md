# @fne/ui

`@fne/ui` is the design system of FNE, made of presentational React components, chart marks and the design tokens they share, and every component renders only its props. Nothing here reads the worker, the router or app state, so a screen in `src/ui/views` loads its data from the worker and hands it down, and the same component looks the same on every screen.

## Design rules

The rules every component and screen follows live in [`docs/design.md`](../../docs/design.md), which folds in the rules this section used to hold. It covers the principles, the six archetype layouts exported here, interaction placement, the table standards, uncertainty and metric context, and the visual identity, whose type, spacing, radius and colour scales are the tokens in `src/tokens.scss`. `tools/lib/styleLint.test.ts` counts the raw values that remain outside them so the count only goes down.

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
