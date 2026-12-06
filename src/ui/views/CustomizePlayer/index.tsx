import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	Grid,
	GridColumn,
	Notice,
	Page,
	PageHeader,
	Panel,
	Stack,
	TextLink,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import { AppearanceSection } from "./AppearanceSection.tsx";
import { ContractField } from "./ContractField.tsx";
import { DraftFields } from "./DraftFields.tsx";
import { HealthFields } from "./HealthFields.tsx";
import { CustomMoodItemsField, MoodTraitsField } from "./MoodFields.tsx";
import { NameFields } from "./NameFields.tsx";
import { OriginFields } from "./OriginFields.tsx";
import { PositionJerseyFields } from "./PositionJerseyFields.tsx";
import { RatingsPanel } from "./RatingsColumn.tsx";
import RelativesForm from "./RelativesForm.tsx";
import { useCustomizePlayerState } from "./useCustomizePlayerState.ts";

type FormState = ReturnType<typeof useCustomizePlayerState>;
type ScreenProps = { form: FormState; props: View<"customizePlayer"> };

const sectionOf = (form: FormState) => ({
	p: form.state.p,
	godMode: form.godMode,
	handleChange: form.handleChange,
	updateP: form.updateP,
});

const GodModeNotice = () => (
	<Notice tone="warning">
		{richInline(copy.customizePlayer.godModeWarning, {
			link: (
				<TextLink href={helpers.leagueUrl(["god_mode"])}>
					{copy.customizePlayer.godModeLink}
				</TextLink>
			),
		})}
	</Notice>
);

const AttributesPanel = ({ form, props }: ScreenProps) => {
	const section = sectionOf(form);
	return (
		<Panel title={copy.customizePlayer.attributes}>
			<Stack>
				<NameFields {...section} teams={props.teams} />
				<PositionJerseyFields
					{...section}
					autoPos={form.autoPos}
					tid={form.tid}
				/>
				<OriginFields {...section} />
				<DraftFields
					{...section}
					teams={props.teams}
					season={form.season}
					phase={form.phase}
				/>
				<HealthFields {...section} />
			</Stack>
		</Panel>
	);
};

const ContractPanel = ({ form, props }: ScreenProps) => (
	<Panel title={copy.terms.contract.label}>
		<ContractField
			state={form.state}
			setState={form.setState}
			godMode={form.godMode}
			canBeVariable={form.canBeVariable}
			contractVariable={form.contractVariable}
			contractStart={props.contractSeasons.start}
			handleChange={form.handleChange}
			onToggleVariable={form.handleContractVariableChange}
		/>
	</Panel>
);

const MoodPanel = ({ form, props }: ScreenProps) => {
	const section = sectionOf(form);
	return (
		<Panel title={copy.customizePlayer.mood}>
			<Stack>
				{props.playerMoodTraits ? <MoodTraitsField {...section} /> : null}
				<CustomMoodItemsField {...section} />
			</Stack>
		</Panel>
	);
};

const AppearancePanel = ({ form }: Pick<ScreenProps, "form">) => (
	<Panel title={copy.customizePlayer.appearance}>
		<AppearanceSection
			{...sectionOf(form)}
			appearanceOption={form.state.appearanceOption}
			onChangeOption={form.handleChangeAppearanceOption}
			randomizeFace={form.randomizeFace}
		/>
	</Panel>
);

const RatingsAndRelatives = ({ form, props }: ScreenProps) => (
	<>
		<RatingsPanel
			{...sectionOf(form)}
			autoPos={form.autoPos}
			adjustRatings={form.adjustRatings}
		/>
		<Panel title={copy.customizePlayer.relativesHeading}>
			<RelativesForm
				handleChange={form.handleChange}
				initialPlayers={props.playersRelativesList}
				relatives={form.state.p.relatives}
			/>
		</Panel>
	</>
);

const CustomizePlayer = (props: View<"customizePlayer">) => {
	const form = useCustomizePlayerState(props);
	const title =
		props.originalTid === undefined
			? copy.customizePlayer.createTitle
			: copy.customizePlayer.editTitle;

	return (
		<Page>
			<PageHeader title={title} meta={copy.customizePlayer.intro} />
			{form.godMode ? null : <GodModeNotice />}
			<form onSubmit={form.handleSubmit}>
				<Stack>
					<Grid>
						<GridColumn span={7}>
							<AttributesPanel form={form} props={props} />
							<ContractPanel form={form} props={props} />
							<MoodPanel form={form} props={props} />
							<AppearancePanel form={form} />
						</GridColumn>
						<GridColumn span={5}>
							<RatingsAndRelatives form={form} props={props} />
						</GridColumn>
					</Grid>
					<Cluster>
						<Button
							type="submit"
							variant="primary"
							disabled={form.state.saving}
						>
							{title}
						</Button>
					</Cluster>
				</Stack>
			</form>
		</Page>
	);
};

export default CustomizePlayer;
