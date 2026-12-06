import { Cluster, TextLink } from "@fne/ui";
import { copy } from "../copy.ts";
import { helpers } from "../util/helpers.ts";

type Page = "import_players" | "export_players" | "export_league";

const LINKS: { page: Page; label: string }[] = [
	{ page: "import_players", label: copy.importExport.importPlayers },
	{ page: "export_players", label: copy.importExport.exportPlayers },
	{ page: "export_league", label: copy.importExport.exportLeague },
];

// The way between the three pages that move players and leagues in and out, in the header of each, since the Tools menu reaches only some of them
export const ImportExportLinks = ({ current }: { current: Page }) => (
	<Cluster gap="md">
		{LINKS.filter(({ page }) => page !== current).map(({ page, label }) => (
			<TextLink key={page} href={helpers.leagueUrl([page])}>
				{label}
			</TextLink>
		))}
	</Cluster>
);
