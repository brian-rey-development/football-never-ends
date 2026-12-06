import type { Phase } from "../../../common/types/phase.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { Panel, Table, TextLink } from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { recentSigningColumns } from "./columns.tsx";
import { signingsLabel } from "./model.ts";

const SHOWN = 6;

const biggestFirst = (players: readonly MarketPlayer[]) =>
	players
		.filter((p) => p.signing)
		.toSorted((a, b) => b.asking - a.asking)
		.slice(0, SHOWN);

// A component, not a constant, because league URLs need the league id that only exists once a league is open
const AllSignings = () => (
	<TextLink href={helpers.leagueUrl(["free_agents", "signed", "current"])}>
		{copy.freeAgents.allSignings}
	</TextLink>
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
	const { phase } = useLocal(["phase"]);
	return (
		<Panel title={panelTitle(phase)} actions={<AllSignings />} flush>
			<Table
				dense
				columns={recentSigningColumns}
				rows={biggestFirst(players)}
				rowKey={(p) => p.pid}
				empty={copy.freeAgents.empty.signings}
			/>
		</Panel>
	);
};
