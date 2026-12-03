import { pct, sum } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import type { TeamNum } from "@fne/football";
import { Panel, EmptyState } from "@fne/ui";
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
	<li>
		<span className="code">
			<b>{line.key}</b>
			<small>{copy.liveGame.personnel.grouping}</small>
		</span>
		<span className="body">
			<span className="roles" aria-label={rolesOf(line.key).join(", ")}>
				{rolesOf(line.key).map((role, i) => (
					<i key={i} className={role.toLowerCase()}>
						{role}
					</i>
				))}
			</span>
			<span className="mc-meter">
				<u style={{ width: `${(line.plays / total) * 100}%` }} />
			</span>
			<small>
				{fill(copy.liveGame.personnel.groupingLine, {
					snaps: countText(line.plays, copy.gameShared.units.snap),
					pct: pct(line.passes / line.plays),
					ypp: perPlay(line.yards, line.plays),
				})}
			</small>
		</span>
		<b className="pct">{pct(line.plays / total)}</b>
	</li>
);

const DownRow = ({ snaps, down }: { snaps: readonly Play[]; down: number }) => {
	const own = snaps.filter((p) => p.down === down);
	const passes = own.filter((p) => p.kind !== "run").length;
	return (
		<li>
			<span className="down">{ORDINAL_DOWNS[down - 1]}</span>
			<span className="body">
				<span className="mc-split-bar">
					{own.length === 0 ? null : (
						<>
							<i className="pass" style={{ flexGrow: passes }} />
							<i className="run" style={{ flexGrow: own.length - passes }} />
						</>
					)}
				</span>
				<small>
					{own.length === 0
						? copy.liveGame.personnel.noPlays
						: fill(copy.liveGame.personnel.downLine, {
								pct: pct(passes / own.length),
								plays: countText(own.length, copy.gameShared.units.play),
							})}
				</small>
			</span>
			<small className="ypp">
				{fill(copy.liveGame.personnel.yardsPerPlay, {
					value: perPlay(sum(own.map((p) => p.yards)), own.length),
				})}
			</small>
		</li>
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
				<div className={`mc-mod t${t}`}>
					<ul className="mc-groupings">
						{lines.map((line) => (
							<Grouping key={line.key} line={line} total={total} />
						))}
					</ul>
					<div>
						<div className="mc-mod-head">
							<h3 className="mc-h3">
								<Term tip={copy.liveGame.glossary.playSelection}>
									{copy.liveGame.personnel.playSelection}
								</Term>
							</h3>
							<span className="ds-key">
								<span>
									<i className="mc-tone pass" />
									{copy.liveGame.personnel.pass}
								</span>
								<span>
									<i className="mc-tone run" />
									{copy.liveGame.personnel.run}
								</span>
							</span>
						</div>
						<ul className="mc-downs">
							{[1, 2, 3, 4].map((down) => (
								<DownRow key={down} snaps={snaps} down={down} />
							))}
						</ul>
					</div>
				</div>
			)}
		</Panel>
	);
};

export const frontLines = (plays: readonly Play[], t: TeamNum) =>
	personnelLines(plays, t === 0 ? 1 : 0, "defense");
