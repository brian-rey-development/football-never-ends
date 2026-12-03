import { TeamMark } from "@fne/ui";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";

const Name = ({ name, href }: { name: string; href?: string }) =>
	href ? (
		<a className="ds-ink-link" href={href}>
			{name}
		</a>
	) : (
		name
	);

// A team in a list, its mark then its name in ink, which lights up as a link only on hover
export const InkTeam = ({
	info,
	name,
	href,
}: {
	info: TeamInfo | undefined;
	name: string;
	href?: string;
}) => (
	<span className="ds-team">
		<TeamMark team={markOfInfo(info)} size="sm" />
		<span className="ds-team-full">
			<Name name={name} href={href} />
		</span>
		<span className="ds-team-short">{info?.abbrev}</span>
	</span>
);
