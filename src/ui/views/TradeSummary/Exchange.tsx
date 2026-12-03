import { Panel, TeamMark, Text } from "@fne/ui";
import {
	RoleCell,
	UNKNOWN_ABILITY_TITLE,
	UNKNOWN_POT_TITLE,
} from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import PickText from "./PickText.tsx";
import {
	assetKey,
	isPick,
	isTradedPlayer,
	countedForms,
	type StarterOvrs,
	type Team,
	type TradedPlayer,
} from "./assets.ts";
import { money } from "../../components/domain/money.ts";

const { exchange } = copy.tradeSummary;

const countLine = (team: Team) => {
	const players = team.assets.filter(isTradedPlayer).length;
	const picks = team.assets.filter(isPick).length;
	const parts = [
		...(players > 0 ? [countedForms(exchange.players, players)] : []),
		...(picks > 0 ? [countedForms(exchange.picks, picks)] : []),
	];
	return parts.length > 0 ? parts.join(exchange.countJoin) : exchange.nothing;
};

// Evaluation and potential are what the scouts saw that season, so they read as roles and never as a rating
const Evaluation = ({
	p,
	starterOvrs,
}: {
	p: Extract<TradedPlayer, { type: "player" }>;
	starterOvrs: StarterOvrs;
}) => {
	const starterOvr = starterOvrs[p.pos];
	const role = (key: "ovr" | "pot", unknownTip: string) => (
		<RoleCell
			range={p.scouted?.[key]}
			starterOvr={starterOvr}
			unknownTip={unknownTip}
		/>
	);
	return (
		<>
			<span>{role("ovr", UNKNOWN_ABILITY_TITLE)}</span>
			{p.scouted?.pot ? (
				<span>
					{exchange.potential} {role("pot", UNKNOWN_POT_TITLE)}
				</span>
			) : null}
		</>
	);
};

const PlayerLine = ({
	p,
	starterOvrs,
}: {
	p: TradedPlayer;
	starterOvrs: StarterOvrs;
}) => (
	<li className="ts-player">
		<div className="ts-player-name">
			{p.type === "player" ? (
				<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
			) : (
				p.name
			)}
			{p.type === "player" ? <span className="ts-pos">{p.pos}</span> : null}
		</div>
		<b className="ts-money">{money(p.contract.amount)}</b>
		<div className="ts-facts">
			{p.type === "player" ? (
				<>
					<span>{fill(exchange.age, { age: p.age })}</span>
					<Evaluation p={p} starterOvrs={starterOvrs} />
				</>
			) : null}
		</div>
		<span className="ts-exp">
			{fill(exchange.through, { exp: p.contract.exp })}
		</span>
	</li>
);

const SideHead = ({ team }: { team: Team }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<header className="ts-side-head">
			<TeamMark team={markOfInfo(teamInfoCache[team.tid])} size="lg" />
			<div>
				<h3>{fill(exchange.receive, { team: team.name })}</h3>
				<Text tone="sub" as="p">
					{countLine(team)}
				</Text>
			</div>
		</header>
	);
};

const Side = ({
	team,
	season,
	starterOvrs,
}: {
	team: Team;
	season: number;
	starterOvrs: StarterOvrs;
}) => {
	const players = team.assets.filter(isTradedPlayer);
	const picks = team.assets.filter(isPick);
	return (
		<div className="ts-side">
			<SideHead team={team} />
			{players.length > 0 ? (
				<ul className="ts-list">
					{players.map((p) => (
						<PlayerLine key={assetKey(p)} p={p} starterOvrs={starterOvrs} />
					))}
				</ul>
			) : null}
			{picks.length > 0 ? (
				<div className="ts-picks">
					<h4>{exchange.draftPicks}</h4>
					<ul className="ts-list">
						{picks.map((pick) => (
							<li key={assetKey(pick)}>
								<PickText asset={pick} season={season} />
							</li>
						))}
					</ul>
				</div>
			) : null}
		</div>
	);
};

// Both sides share one surface at equal width, so what each team got reads as one exchange
export const Exchange = ({
	teams,
	season,
	starterOvrs,
}: {
	teams: readonly Team[];
	season: number;
	starterOvrs: StarterOvrs;
}) => (
	<Panel title={exchange.title} sub={exchange.sub}>
		<div className="ts-sides">
			{teams.map((team) => (
				<Side
					key={team.tid}
					team={team}
					season={season}
					starterOvrs={starterOvrs}
				/>
			))}
		</div>
	</Panel>
);
