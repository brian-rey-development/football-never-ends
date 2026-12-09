# Changelog

Every release of FNE is listed here, newest first.

## 0.1.0 Unreleased

### Coaching staff

Every team now has three coaches (head coach, offensive coordinator and defensive coordinator), each with graded skills that change what happens in games and in training. The design and the later stages are in [docs/coaching-staff.md](docs/coaching-staff.md).

- Saved leagues and imported league files gain coordinators when they load, and coordinators leave when their head coach does.
- The head coach develops running backs, receivers, tight ends, linemen and kickers, and the offensive coordinator develops quarterbacks while the defensive coordinator develops the defense.
- The coordinators now own passing, rushing, pass rush, coverage, run defense and blitz rate, which used to depend on the head coach.
- A disciplined head coach's team commits fewer penalties.
- A head coach who judges talent badly can put the wrong player ahead on the depth chart.
- Game management decides which fourth downs a coach goes for in the first three quarters and how often timeouts are spent early. The effect on wins is small, and clock use waits until the game models tempo.
- A head coach's reputation is built from the new skills and the record.

### Screens

- Staff shows both coordinators with their grades and league ranks.
- Coaches filters employed coaches by role, and coordinators have their own profile page.
- Available coaches shows age, four grades and one record column that holds the pro and college records.
- Front offices lists the whole coaching staff of each team.
- Scheme names are shorter in the coach tables.

### Dialogue

The 212 meeting replies and 859 GM statements were rewritten in short, natural press conference speech. Most lines are the author's text unchanged, and the rest were edited because they repeated too often or could be false at the moment they appeared.

- Of the GM statements, 49 hand-written ones are updated but never shown, since imported pools replace them.
- The checks that required long spoken sentences, a quota of deflections and a fixed sentence shape were removed. Checks on facts, pronouns, banned content and repetition remain.
- The storage budget per statement rose from 250 to 260 bytes, because short statements almost always take a second part.

### Fixes

- Firing or hiring a head coach is saved at once, so reloading no longer brings the old coach back.
- A meeting about changing scheme no longer reacts to a head coach skill that has no other effect and is not shown.

### Repository

- The README screenshots were refreshed.
- The local graft cache is ignored.

### Known issues

- Some meeting replies promise more than the game does. Agreeing to give a young player more snaps, for example, barely changes anything.
- A few replies and statements can still read oddly with certain values, such as "offensive lineman group".
- The interception factor test in `neutral.sim.test.ts` and `pnpm gm-harness:neutrality` fail, as they did before this work.
- Coordinator names on Front offices are not links, and coordinators hired in later seasons can drift slightly from the league average.
