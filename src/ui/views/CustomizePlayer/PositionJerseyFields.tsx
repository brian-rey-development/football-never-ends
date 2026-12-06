import {
	Button,
	Cluster,
	FormField,
	FieldGroup,
	FormGrid,
	Select,
	Text,
	TextField,
	TextLink,
} from "@fne/ui";
import { NOT_REAL_POSITIONS, PLAYER } from "../../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { bindValue } from "./bindValue.ts";
import type { SectionProps } from "./formState.ts";
import { useJerseyNumberConflictInfo } from "./useJerseyNumberConflictInfo.ts";

const NO_PLACEHOLDER = "";

type PositionProps = SectionProps & { autoPos: string };
type JerseyProps = PositionProps & { tid: number };

const PositionField = ({
	p,
	godMode,
	handleChange,
	autoPos,
}: PositionProps) => (
	<FormField
		label={copy.terms.position.label}
		tip={copy.customizePlayer.positionTip}
	>
		<Select
			onChange={handleChange.bind(null, "root", "pos")}
			value={p.pos ?? "auto"}
			disabled={!godMode && p.tid !== PLAYER.RETIRED}
		>
			<option value="auto">
				{copy.customizePlayer.auto}
				{autoPos !== undefined ? ` (${autoPos})` : null}
			</option>
			{POSITIONS.filter((pos) => !NOT_REAL_POSITIONS.has(pos)).map((pos) => {
				return (
					<option key={pos} value={pos}>
						{pos}
					</option>
				);
			})}
		</Select>
	</FormField>
);

type ConflictInfo = ReturnType<typeof useJerseyNumberConflictInfo>;

const conflictText = (info: NonNullable<ConflictInfo>) => {
	if (info.type === "player") {
		return richInline(copy.customizePlayer.conflictsWith, {
			player: (
				<TextLink href={helpers.leagueUrl(["player", info.pid])}>
					{info.name}
				</TextLink>
			),
		});
	}
	return info.type === "retiredJerseyNumber"
		? copy.customizePlayer.retiredJersey
		: copy.customizePlayer.conflictsMultiple;
};

const RandomJerseyButton = ({
	p,
	tid,
	autoPos,
	handleChange,
}: Omit<JerseyProps, "godMode" | "updateP">) => (
	<Button
		onClick={async () => {
			const jerseyNumber = await toWorker("main", "getRandomJerseyNumber", {
				pid: p.pid,
				tid,
				pos: p.pos ?? autoPos,
			});

			// Ugly, but needed for easy updating in root and stats
			handleChange("root", "jerseyNumber", {
				target: { value: jerseyNumber ?? "" },
			});
		}}
		title={copy.customizePlayer.randomJerseyTip}
	>
		{copy.customizePlayer.random}
	</Button>
);

const JerseyField = (props: JerseyProps) => {
	const { p, handleChange } = props;
	const jerseyNumber = helpers.getJerseyNumber(p) || "";
	const conflictInfo = useJerseyNumberConflictInfo(
		p.pid,
		props.tid,
		jerseyNumber,
	);

	return (
		<FieldGroup
			label={copy.customizePlayer.jerseyNumber}
			hint={
				conflictInfo ? (
					<Text tone="alert" as="span">
						{conflictText(conflictInfo)}
					</Text>
				) : undefined
			}
		>
			<Cluster>
				<TextField
					label={copy.customizePlayer.jerseyNumber}
					placeholder={NO_PLACEHOLDER}
					value={jerseyNumber}
					onChange={bindValue(handleChange, "root", "jerseyNumber")}
				/>
				<RandomJerseyButton {...props} />
			</Cluster>
		</FieldGroup>
	);
};

export const PositionJerseyFields = (props: JerseyProps) => (
	<FormGrid columns={2}>
		<PositionField {...props} />
		<JerseyField {...props} />
	</FormGrid>
);
