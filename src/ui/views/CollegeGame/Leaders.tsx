import { Panel, TeamMark, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { markOf } from "../College/model.ts";
import {
	leaderOf,
	n,
	type BoxPlayer,
	type Game,
	type LeaderKind,
} from "./model.ts";

const L = copy.college.box.leaders;
const KINDS: LeaderKind[] = ["passing", "rushing", "receiving"];
const SEPARATOR = " · ";

const td = (count: number) => (count > 0 ? [fill(L.td, { n: count })] : []);

const DETAIL: Record<LeaderKind, (s: BoxPlayer["stats"]) => string[]> = {
	passing: (s) => [...td(n(s, "pssTD")), `${n(s, "pssCmp")}/${n(s, "pss")}`],
	rushing: (s) => [fill(L.carries, { n: n(s, "rus") }), ...td(n(s, "rusTD"))],
	receiving: (s) => [
		fill(L.receptions, { n: n(s, "rec") }),
		...td(n(s, "recTD")),
	],
};

const LeaderRow = ({ game, kind }: { game: Game; kind: LeaderKind }) => {
	const leader = leaderOf(game, kind);
	return (
		<section className="cg-leader">
			<h3 className="cg-eyebrow">{L[kind]}</h3>
			{leader ? (
				<div className="cg-leader-row">
					<span className="cg-leader-tile">
						<TeamMark team={markOf(game[leader.side].abbrev)} size="md" />
					</span>
					<span className="cg-leader-who">
						<a href={helpers.leagueUrl(["college_player", leader.player.pid])}>
							{leader.player.name}
						</a>
						<small>{DETAIL[kind](leader.player.stats).join(SEPARATOR)}</small>
					</span>
					<b className="cg-leader-yards">
						{fill(L.yards, { yards: leader.yards })}
					</b>
				</div>
			) : (
				<Text tone="muted" as="p">
					{L.none}
				</Text>
			)}
		</section>
	);
};

// The best passer, rusher and receiver of the game, whichever team they played for
export const GameLeaders = ({ game }: { game: Game }) => (
	<Panel title={L.title} span={5}>
		<div className="cg-leaders">
			{KINDS.map((kind) => (
				<LeaderRow key={kind} game={game} kind={kind} />
			))}
		</div>
	</Panel>
);
