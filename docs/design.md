# Design

Every FNE screen is designed around a decision the general manager has to make, because a management game is played through decisions and a screen that only lists database rows leaves the player to work out what matters. This document is the one standard for how screens present information, structure decisions and place interactions, and it is mandatory for every view. It folds in the older rules of `packages/ui/README.md` and the review notes that came before it, so when a rule here and an older note disagree, this document wins, and the conflicts it settled are listed at the end. The components it names live in `@fne/ui` and are shown with fixture data at `/design` in a development build, where the Archetypes tab holds one reference screen per archetype. `docs/glossary.md` holds the official terms and `docs/ux-writing.md` the writing rules, and `docs/screens.md` gives every route its archetype and its decision.

## Principles

**Design around decisions, not data.** Before a screen is built, its author answers five questions in one sentence, and that sentence goes on the screen's row in `docs/screens.md`. What does the user want to understand, what do they need to decide, what information conditions that decision, what actions can they take, and what consequences should they know before taking them? A contracts screen that lists player and salary is data-oriented, while one that opens with projected 2027 cap space of $18.4M, five expiring starters and $12M of possible savings, followed by the action that starts the offseason plan, is decision-oriented. The detailed table stays on the page, below the context that tells the player why to read it.

**Density without clutter.** A sports simulator needs a lot of information on screen at once, so landing-page and mobile conventions such as big cards, generous padding and one fact per tile would ruin the desktop experience. Items that share attributes and need comparing go in a table, and a card is used only when its content stands on its own. Eight players in one dense table with Player, POS and OVR columns beat three large cards that each say "Overall rating 88", because the eye compares down a column far faster than across cards.

**Progressive disclosure.** The player can reach enormous depth without processing it all at once, because depth comes in four levels. An overview shows the situation, such as roster strength, injuries and cap space. A workspace or explorer is where the player investigates and compares. A side sheet inspects one entity quickly without leaving the workspace. A full page, such as the player profile, holds the complete record once that entity becomes the object of investigation.

**Context preservation.** The user never loses the state of their work unnecessarily. Someone evaluating 40 prospects who opens one, reads his history and comes back finds the same filters, sort, page, selection and scroll position, because `useViewState` keeps them per route and `Table`, `FilterBar` state, `usePages` and the archetype layouts use it by default. This matters most on scouting, stats, free agency, contracts and negotiations, where rebuilding a filtered list costs the player their train of thought.

**Consistency over novelty.** Once the player learns how a table, a filter, a player profile or a season selector works, that knowledge transfers to every other screen, so the innovation belongs in the simulation and the decision tools, never in a new interaction invented for one screen. A screen that needs something the system lacks adds it to `@fne/ui` with a `/design` entry, so the next screen inherits it instead of copying it.

## The six archetypes

Practically every screen in the game is one of six archetypes, so no screen is designed from scratch, and a screen's archetype follows from its job, never from the shape of its data. Each archetype has a layout in `@fne/ui` that renders the compact `PageHeader`, keeps scroll position per route and sets the page structure, and a screen renders exactly one of them. The lint rule `fne-design/one-archetype` enforces that, with the screens not yet moved listed in `tools/design-allowlist.json`.

| Archetype      | Job                                  | Layout               | Anatomy                                                                                                               | Screens (count in `docs/screens.md`)                            |
| -------------- | ------------------------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Overview       | Understand a domain                  | `OverviewLayout`     | Header, a row of three or four `Metric`s with context, then a wide panel beside a narrow one                          | Office, College, Team finances, Staff, Schedule, Playoffs (11)  |
| Explorer       | Find and compare many entities       | `ExplorerLayout`     | Header, a filter strip, then one full-width table panel with its pager                                                | Roster, Free agents, Standings, Player stats, Transactions (54) |
| Workspace      | Do continuous work                   | `WorkspaceLayout`    | Header, a compact strip, then two panes that fill the viewport and scroll on their own, the primary one wider         | Draft room, Trade, Depth chart, Trading block, Draft (6)        |
| Entity profile | Understand one player, coach or team | `ProfileLayout`      | `EntityHeader` identity band with tabs, then a narrow panel of who and what beside a wide panel of how well           | Player, Coach, College program, Team history, Game log (13)     |
| Analytics      | Follow a trend or distribution       | `AnalyticsLayout`    | Header, the controls that pick the measure, the chart across the full width, then the table of the same numbers       | Team graphs, Player graphs, League stats, Draft history (14)    |
| Decision flow  | Make one decision, step by step      | `DecisionFlowLayout` | Header, one centered panel with optional steps, the consequence before the action, the primary action at bottom right | New league, Contract offer, Settings, Customize player (25)     |

The overview answers "how are we doing and what needs my attention", so its figures carry their rank and their distance from the league average, and its narrow panel holds what needs an answer today. The explorer answers "which of these", so it is a table first, with filters that persist and a side sheet for a quick look at a row. The workspace is for work that takes minutes rather than seconds, such as building a board, so neither pane sets the page height, and a long list inside a pane paginates rather than stretching the page. The profile answers "who is this and how good is he", so identity comes first and the team colour appears there and nowhere else. Analytics pages exist only when change over time or a distribution is the question, and the table under the chart lets the player read exact values the chart only suggests. A decision flow shows what a choice costs before the button that makes it, and its primary action is the last thing in reading order, at the bottom right of the panel.

A screen that seems to need two archetypes is usually two screens or one archetype with tabs. College, for example, is an overview whose tabs open explorers, and the Game log route is an explorer without a game id and a profile with one.

## Interaction placement

Each interaction happens in the place that matches its weight, so the player always knows what a click will open.

| Place      | When                                          | Examples                                         | Component                  |
| ---------- | --------------------------------------------- | ------------------------------------------------ | -------------------------- |
| Inline     | Small, reversible changes                     | Assign a tier, add a tag, change the depth chart | Row controls, `InlineName` |
| Popover    | A quick choice or a piece of context          | Filters, column settings, a rating explained     | `Popover`, `Tip`, `Menu`   |
| Side sheet | Inspecting something without leaving the view | Prospect details, contract preview               | `SideSheet`                |
| Modal      | A discrete decision that needs full attention | Confirm a release, submit a trade                | `Dialog`                   |
| Full page  | Investigation or complex management           | Player profile, negotiation, analytics           | One of the six layouts     |

The side sheet is non-modal. It is 420 px wide (the `--sheet-width` token, inside the 400 to 440 px the concept allows) and as tall as the viewport, it has no overlay, so the board behind it stays readable and clickable, and its content follows the selection without closing and reopening. On a screen 1200 px or wider the page gives up the sheet's width while it is open, so no table column hides under it, and the sheet and every dialog wear the team accent of the page that opened them, read through `usePageAccent`, although they render in a portal outside it. Escape closes it and focus returns to the row that opened it, through `returnFocus`, and the view behind keeps its filters, scroll and selection because nothing behind it unmounts. In a sheet the football information comes first and the management controls after it, and when those controls save as they change, the close button is the only way out, so the sheet has no Done button.

Actions live where they act. On a full page each action sits beside the content it changes, in its panel's `actions`, with no "more" menu, and the team and season selectors come first in the header's actions. On a sheet or card, one primary action and at most one or two toggles sit in the header and the rest go into a `Menu`, with the destructive one last, except for a sheet whose controls autosave, where a single destructive action such as Remove from board sits at the foot after everything it would destroy.

A table keeps three interactions apart, because a player who means to look must never act by accident. Selection is a checkbox in its own first column and marks the row with `aria-selected`. Inspection is a click on the row, which opens the side sheet and marks the row with `aria-current` and an accent edge. A row action is a quiet button in the last column, which never opens the sheet and is never a primary, since a list of ten leagues with a filled Play on each row would give the page ten primary actions. The lint rule `fne-design/quiet-row-action` fails on a primary inside a column's `cell` or anywhere in a `columns.tsx`.

## Friction by consequence

Friction is proportional to how important an action is and how hard it is to reverse, because a confirmation on every trivial action trains the player to click through them, and no confirmation on an irreversible one breeds costly mistakes.

| Action                 | Behaviour                                               | How                                        |
| ---------------------- | ------------------------------------------------------- | ------------------------------------------ |
| Change a filter        | Immediate                                               | Filter controls, kept by `useViewState`    |
| Assign a tier          | Autosave, with discreet feedback                        | Inline control                             |
| Add a prospect         | Immediate, with undo                                    | `UndoToast`                                |
| Remove a prospect      | Undo, or a confirmation when data such as notes is lost | `UndoToast`, or `Dialog`                   |
| Release a player       | Show the dead money and cap effect, then confirm        | `Dialog` titled "Release Jordan Williams?" |
| Accept a trade         | Review the terms, then confirm                          | Decision flow or `Dialog`                  |
| Advance the simulation | Warn about pending matters first                        | Play menu warnings                         |

An action that is unavailable says why. `Button`, `IconButton` and `TextButton` require a `reason` whenever they are `disabled`, by their TypeScript type, and show it in a tooltip linked through `aria-describedby`, while the button stays focusable with `aria-disabled` so a keyboard or screen reader user can reach the explanation. A reason can carry a fix, a link to the screen that resolves it, such as "Review cap flexibility". An action that is waiting on the worker uses `busy` instead, which needs no reason because the wait explains itself. The lint rule `fne-design/disabled-needs-reason` covers the buttons the type cannot, which are native buttons.

## The right visualization

A chart must justify its existence, so if three numbers say what a large chart says, the screen shows the three numbers. The need decides the form.

| Need                             | Form             | Component                              |
| -------------------------------- | ---------------- | -------------------------------------- |
| Know an exact value              | Numeric text     | `Metric`, `StatGrid`, `KeyValues`      |
| Compare several attributes       | Table            | `Table`                                |
| Compare magnitudes               | Horizontal bars  | `BarList` with `Meter`, `DivergingBar` |
| Understand change over time      | Line chart       | `Lines`, `Sparkline`                   |
| Analyze a distribution           | Histogram        | `Histogram`, `BoxPlot`, `DotPlot`      |
| Find relations between variables | Scatter plot     | `Scatter`                              |
| See how much of a limit is used  | Progress bar     | `Meter`, `ProgressBar`, `SplitBar`     |
| Understand events in order       | Timeline         | `Timeline`                             |
| Place a player among his peers   | Percentile track | `PercentileBars`                       |

Every number and mark is named. Two numbers in a row get column names, a bar sits under the name of what it measures, every chart axis has a title, a key says whose data each mark is, and one cell holds one scale. Hidden scores, such as program prestige, show as one to five stars with a rank and never as a decimal, because a decimal claims a precision the game does not want to expose.

## Uncertainty

Scouting estimates, development and projections are uncertain in the engine, so they are uncertain on screen, and a prospect never looks more known than the scouting department's information allows. An estimate is drawn with `RangeEstimate`, built on the same `RangeBar` every scouted range uses. It shows the band of what the scouts believe, the most likely value marked inside it and printed above it, the scale under it, the range in figures such as "Estimated range 64–84", rounded outward to the step, and the scouts' confidence such as "Moderate confidence". In a table row the same estimate is a `RangeBar` with its `likely` mark, a tier estimate such as Current role uses `TierTrack`, and a percentile among peers uses `PercentileBars`, so there are exactly three marks for uncertain and relative values and no screen adds a fourth.

## Metric context

An isolated number can be correct and useless at once, so a key figure carries its context. "Passing yards per game 248.4" becomes "248.4, 8th of 32 teams, +18.2 vs. league average", which `Metric` renders from a value, a `rank` and an `average`. The rank names its peer group, and the difference from the average takes the better or worse tone according to whether higher is good for that measure, so fewer points allowed reads green. Colour never carries meaning alone, so the sign and the words already say what the colour repeats.

## Table standards

Tables are central components of the game, never a fallback for content nobody designed. `Table` right-aligns numbers in tabular figures and left-aligns text, shows its sort with an arrow and `aria-sort` on the sorted head, keeps its header sticky under the top bar once a table passes 20 rows and fits its width, and paginates with `usePages` past about 50 rows, never with a scroller inside the page. Filters persist through `useViewState`, and so do sort and page. Configurable columns are an opt-in for the large tables whose volume of figures justifies them, through `useColumnChoice`, which keeps the first column, saves the choice per table and puts a Columns popover in the filter bar. A row whose tint means something, such as the user's own team or the selected row, bleeds with `--row-bleed`, and plain rows mark hover with the text colour only. An expiring contract or another state worth noticing is marked in its cell with the worse tone, never by tinting the whole row.

## Copy and the glossary

The words are natural, precise and consistent sports English, the voice of a front office rather than of a software product. Section names describe recognizable objects such as Roster needs or Draft capital, buttons describe concrete actions such as Make offer, and warnings explain consequences such as "Below his asking salary, so he is likely to turn it down and test free agency". Empty states name what is missing, such as "No prospects on your board", and errors say what failed, such as "Could not submit trade offer".

| Avoid                        | Prefer                       |
| ---------------------------- | ---------------------------- |
| Manage your football journey | Front office                 |
| Unlock player insights       | Scouting report              |
| Discover opportunities       | Available free agents        |
| Optimize your roster         | Roster needs                 |
| Player intelligence hub      | Player profile               |
| Contract health              | Contract outlook             |
| Strategic asset management   | Draft capital                |
| Something went wrong         | Could not submit trade offer |
| No data available            | No prospects on your board   |
| Are you sure?                | Release Jordan Williams?     |

One concept has one name everywhere, so `docs/glossary.md` defines Overall, Potential, Current role, Consensus rank, Cap hit, Dead money, Projected pick and every other term the game shows, with the synonyms each one replaces. `tools/lib/copyLint.test.ts` fails when a phrase from the Avoid column or a banned synonym appears in `src/ui/copy.json`. Words are plain, such as Notes, Watchlist and Your tasks, with no jargon a screen has to explain, and a label that is unclear gets written out while one that does not matter gets dropped. Header facts are labeled pairs, such as "College USC" and "Drafted 2024 round 1", made with `Pairs` and never joined by dots.

## Visual identity

FNE should look like one designed football game, a front-office workstation with the editorial sense of a sports publication, close to the dense live-sports apps and far from a generic dashboard. The identity comes from a few decisions applied everywhere, which is why each one is a token in `packages/ui/src/tokens.scss` and a check in `tools/lib/styleLint.test.ts`.

**Type.** Saira sets every word and figure in three weights, 400, 600 and 700, with tabular numerals wherever numbers line up. Archivo, condensed to 80% width and set in heavy italic, is the display face, and it appears only on page titles, entity names, scoreboards and headline figures, where it gives the game its broadcast voice without slowing the reading of tables. The type scale is a short list of named steps, each with one job.

| Token                         | Size         | Job                                            |
| ----------------------------- | ------------ | ---------------------------------------------- |
| `--text-xs`                   | 11 px        | Chart ticks and the smallest marks             |
| `--text-sm`                   | 13 px        | Labels, sub lines, secondary text, table heads |
| `--text-base`                 | 14 px        | Table cells and dense lists                    |
| `--text-md`                   | 15 px        | Body text and controls                         |
| `--text-xl`                   | 18 px        | Panel titles                                   |
| `--text-3xl`                  | 24 px        | Figures in a row of several                    |
| `--text-4xl`                  | 28 px        | Page titles and key figures                    |
| `--text-6xl` and `--text-8xl` | 40 and 56 px | The scoreboard only                            |

The steps `--text-lg`, `--text-2xl`, `--text-5xl` and `--text-7xl` are on their way out, and the style check counts their remaining uses so the number only goes down. Headers stay compact, because a page title larger than 28 px wastes the desktop space the player came for.

**Spacing.** Spacing comes only from the `--space-*` scale, so whitespace always means something and never depends on who wrote the screen. 4 px separates a value from its own label, 8 px separates items in a row of controls or chips, 12 px separates rows of a list, 16 px separates blocks inside a panel, 24 px is a panel's padding and the gap between panels, 32 px separates the header from the page's first row, and 48 px separates the major regions of a long page. `Stack` and `Cluster` apply it, and a child never adds its own margin.

**Radius and borders.** There are three radii and nothing rounder. 2 px rounds marks inside rows, such as bars and range bands, 4 px rounds controls such as buttons, fields and segmented controls, and 6 px rounds surfaces such as panels, sheets and dialogs, while circles use 50%. Thin hairline separators divide content instead of boxes, a panel is the only surface on the grey canvas, a panel never holds another panel or a tinted box, and shadows appear only on menus, popovers, the side sheet and dialogs, the things that float.

**Colour.** The page is light, with neutral grey canvas and white panels, and one accent for interactive elements such as links, tabs and the selected row. The primary action is the exception, because it takes the fixed `--primary` navy on every page whatever the team, so a Sign button never reads red on one screen and navy on the next, and `styleLint.test.ts` fails when a primary rule reads `--accent`. On the dark team band the primary turns white and secondary actions take the band's quiet outline, the same as its pickers. A team's colours are identity, so they appear on its logo, its entity band and the accent of its own pages, and never on data, because a chart coloured by team would make the Packers' green mean something different from the data scale's green. Data uses the seven-step scale from `--data-1`, red for poor, through `--data-3`, neutral grey, to `--data-7`, green for great, the colours a reader already takes for bad and good, as Baseball Savant taught a generation of fans. `--better` and `--worse` are the scale's ends for text, and a place rather than a grade, such as how often a team passes, stays grey whatever its rank.

**Iconography.** An icon appears only where it replaces words everyone already reads the same way, such as close, search, a sort arrow, a chevron in a pager or plus and check on an add control, or where it is a known control. Section titles, panel headers and list rows carry no decorative icons, and a badge appears only for an exceptional condition, such as an injury or a rookie contract ending, never as decoration.

**Voice.** The copy sounds like a football front office, with position abbreviations, "Rd 1 1.16", "Cap hit", "Dead money" and "Projected pick", in sentence case and in the present tense. It never sounds like a SaaS product, and it never interprets the game for the player with verdict prose, because the player is the general manager and the screen's job is to inform his judgement.

## References

FNE learns principles and structure from these products and takes nothing else, no assets, names, colours of their brands or look-alike screens. Each reference gives a few concrete rules, and the table says where each rule shows in FNE.

| Reference                                  | Rule taken                                                                                                      | Where it shows in FNE                                           |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Out of the Park Baseball, Football Manager | Management happens in dense sortable tables with many columns, and the player configures the large ones         | Roster, Free agents, Player stats (Explorer, `useColumnChoice`) |
|                                            | A person's page has a fixed structure, identity band, then tabs, then the same panels in the same places        | Player, Coach, College program (`ProfileLayout`)                |
|                                            | Staff and scouting reports state what is known as a range and say how confident the scout is                    | Prospect sheet, Scouting reports (`RangeEstimate`)              |
| Baseball Savant                            | A player's standing among peers is a percentile on one red to grey to green track, with the number in the dot   | Player overview (`PercentileBars`)                              |
|                                            | Every figure is shown beside the league average and the player's rank                                           | Office figures, team stats (`Metric`)                           |
|                                            | Neutral measures, such as pitch mix or pass rate, stay grey because they are styles and not grades              | `PercentileTrack` with `neutral`                                |
| PFF, NFL Next Gen Stats, ESPN box scores   | Football statistics are grouped by unit and phase, passing, rushing, receiving and defense, in that order       | Box score, Player stats, Game log                               |
|                                            | Play-by-play is a timeline of drives, each with its result, and a win probability line sits above it            | Match center (`Timeline`, `Lines`)                              |
|                                            | Advanced measures such as EPA, success rate and aDOT carry a one-line definition the first time they appear     | Canonical tooltips in `docs/ux-writing.md`                      |
| Linear, Bloomberg Terminal                 | Calm chrome, one accent, hairlines and density, so the content is the brightest thing on screen                 | Every screen (tokens, `Panel`)                                  |
|                                            | Inspection happens in a side sheet over a list that keeps its state, and Escape returns to where the user was   | Draft room, Roster, Trade (`SideSheet`, `useViewState`)         |
|                                            | The keyboard reaches everything, from the command palette to arrow keys in tabs and focus returning to the row  | Command palette, `Tabs`, `SideSheet`                            |
| The user's own mockups                     | Office opens with the week's figures and Your tasks, a decision feed instead of a news page                     | Office (Overview)                                               |
|                                            | College reads like a sports section, programs with real names and logos, conference standings and a draft class | College, College program, College draft class                   |
|                                            | The draft room is a workspace, board beside pool, both filling the viewport, a prospect in a sheet              | Draft room (Workspace)                                          |
|                                            | The match center centers the scoreboard in the display face, with the field and the drive chart under it        | Live game                                                       |
|                                            | The player page leads with identity and percentiles, then stats by season in one table                          | Player (Profile)                                                |
|                                            | Settings groups many options into short labeled sections with the save bar fixed at the foot                    | Settings (Decision flow)                                        |

## The anti-slop standard

Much of FNE's code and interface is written by AI agents, so the things that make an interface look generated are banned by name, and the ones a machine can find are checked automatically.

| Banned                                   | Why                                                         | Enforced by                                                   |
| ---------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| Gradient backgrounds                     | They add no structure or meaning                            | `styleLint.test.ts`, no `gradient(` in any stylesheet         |
| Excessive rounded containers             | They turn an operational tool into a generic app            | `styleLint.test.ts`, radii only from the three tokens         |
| Nested cards, a panel in a panel         | They fragment related information                           | `fne-design/no-nested-panel` and `useSurfaceGuard` at runtime |
| Decorative badges and tinted icon chips  | They compete with the states that matter                    | Review                                                        |
| Oversized headers and gradient heroes    | They waste desktop space                                    | The layouts render the compact `PageHeader` only              |
| Unnecessary icons                        | They add noise where the text is already clear              | Review                                                        |
| Charts without an analytical purpose     | They take space without improving a decision                | Review, against the visualization table above                 |
| Generic dashboard copy, verdict prose    | It weakens the sports identity and talks down to the player | `copyLint.test.ts`                                            |
| Arbitrary whitespace                     | It lowers density without improving comprehension           | `styleLint.test.ts`, raw spacing counted                      |
| Inconsistent component patterns          | They force the player to relearn interactions               | `fne-design/one-archetype`, `fne/screen-pattern`              |
| Disabled buttons that do not say why     | They block without teaching the rules of the game           | `Button`'s type and `fne-design/disabled-needs-reason`        |
| Raw colours and sizes outside the tokens | They drift away from the identity one value at a time       | `styleLint.test.ts`, counted per file                         |

A screen also never shows what the user's organization could not know, such as another team's ratings or interest, and a page that compares two teams does it in one surface, one panel per question, both teams side by side at equal width, marked with their logos.

## How a screen is built

A screen lives in `src/ui/views/<Screen>/`, with `index.tsx` as the default export the view loader imports and the composition of the page, `useXState.ts` for its local state when it has any, `columns.tsx` for the columns of its tables, and one more file per large section. It renders one archetype layout, gives it the compact header (title, an optional context line such as "Green Bay Packers / 2026 draft", labeled facts, then the team and season selectors and the actions), and fills it with `Panel`s titled in the domain's words, each `flush` when it holds a table. The words of a screen live in its own section of `src/ui/copy.json`, named after it, and a concept shown on several screens is spread from `terms`. No file in `src/ui/views` sets `className`, because a screen that styles itself drifts away from the system the first time someone tweaks it.

The old title bar (`useTitleBar`) and the old `DataTable` have no place in the pattern. The title bar's title became the header's title, its team and season dropdowns became `TeamSelect` and `SeasonSelect` first in the header's actions, and its jump menus and "more info" links were dropped because the sidebar holds the same destinations. `DataTable`'s sorting, sticky header, pagination, drag to reorder and totals row live in `Table`, its search box in the `search` slot of `FilterBar`, its bulk selection in the `check` prop, and its column customization in `useColumnChoice` for the large tables only, while its query syntax for column filters, CSV download and saved table settings were dropped.

ESLint and tests hold the line, and every allowlist can only shrink. `fne/screen-pattern` in `tools/lib/screenLintRules.js` bans `className` in views except on the SVG elements of the art files that `tools/screen-allowlist.json` lists under `svgArt`, its only key, since Bootstrap, `react-bootstrap`, the title bar and the old `DataTable` are gone. `fne-design/one-archetype`, `fne-design/no-nested-panel`, `fne-design/disabled-needs-reason` and `fne-design/quiet-row-action` in `tools/lib/designLintRules.js` hold the rules of this document, with `tools/design-allowlist.json`, which is empty for every rule, and `tools/lib/styleLint.test.ts` counts raw values per stylesheet against `tools/style-allowlist.json`. A file that improves must have its count lowered in the same commit.

`pnpm shots --port <n> --out <dir>` photographs every route of a production build at 1440 px, and `--only design` photographs each `/design` section and each archetype example of a development build, which the screenshot loop needs because the catalog exists only in development. A change to a shared piece is checked with a full before and after diff, because a fix that reaches 200 routes can break one nobody looked at. Take the before set with `--reuse`, make the change, then run the same command with `--compare <before dir>`, which reuses the league and prints every route whose shot changed, so each one can be read and confirmed as intended.

## One form per pattern

The patterns below recur on many screens, so each has one approved form and one piece in `@fne/ui`, and a deviation is fixed in that piece, never patched on the screen that shows it. The guard column names the check that keeps the form, where a machine can see it.

| Pattern            | Form                                                                                                                                                                                                            | Piece                                             | Guard                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------- |
| Primary action     | One per page, in the fixed `--primary` navy on every team, white on the team band                                                                                                                               | `Button variant="primary"`, the Play split button | `styleLint.test.ts`, no primary on `--accent` |
| Row action         | A quiet button in the last column, never a primary                                                                                                                                                              | `Button` or `ButtonLink` with `variant="quiet"`   | `fne-design/quiet-row-action`                 |
| Decision foot      | The actions on one line at the bottom right, after the consequences, primary last                                                                                                                               | `FlowActions`, `DecisionFlowLayout` `actions`     | Review                                        |
| Team accent        | Links, tabs and the selected row of the team's own pages, carried into its sheets and dialogs                                                                                                                   | `Page` `accent`, `usePageAccent`                  | Review                                        |
| Side sheet         | 420 px, non-modal, the page narrowing beside it on a wide screen                                                                                                                                                | `SideSheet`                                       | Review                                        |
| Overall            | One of the seven tiers against the average starter at the position, the range on hover                                                                                                                          | `RoleCell`, `RoleTrack`                           | Review                                        |
| Filter bar         | One line, the search at the left; in a workspace pane the selects fold into one Filters popover                                                                                                                 | `FilterBar`                                       | Review                                        |
| Unavailable action | Disabled with its reason on hover, or busy while the worker runs                                                                                                                                                | `Button`, `IconButton`, `TextButton`              | Types, `fne-design/disabled-needs-reason`     |
| Team band controls | A white primary, quiet outlined secondaries and pickers                                                                                                                                                         | `EntityHeader`                                    | Review                                        |
| Sidebar            | Docked at its full 232 px width from 1200 px up and never shrinks, so it runs the full height; shots disable animations, since a full-page capture caught its width transition and showed it stopping at 900 px | The shell's `SideBar`, `tools/smoke/shots.ts`     | Review                                        |

## Conflicts with older rules

The user's design direction of December 2026 overrides the older rules where they disagree, and each conflict was settled as follows.

| Older rule                                                            | Now                                                                                                                              |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| One typeface in three weights                                         | Saira stays the only text face, and Archivo joins as the display face for titles, names, scoreboards and headline figures        |
| A radius of 3 to 6 px                                                 | Exactly three radii, 2, 4 and 6 px, from tokens                                                                                  |
| Better in blue and worse in orange                                    | Better and worse are the green and red ends of the one data scale, matching the percentile track                                 |
| A list never scrolls inside the page                                  | Workspace panes scroll on their own, by design, and lists inside them still paginate                                             |
| On a sheet, actions sit in the header and the rest in a menu          | A sheet whose controls autosave puts the football information first and a single destructive action at its foot                  |
| Never draw a scouted value's midpoint (ux-writing rule 11)            | An estimate marks the scouts' most likely value inside its band, because the concept shows it and the band still shows the doubt |
| Projection is the name of the ceiling, and Ability the current rating | The official names are Potential and Overall, as listed in `docs/glossary.md`                                                    |
| Dead cap                                                              | Dead money                                                                                                                       |
| Tables never offer customize columns                                  | Configurable columns return as an opt-in for large tables, through `useColumnChoice`                                             |
| The side sheet was a modal dialog with a backdrop                     | The side sheet is non-modal, with no overlay, and the view behind stays live                                                     |
| Pager reads "Page 2 of 3" and "26 to 50 of 53"                        | The pager reads "2 of 3" between chevrons and "26–50 of 53", as in the concept                                                   |
