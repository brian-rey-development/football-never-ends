import { TeamMark, type MarkTeam } from "./TeamMark.tsx";

export type TeamChoice = { id: number; name: string; mark: MarkTeam };

export type TeamGroup = { label: string; teams: TeamChoice[] };

export type TeamSection = { label: string; groups: TeamGroup[] };

type TeamGridProps = {
	label: string;
	sections: TeamSection[];
	value: number;
	onChange: (id: number) => void;
	disabled?: boolean;
};

const ChoiceButton = ({
	choice,
	props,
}: {
	choice: TeamChoice;
	props: TeamGridProps;
}) => (
	<button
		type="button"
		className="ds-team-grid-team"
		aria-pressed={choice.id === props.value}
		aria-label={choice.name}
		title={choice.name}
		disabled={props.disabled}
		onClick={() => props.onChange(choice.id)}
	>
		<TeamMark team={choice.mark} size="md" />
	</button>
);

const Group = ({
	group,
	props,
}: {
	group: TeamGroup;
	props: TeamGridProps;
}) => (
	<div className="ds-team-grid-row">
		<span className="ds-team-grid-label">{group.label}</span>
		<div className="ds-team-grid-teams">
			{group.teams.map((choice) => (
				<ChoiceButton key={choice.id} choice={choice} props={props} />
			))}
		</div>
	</div>
);

// Every team as a logo button, sectioned by conference with a row per division, so a team is picked by sight. The name is each button's accessible name and hover text, and the picked one is pressed, so the logo never carries the choice alone
export const TeamGrid = (props: TeamGridProps) => (
	<div role="group" aria-label={props.label} className="ds-team-grid">
		{props.sections.map((section) => (
			<section key={section.label} className="ds-team-grid-section">
				<h3 className="ds-team-grid-title">{section.label}</h3>
				{section.groups.map((group) => (
					<Group key={group.label} group={group} props={props} />
				))}
			</section>
		))}
	</div>
);
