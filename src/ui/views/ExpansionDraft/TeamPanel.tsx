import type { View } from "@fne/contract";
import {
	Button,
	Checkbox,
	Cluster,
	LabeledField,
	Panel,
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
	edit: (i: number, field: string, value: string) => void;
	toggleControl: (i: number, checked: boolean) => void;
	remove: (i: number) => void;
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
	<LabeledField label={label}>
		<TextField
			label={label}
			placeholder={label}
			value={value}
			onChange={onChange}
		/>
	</LabeledField>
);

const Colors = ({
	team,
	onChange,
}: Pick<TeamProps, "team"> & {
	onChange: (i: number, hex: string) => void;
}) => (
	<LabeledField label={copy.teamForm.colors}>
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
	</LabeledField>
);

const TeamFields = ({ index, team, props, numTeamsByDid, edit }: TeamProps) => {
	const set = (field: string) => (value: string) => edit(index, field, value);
	return (
		<Stack gap="md">
			<Cluster gap="md">
				<Field
					label={copy.teamForm.region}
					value={team.region}
					onChange={set("region")}
				/>
				<Field
					label={copy.teamForm.name}
					value={team.name}
					onChange={set("name")}
				/>
				<Field
					label={copy.teamForm.abbrev}
					value={team.abbrev}
					onChange={set("abbrev")}
				/>
			</Cluster>
			<LabeledField label={copy.teamForm.division}>
				<Select
					aria-label={copy.teamForm.division}
					value={team.did}
					onChange={(e) => set("did")(e.target.value)}
				>
					{props.divs.map((div) => (
						<option key={div.did} value={div.did}>
							{divisionLabel(div, props.confs, numTeamsByDid.get(div.did) ?? 0)}
						</option>
					))}
				</Select>
			</LabeledField>
			<Cluster gap="md">
				<Field
					label={copy.teamForm.population}
					value={team.pop}
					onChange={set("pop")}
				/>
				<Field
					label={copy.teamForm.stadiumCapacity}
					value={team.stadiumCapacity}
					onChange={set("stadiumCapacity")}
				/>
			</Cluster>
			<Field
				label={copy.teamForm.logoUrl}
				value={team.imgURL ?? ""}
				onChange={set("imgURL")}
			/>
			<Field
				label={copy.teamForm.smallLogo}
				value={team.imgURLSmall ?? ""}
				onChange={set("imgURLSmall")}
			/>
			<Cluster gap="md">
				<Colors
					team={team}
					onChange={(j, hex) => edit(index, `colors${j}`, hex)}
				/>
				<LabeledField label={copy.teamForm.jersey}>
					<Select
						aria-label={copy.teamForm.jersey}
						value={team.jersey}
						onChange={(e) => set("jersey")(e.target.value)}
					>
						{helpers.entries(JERSEYS).map(([jersey, name]) => (
							<option key={jersey} value={jersey}>
								{name}
							</option>
						))}
					</Select>
				</LabeledField>
			</Cluster>
		</Stack>
	);
};

export const godModeWarningsOf = (
	team: ExpansionDraftSetupTeam,
	props: Props,
	godMode: boolean,
) =>
	godMode
		? []
		: getGodModeWarnings({ t: team, godModeLimits: props.godModeLimits });

const teamTitle = (team: ExpansionDraftSetupTeam) =>
	`${team.region} ${team.name}`.trim() || copy.expansionDraft.newTeam;

export const TeamPanel = (team: TeamProps) => {
	const warnings = godModeWarningsOf(team.team, team.props, team.godMode);
	return (
		<Panel
			title={teamTitle(team.team)}
			span={4}
			actions={
				<Button onClick={() => team.remove(team.index)}>
					{copy.expansionDraft.removeTeam}
				</Button>
			}
		>
			<Stack gap="md">
				<TeamFields {...team} />
				<Checkbox
					label={
						team.multiTeamMode
							? copy.expansionDraft.addToMultiTeam
							: copy.expansionDraft.switchToTeam
					}
					checked={team.team.takeControl}
					onChange={(checked) => team.toggleControl(team.index, checked)}
				/>
				{warnings.length > 0 ? (
					<Text tone="alert" as="p">
						{richInline(copy.expansionDraft.godModeWarning, {
							warnings: warnings.join(copy.expansionDraft.warningJoiner),
							link: <GodModeLink />,
						})}
					</Text>
				) : null}
			</Stack>
		</Panel>
	);
};

export const GodModeLink = () => (
	<a href={helpers.leagueUrl(["god_mode"])}>{copy.expansionDraft.godMode}</a>
);
