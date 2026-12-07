import type { View } from "@fne/contract";
import {
	Button,
	Checkbox,
	Cluster,
	FormField,
	SectionHeading,
	Select,
	Stack,
	Text,
	TextField,
} from "@fne/ui";
import type { ExpansionDraftSetupTeam } from "../../../common/types/gameAttributes.ts";
import { JERSEYS } from "../../../common/constants.ts";
import { ColorPicker } from "../../components/ColorPicker/index.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import { getGodModeWarnings } from "../NewLeague/UpsertTeamModal.tsx";

type Props = View<"expansionDraft">;

type TeamProps = {
	index: number;
	team: ExpansionDraftSetupTeam;
	props: Props;
	numTeamsByDid: Map<number, number>;
	multiTeamMode: boolean;
	godMode: boolean;
	edit: (i: number, field: string, value: string) => unknown;
	toggleControl: (i: number, checked: boolean) => unknown;
	remove: (i: number) => unknown;
};

const divisionLabel = (
	div: Props["divs"][number],
	confs: Props["confs"],
	count: number,
) => {
	const conf = confs.find((c) => c.cid === div.cid);
	return fill(copy.expansionDraft.divisionOption, {
		division: conf ? `${div.name} (${conf.name})` : div.name,
		teams: `${count} ${helpers.plural("team", count)}`,
	});
};

const Field = ({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
}) => (
	<FormField compact label={label}>
		<TextField
			label={label}
			placeholder={label}
			value={value}
			onChange={onChange}
		/>
	</FormField>
);

const NAME_FIELDS = [
	{ key: "region", label: copy.teamForm.region },
	{ key: "name", label: copy.teamForm.name },
	{ key: "abbrev", label: copy.teamForm.abbrev },
] as const;

const Colors = ({
	team,
	onChange,
}: Pick<TeamProps, "team"> & {
	onChange: (i: number, hex: string) => void;
}) => (
	<FormField compact label={copy.teamForm.colors}>
		<Cluster gap="sm">
			{([0, 1, 2] as const).map((j) => (
				<ColorPicker
					key={j}
					value={team.colors[j]}
					onChange={(hex) => onChange(j, hex)}
					style={{ minWidth: "3rem", minHeight: "2rem" }}
				/>
			))}
		</Cluster>
	</FormField>
);

type FieldsProps = Pick<TeamProps, "index" | "team" | "edit">;

const NameFields = ({ index, team, edit }: FieldsProps) => (
	<Cluster gap="md">
		{NAME_FIELDS.map(({ key, label }) => (
			<Field
				key={key}
				label={label}
				value={team[key]}
				onChange={(value) => edit(index, key, value)}
			/>
		))}
	</Cluster>
);

const DivisionOptions = ({
	props,
	numTeamsByDid,
}: Pick<TeamProps, "props" | "numTeamsByDid">) =>
	props.divs.map((div) => (
		<option key={div.did} value={div.did}>
			{divisionLabel(div, props.confs, numTeamsByDid.get(div.did) ?? 0)}
		</option>
	));

const DivisionField = (team: TeamProps) => (
	<FormField compact label={copy.teamForm.division}>
		<Select
			aria-label={copy.teamForm.division}
			value={team.team.did}
			onChange={(e) => team.edit(team.index, "did", e.target.value)}
		>
			<DivisionOptions {...team} />
		</Select>
	</FormField>
);

const SizeFields = ({ index, team, edit }: FieldsProps) => (
	<Cluster gap="md">
		<Field
			label={copy.teamForm.population}
			value={team.pop}
			onChange={(value) => edit(index, "pop", value)}
		/>
		<Field
			label={copy.teamForm.stadiumCapacity}
			value={team.stadiumCapacity}
			onChange={(value) => edit(index, "stadiumCapacity", value)}
		/>
	</Cluster>
);

const LogoFields = ({ index, team, edit }: FieldsProps) => (
	<>
		<Field
			label={copy.teamForm.logoUrl}
			value={team.imgURL ?? ""}
			onChange={(value) => edit(index, "imgURL", value)}
		/>
		<Field
			label={copy.teamForm.smallLogo}
			value={team.imgURLSmall ?? ""}
			onChange={(value) => edit(index, "imgURLSmall", value)}
		/>
	</>
);

const JerseyField = ({ index, team, edit }: FieldsProps) => (
	<FormField compact label={copy.teamForm.jersey}>
		<Select
			aria-label={copy.teamForm.jersey}
			value={team.jersey}
			onChange={(e) => edit(index, "jersey", e.target.value)}
		>
			{helpers.entries(JERSEYS).map(([jersey, name]) => (
				<option key={jersey} value={jersey}>
					{name}
				</option>
			))}
		</Select>
	</FormField>
);

const LookFields = (fields: FieldsProps) => (
	<Cluster gap="md">
		<Colors
			team={fields.team}
			onChange={(j, hex) => fields.edit(fields.index, `colors${j}`, hex)}
		/>
		<JerseyField {...fields} />
	</Cluster>
);

const TeamFields = (team: TeamProps) => (
	<>
		<NameFields {...team} />
		<DivisionField {...team} />
		<SizeFields {...team} />
		<LogoFields {...team} />
		<LookFields {...team} />
	</>
);

export const godModeWarningsOf = (
	team: ExpansionDraftSetupTeam,
	props: Props,
	godMode: boolean,
) =>
	godMode
		? []
		: getGodModeWarnings({ t: team, godModeLimits: props.godModeLimits });

export const teamTitle = (team: ExpansionDraftSetupTeam) =>
	`${team.region} ${team.name}`.trim() || copy.expansionDraft.newTeam;

export const GodModeLink = () => (
	<a href={helpers.leagueUrl(["god_mode"])}>{copy.expansionDraft.godMode}</a>
);

const Warning = ({ warnings }: { warnings: string[] }) => (
	<Text tone="alert" as="p">
		{richInline(copy.expansionDraft.godModeWarning, {
			warnings: warnings.join(copy.expansionDraft.warningJoiner),
			link: <GodModeLink />,
		})}
	</Text>
);

const ControlToggle = (team: TeamProps) => (
	<Checkbox
		label={
			team.multiTeamMode
				? copy.expansionDraft.addToMultiTeam
				: copy.expansionDraft.switchToTeam
		}
		checked={team.team.takeControl}
		onChange={(checked) => team.toggleControl(team.index, checked)}
	/>
);

export const TeamSection = (team: TeamProps) => {
	const warnings = godModeWarningsOf(team.team, team.props, team.godMode);
	return (
		<Stack gap="md">
			<Cluster spread>
				<SectionHeading>{teamTitle(team.team)}</SectionHeading>
				<Button variant="quiet" onClick={() => team.remove(team.index)}>
					{copy.expansionDraft.removeTeam}
				</Button>
			</Cluster>
			<TeamFields {...team} />
			<ControlToggle {...team} />
			{warnings.length > 0 ? <Warning warnings={warnings} /> : null}
		</Stack>
	);
};
