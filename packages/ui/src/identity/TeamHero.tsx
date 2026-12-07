import { Pairs, type PairRows } from "../text/Pairs.tsx";
import { TeamMark, type MarkTeam } from "./TeamMark.tsx";

// One team shown large inside a panel, such as the team picked for a new league: its logo, its full name and its facts as labeled pairs
export const TeamHero = ({
	team,
	name,
	facts,
}: {
	team: MarkTeam;
	name: string;
	facts: PairRows;
}) => (
	<div className="ds-team-hero">
		<TeamMark team={team} size="xl" />
		<div className="ds-team-hero-id">
			<h3 className="ds-team-hero-name">{name}</h3>
			<Pairs rows={facts} />
		</div>
	</div>
);
