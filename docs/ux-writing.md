# UX writing standard

FNE should read like the software a real front office uses, so every title, label, legend and button uses the established term of football management instead of a sentence that explains itself. A scout or capologist knows what "Scouting confidence" or "Cap allocation" means, while "How sure your scouts are" reads like a tutorial written by a generator. This standard applies to the whole application, including charts, tables, tooltips, empty states and menus.

## Rules

1. **Titles are noun phrases from the domain.** Use the term a general manager, scout, coach or capologist would use, in one to three words and in sentence case, such as "Depth chart", "Contract value" or "Development curve". Never phrase a title as a question, a clause or an instruction.
2. **The title names the subject and leaves the reading to the chart.** A title does not describe what the user should notice or how to read the chart. The axes, the legend and the tooltip carry that.
3. **Labels are terse.** Titles, row labels, column headers and legend items name the metric or concept in one to three words, such as "Ability range", "Cap space" or "Position median", and never its methodology. Keep units and qualifiers out of the label when the value already shows them.
4. **Tooltips explain, in 6 to 12 words.** A tooltip says what the value means, how it is calculated or where it comes from, never more than 15 words, and never repeats what the label already says. Short phrases are fine, but not unnatural abbreviations. Keep the thresholds, conditions and distinctions the value depends on, such as "D–F starter grades". A self-explanatory label gets no tooltip, and an explanation that does not fit in 15 words belongs in help content. Tooltips carry no final period. Labels with a tooltip get the dotted underline.
5. **Use standard abbreviations where the domain does.** Ovr, Pot, QB, WR, AV, ANY/A, YPC, FG and similar are fine in headers and legends. Spell a term out in full the first time it appears in a title.
6. **One term per concept.** Pick a term from the glossary below and use it everywhere. Use "Range" for a scouting interval, "League consensus" for the league's public estimate and "Your scouts" for your own department's estimate on every page.
7. **No pronoun guesses and no chatty voice.** Do not address the user as "you" in titles, and do not refer to a player as he or she in interface text. "Your" is fine only where ownership matters, such as "Your scouts" in a tooltip.
8. **Empty states state the fact.** Write "No injuries on record", not "Looks like this player has stayed healthy!"
9. **Buttons are verbs.** For example "Request scouting report", "Trade for", "Watch" or "Cancel".
10. **No filler.** Never write "This metric shows", "Here you can see", "Based on various factors", tutorial-style explanations, or adjectives and qualifiers that do not change the meaning. Every word has to earn its place, because the screen is built for fast scanning.

## Where copy lives

Every user-facing string of the football screens and the ds and viz components lives in `src/ui/copy.json`, read through `copy` in `src/ui/copy.ts`, so a wording change happens once and a second locale can follow the same shape. Concepts shown on more than one screen sit in `terms` and a screen spreads them (`...copy.terms.capSpace`), so their label and tooltip change together everywhere. Strings with variables use the i18next `{{name}}` placeholder and `fill()`, and number, money and percent formatting stays in code. Prose with bold, code or a link stays one catalog string with `**bold**`, `` `code` `` and `{{link}}` tokens, rendered by `richInline` in `src/ui/util/richText.tsx`. Data values, worker-generated prose and code comments are not copy. ESLint fails when any file under `src/ui` writes copy inline, which covers JSX text, string children, template strings with words, and the `label`, `title`, `tip`, `note`, `placeholder`, `aria-label`, `alt` and similar props (text inside `code` and `kbd` is not copy). `tools/lib/copyLint.test.ts` fails when a catalog entry breaks these rules.

## Precision

The interface states what the front office reasonably knows about a player, never what the simulation knows, so precision follows the kind of information.

| Information                             | Presentation                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| Age, height, weight, draft slot         | Exact                                                                                |
| Contract, salary, cap figures           | Exact                                                                                |
| Statistics, advanced stats, percentiles | Exact                                                                                |
| Attribute                               | Grade against the position's average starter, with the range one click away          |
| Overall ability                         | Personnel tier, such as "Solid starter", with the 0 to 100 range on the Scouting tab |
| Potential                               | Projection on the same tiers, such as "High-end starter", with its range on hover    |
| Archetype and role fit                  | Words, such as "Mobile quarterback" and "Strong"                                     |
| Scouting confidence                     | High, Moderate or Low                                                                |

11. **Scouted values are ranges.** Never show a scouted value as a single number, a midpoint dot or a midpoint line. Round both ends outward to multiples of five, and keep the exact interval out of tooltips too. The personnel tiers are the one exception, because a tier is a band of ratings and not a number: a screen names the most likely tier, its hover gives the scouts' range of tiers, and the tier track marks the likely tier with a dot inside that range.
12. **Unknown is not low.** A value the scouts have not evaluated reads "Not evaluated", never a low grade or a wide range dressed as a rating.
13. **Potential is a projection.** Name the role the player could grow into, and never present potential as a future rating.
14. **Show each estimate once per view.** The header owns ability and projection, the grades own the attributes, so no other block on the same tab repeats them as a KPI or a second chart.
15. **Grades use one five-step letter scale.** A (Elite), B (Above average), C (Average), D (Below average) and F (Poor), measured against the average starter at the player's position (in the depth chart, against the league average at the same depth, so a backup is compared with other backups), with no plus or minus because the scouts cannot resolve that finely. When the likely interval straddles a boundary the grade shows both letters, such as "B–C". Ratings outside the position get a range and no grade, and the attributes that weigh most in the position's rating are bold.
16. **No generated prose.** A screen never writes paragraphs or summary panels about a player, such as strengths and concerns lists or a narrative scouting report, because they restate the grades in sentences that read like a generator wrote them. The projected archetype is one phrase in the header line, next to the position.
17. **A chart needs a story to tell.** A chart with fewer than two points shows a one-line empty state instead of a lone bar, and no list or chart stretches across the full page width when half of it would hold the same content.
18. **Labels keep their case.** Group headings, eyebrows and team names stay in sentence or proper case, never uppercase with letter spacing.
19. **Ability uses seven personnel tiers.** Elite, High-end starter, Solid starter, Marginal starter, Quality reserve, Reserve and Fringe player, each measured against the league's average starter at the position (`ROLE_TIERS` in `packages/football/src/players/scoutingGrades.ts`). Current ability, projected ability and roster role are three separate things: the first two use these tiers, while the roster role is the depth chart spot (Starter, Backup) and never borrows a tier name.

## Canonical tooltips

These tooltips are the reference wording. A screen that shows the same metric reuses the same tooltip, word for word. Tooltips carry no final period.

| Label               | Tooltip                                                                   |
| ------------------- | ------------------------------------------------------------------------- |
| Roster needs        | Unfilled starting spots or D–F starter grades, ranked by urgency          |
| Starter grade       | Starter quality relative to the league average                            |
| Starters            | Starter grade or filled spots if incomplete                               |
| League avg          | Average starter rating at this position, per your scouts                  |
| Scouting confidence | Reliability of your scouts' player evaluation                             |
| Cap space           | Remaining cap room after current commitments                              |
| Dead cap            | Remaining cap charges from departed players                               |
| Trade value         | Estimated market value in trade negotiations                              |
| Injury risk         | Estimated likelihood of injury                                            |
| Filled spots        | Starting spots currently covered                                          |
| EPA                 | Change in the offense's expected points from a snap                       |
| Net EPA             | Offensive EPA per play minus EPA per play allowed                         |
| Success rate        | Share of plays with positive EPA                                          |
| Starter average     | Average starter at this position, per your scouts                         |
| Roster impact       | Depth chart changes against the league's typical starter, per your scouts |
| Trade AV            | Approximate value for any team after the trade                            |
| Minimum payroll     | Payroll below it at season end is fined the difference                    |
| Total salary        | Combined per-season salary of every signing                               |

## Glossary

| Avoid                                     | Prefer                  |
| ----------------------------------------- | ----------------------- |
| How sure your scouts are                  | Scouting confidence     |
| Attribute ratings, full scouting report   | Player evaluation       |
| Market view, scouting consensus           | League consensus        |
| Potential range, pot                      | Projection              |
| Do the scouts agree                       | Scout agreement         |
| Player type, style                        | Projected archetype     |
| Current ability, ovr                      | Ability range           |
| Ratings against the average starter       | Vs starters             |
| Current ability, likely                   | Ability range           |
| Potential, likely                         | Potential range         |
| Highest uncertainty                       | Least certain attribute |
| Likely range, 90% range                   | Range                   |
| Seasons in the league                     | Experience              |
| Ovr by age, development curve             | Career outlook          |
| Ovr by season                             | Rating history          |
| Position middle 50%, league middle 50%    | Middle half of WRs      |
| Median wide receiver                      | Position median         |
| Salary by season                          | Salary history          |
| Your salary cap                           | Cap allocation          |
| Salary against production                 | Contract value          |
| Position depth, QB room                   | Depth chart             |
| Would start                               | Projected starter       |
| By week                                   | Weekly production       |
| Advanced by season                        | Advanced stats          |
| On the way                                | Pending                 |
| Latest report on each player              | Delivered reports       |
| How your player has improved              | Player development      |
| Where your money is going                 | Cap allocation          |
| How healthy your contracts are            | Contract exposure       |
| What your team needs most, thin positions | Roster needs            |
| How good your starters are                | Starter grade           |
| League average player rating              | League avg              |
| Number of filled starter positions        | Filled spots            |
| Money lost when releasing                 | Dead cap                |
| Remaining available salary cap            | Cap space               |
| How your team stacks up                   | Team comparison         |
| Players you should keep an eye on         | Watchlist               |
| What the media is saying                  | Media coverage          |
| How your players are feeling              | Team morale             |
| How secure your job is                    | Job security            |
| Understanding your draft position         | Draft capital           |
| How much value you're getting             | Contract value          |
| A closer look at player performance       | Performance breakdown   |
| What could happen next season             | Season projections      |
| Areas where your team struggles           | Team weaknesses         |
| Who is winning, chance to win             | Win probability         |
| Play that changed the game most           | Biggest swing           |
| Drive summary, possessions                | Drive chart             |
| Pass map, throws by zone                  | Passing chart           |
| Runs by gap, rushing map                  | Run direction           |
| Formations, groupings on the field        | Personnel               |
| Defensive packages faced                  | Defense faced           |
| Expected points added, value of the play  | EPA                     |
| Share of good plays                       | Success rate            |
| Big plays                                 | Explosive plays         |
| Top performers, stars of the game         | Game leaders            |
| Live commentary, game log                 | Play-by-play            |
| Time of possession                        | Possession              |
| Average depth of target                   | aDOT                    |
| League range, spread (in distributions)   | Min to max              |
| What you want (trading block)             | Looking for             |
| History with your team                    | Shared history          |
| Depth of target and the fourth quarter    | Passing splits          |
| Points per drive by start                 | Starting field position |
| Watch list                                | Watchlist               |

Add a row here whenever a new screen introduces a term, so the next screen reuses it instead of inventing another.
