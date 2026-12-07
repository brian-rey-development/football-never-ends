import { pct, sum } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import type { TeamNum } from "@fne/football";
import {
	DownList,
	DownRow,
	EmptyState,
	GroupingList,
	GroupingRow,
	MatchModule,
	ModuleHead,
	Panel,
	PlaySplitBar,
	ToneKeyInline,
} from "@fne/ui";
import {
	personnelLines,
	type PersonnelLine,
} from "../../util/matchCenter/breakdowns.ts";
import type { Play } from "../../util/matchCenter/index.ts";
import { Term } from "./Hint.tsx";
import { isSnap } from "./filters.ts";
import { copy, fill } from "../../copy.ts";

const DIGITS = 2;
const SKILL_SPOTS = 5;
const ORDINAL_DOWNS = copy.gameShared.ordinals;

// "21" is two running backs and one tight end, so the other two skill spots are receivers
const rolesOf = (key: string) => {
	if (key.length !== DIGITS) {
		return [];
	}
	const [rb, te] = [Number(key[0]), Number(key[1])];
	return [
		...Array<string>(rb).fill("RB"),
		...Array<string>(te).fill("TE"),
		...Array<string>(Math.max(0, SKILL_SPOTS - rb - te)).fill("WR"),
	];
};

const perPlay = (yards: number, plays: number) =>
	plays === 0 ? "–" : (yards / plays).toFixed(1);

const Grouping = ({ line, total }: { line: PersonnelLine; total: number }) => (
	<GroupingRow
		code={line.key}
		codeLabel={copy.liveGame.personnel.grouping}
		roles={rolesOf(line.key)}
		rolesLabel={rolesOf(line.key).join(", ")}
		share={line.plays / total}
		note={fill(copy.liveGame.personnel.groupingLine, {
			snaps: countText(line.plays, copy.gameShared.units.snap),
			pct: pct(line.passes / line.plays),
			ypp: perPlay(line.yards, line.plays),
		})}
		percent={pct(line.plays / total)}
	/>
);

const DownSplit = ({
	snaps,
	down,
}: {
	snaps: readonly Play[];
	down: number;
}) => {
	const own = snaps.filter((p) => p.down === down);
	const passes = own.filter((p) => p.kind !== "run").length;
	return (
		<DownRow
			down={ORDINAL_DOWNS[down - 1]}
			bar={<PlaySplitBar pass={passes} run={own.length - passes} />}
			note={
				own.length === 0
					? copy.liveGame.personnel.noPlays
					: fill(copy.liveGame.personnel.downLine, {
							pct: pct(passes / own.length),
							plays: countText(own.length, copy.gameShared.units.play),
						})
			}
			yards={fill(copy.liveGame.personnel.yardsPerPlay, {
				value: perPlay(sum(own.map((p) => p.yards)), own.length),
			})}
		/>
	);
};

export const PersonnelModule = ({
	plays,
	t,
}: {
	plays: readonly Play[];
	t: TeamNum;
}) => {
	const lines = personnelLines(plays, t, "personnel");
	const total = sum(lines.map((l) => l.plays));
	const snaps = plays.filter((p) => p.t === t && isSnap(p));
	return (
		<Panel
			title={copy.liveGame.personnel.title}
			tip={copy.liveGame.glossary.personnel}
			meta={<>{fill(copy.liveGame.personnel.snaps, { n: total })}</>}
		>
			{total === 0 ? (
				<EmptyState>{copy.liveGame.personnel.noSnaps}</EmptyState>
			) : (
				<MatchModule side={t}>
					<GroupingList>
						{lines.map((line) => (
							<Grouping key={line.key} line={line} total={total} />
						))}
					</GroupingList>
					<div>
						<ModuleHead
							title={
								<Term tip={copy.liveGame.glossary.playSelection}>
									{copy.liveGame.personnel.playSelection}
								</Term>
							}
						>
							<ToneKeyInline
								items={[
									{ tone: "pass", label: copy.liveGame.personnel.pass },
									{ tone: "run", label: copy.liveGame.personnel.run },
								]}
							/>
						</ModuleHead>
						<DownList>
							{[1, 2, 3, 4].map((down) => (
								<DownSplit key={down} snaps={snaps} down={down} />
							))}
						</DownList>
					</div>
				</MatchModule>
			)}
		</Panel>
	);
};

export const frontLines = (plays: readonly Play[], t: TeamNum) =>
	personnelLines(plays, t === 0 ? 1 : 0, "defense");
