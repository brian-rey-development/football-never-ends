import type { View } from "@fne/contract";
import {
	Button,
	DecisionFlowLayout,
	Notice,
	SectionHeading,
	Stack,
	TextLink,
} from "@fne/ui";
import { useId, type ReactNode } from "react";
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

const Section = ({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) => (
	<Stack gap="md">
		<SectionHeading>{title}</SectionHeading>
		{children}
	</Stack>
);

const AttributesPanel = ({ form, props }: ScreenProps) => {
	const section = sectionOf(form);
	return (
		<Section title={copy.customizePlayer.attributes}>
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
		</Section>
	);
};

const ContractPanel = ({ form, props }: ScreenProps) => (
	<Section title={copy.terms.contract.label}>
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
	</Section>
);

const MoodPanel = ({ form, props }: ScreenProps) => {
	const section = sectionOf(form);
	return (
		<Section title={copy.customizePlayer.mood}>
			<Stack>
				{props.playerMoodTraits ? <MoodTraitsField {...section} /> : null}
				<CustomMoodItemsField {...section} />
			</Stack>
		</Section>
	);
};

const AppearancePanel = ({ form }: Pick<ScreenProps, "form">) => (
	<Section title={copy.customizePlayer.appearance}>
		<AppearanceSection
			{...sectionOf(form)}
			appearanceOption={form.state.appearanceOption}
			onChangeOption={form.handleChangeAppearanceOption}
			randomizeFace={form.randomizeFace}
		/>
	</Section>
);

const RatingsAndRelatives = ({ form, props }: ScreenProps) => (
	<>
		<RatingsPanel
			{...sectionOf(form)}
			autoPos={form.autoPos}
			adjustRatings={form.adjustRatings}
		/>
		<Section title={copy.customizePlayer.relativesHeading}>
			<RelativesForm
				handleChange={form.handleChange}
				initialPlayers={props.playersRelativesList}
				relatives={form.state.p.relatives}
			/>
		</Section>
	</>
);

const CustomizePlayer = (props: View<"customizePlayer">) => {
	const form = useCustomizePlayerState(props);
	const title =
		props.originalTid === undefined
			? copy.customizePlayer.createTitle
			: copy.customizePlayer.editTitle;

	const formId = useId();
	return (
		<DecisionFlowLayout
			header={{ title, meta: copy.customizePlayer.intro }}
			actions={
				<Button
					type="submit"
					form={formId}
					variant="primary"
					busy={form.state.saving}
				>
					{title}
				</Button>
			}
		>
			<form id={formId} onSubmit={form.handleSubmit}>
				<Stack gap="lg">
					{form.godMode ? null : <GodModeNotice />}
					<AttributesPanel form={form} props={props} />
					<ContractPanel form={form} props={props} />
					<MoodPanel form={form} props={props} />
					<AppearancePanel form={form} />
					<RatingsAndRelatives form={form} props={props} />
				</Stack>
			</form>
		</DecisionFlowLayout>
	);
};

export default CustomizePlayer;
