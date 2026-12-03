import type { Phase } from "../../../common/types/phase.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { EmptyState, Panel, TextLink, Text } from "@fne/ui";
import { PlayerCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { signingsLabel } from "./model.ts";
import { money } from "../../components/domain/money.ts";

const SHOWN = 6;

const biggestFirst = (players: readonly MarketPlayer[]) =>
	players
		.filter((p) => p.signing)
		.toSorted((a, b) => b.asking - a.asking)
		.slice(0, SHOWN);

const SigningRow = ({ p }: { p: MarketPlayer }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const team = p.signing ? teamInfoCache[p.signing.tid]?.abbrev : undefined;
	return (
		<li className="ds-line">
			<span>
				<PlayerCell pid={p.pid} name={p.name} sub={[p.pos, team]} />
			</span>
			<span className="ds-line-end">
				{money(p.asking)}
				<Text tone="sub">{fill(copy.market.through, { exp: p.exp })}</Text>
			</span>
		</li>
	);
};

// A component, not a constant, because league URLs need the league id that only exists once a league is open
const AllSignings = () => (
	<TextLink href={helpers.leagueUrl(["free_agents", "signed", "current"])}>
		{copy.freeAgents.header.allSignings}
	</TextLink>
);

const SigningList = ({ players }: { players: readonly MarketPlayer[] }) => (
	<ul className="ds-list">
		{players.map((p) => (
			<SigningRow key={p.pid} p={p} />
		))}
	</ul>
);

const panelTitle = (phase: Phase) =>
	signingsLabel(phase) === copy.freeAgents.offseason.current
		? copy.freeAgents.panels.signedThisOffseason
		: copy.freeAgents.panels.recentSignings;

// What other teams paid this offseason, the going rate for the players still on the market
export const RecentSignings = ({
	players,
}: {
	players: readonly MarketPlayer[];
}) => {
	const shown = biggestFirst(players);
	const { phase } = useLocal(["phase"]);
	return (
		<Panel title={panelTitle(phase)} actions={<AllSignings />}>
			{shown.length === 0 ? (
				<EmptyState>{copy.freeAgents.empty.signings}</EmptyState>
			) : (
				<SigningList players={shown} />
			)}
		</Panel>
	);
};
