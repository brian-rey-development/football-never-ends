import type { ReactNode } from "react";
import {
	COLLEGE_IDENTITY,
	collegeLogoURL,
} from "../../../common/collegeIdentity.ts";
import {
	ButtonLink,
	EmptyState,
	Grid,
	Icon,
	Page,
	PageHeader,
	Panel,
	TeamLabel,
	TeamMark,
	type MarkTeam,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { collegePlayerUrl } from "../../util/links.ts";
import { copy, fill } from "../../copy.ts";

const STAR_COUNT = 5;

export const noGamesText = (resultsKept: boolean) =>
	resultsKept
		? copy.college.program.empty.notPlayed
		: copy.college.program.empty.notKept;

export const markOf = (abbrev: string): MarkTeam => ({
	abbrev,
	imgURL: collegeLogoURL(abbrev),
	color: COLLEGE_IDENTITY[abbrev]?.color,
});

export const programUrl = (abbrev: string, tab?: string) =>
	helpers.leagueUrl(["college_program", abbrev, tab]);

const programsUrl = () => helpers.leagueUrl(["college_programs"]);

export const draftClassUrl = () => helpers.leagueUrl(["college_draft_class"]);

const STANDING_TEXT = copy.college.program.standing;

export const standingText = (standing: keyof typeof STANDING_TEXT) =>
	STANDING_TEXT[standing];

export const PlayerLink = ({ pid, name }: { pid: number; name: string }) => (
	<a href={collegePlayerUrl(pid)}>{name}</a>
);

export const ProgramLabel = ({
	abbrev,
	name,
}: {
	abbrev: string;
	name: string;
}) => <TeamLabel team={markOf(abbrev)} name={name} href={programUrl(abbrev)} />;

// The school's logo beside a player's name, linking to the program, so a list of players needs no program column
export const ProgramMark = ({
	abbrev,
	name,
}: {
	abbrev: string;
	name: string;
}) => (
	<a href={programUrl(abbrev)} title={name} aria-label={name}>
		<TeamMark team={markOf(abbrev)} size="sm" />
	</a>
);

export const Notice = ({
	title,
	children,
	action,
}: {
	title: string;
	children: ReactNode;
	action?: ReactNode;
}) => (
	<Page>
		<PageHeader title={title} />
		<Grid>
			<Panel span={12}>
				<EmptyState>{children}</EmptyState>
				{action}
			</Panel>
		</Grid>
	</Page>
);

export const NoProgram = () => (
	<Notice
		title={copy.college.program.noProgram.title}
		action={
			<ButtonLink href={programsUrl()}>
				{copy.college.program.noProgram.action}
			</ButtonLink>
		}
	>
		{copy.college.program.noProgram.text}
	</Notice>
);

export const Stars = ({ count }: { count: number | undefined }) => {
	if (count === undefined) {
		return null;
	}
	return (
		<span
			className="cp-stars"
			role="img"
			aria-label={fill(copy.college.program.stars, {
				count,
				max: STAR_COUNT,
			})}
		>
			{Array.from({ length: STAR_COUNT }, (_, i) => (
				<Icon key={i} name={i < count ? "starFilled" : "star"} />
			))}
		</span>
	);
};
