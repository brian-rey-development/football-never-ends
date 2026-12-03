import type { CSSProperties } from "react";

export type MarkSize = "sm" | "md" | "lg" | "xl" | "hero";

const SIZE_CLASS: Record<MarkSize, string> = {
	sm: "ds-mark ds-mark-sm",
	md: "ds-mark ds-mark-md",
	lg: "ds-mark ds-mark-lg",
	xl: "ds-mark ds-mark-xl",
	hero: "ds-mark ds-mark-hero",
};

// Small marks load the small logo when the team has one
const SMALL: ReadonlySet<MarkSize> = new Set(["sm", "md"]);

export type MarkTeam = {
	abbrev: string;
	imgURL?: string;
	imgURLSmall?: string;
	color?: string;
};

// The one way a team is drawn: its logo, or its abbreviation on its color when there is no logo
export const TeamMark = ({
	team,
	size = "md",
}: {
	team: MarkTeam;
	size?: MarkSize;
}) => {
	const src = SMALL.has(size) ? (team.imgURLSmall ?? team.imgURL) : team.imgURL;
	if (src) {
		return <img className={SIZE_CLASS[size]} src={src} alt="" />;
	}
	const style = team.color
		? ({ "--ds-mark": team.color } as CSSProperties)
		: undefined;
	return (
		<span className={`${SIZE_CLASS[size]} ds-mark-text`} style={style}>
			{team.abbrev}
		</span>
	);
};

type TeamLabelProps = {
	team: MarkTeam;
	name: string;
	href?: string;
};

// A team inside a table cell or a list: mark and name on one line. Narrow screens show the abbreviation, so a sticky team column stays small
export const TeamLabel = ({ team, name, href }: TeamLabelProps) => {
	const text = (
		<>
			<span className="ds-team-full">{name}</span>
			<span className="ds-team-short">{team.abbrev}</span>
		</>
	);
	return (
		<span className="ds-team">
			<TeamMark team={team} size="sm" />
			{href ? <a href={href}>{text}</a> : <span>{text}</span>}
		</span>
	);
};
