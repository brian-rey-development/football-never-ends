import { toolPage } from "../../components/ToolFrame.tsx";
import type { View } from "@fne/contract";
import { copy, fill } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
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
import { RatingsColumn } from "./RatingsColumn.tsx";
import { useCustomizePlayerState } from "./useCustomizePlayerState.ts";

const GodModeWarning = () => (
	<p className="alert alert-warning d-inline-block">
		{richInline(copy.customizePlayer.godModeWarning, {
			link: (
				<a href={helpers.leagueUrl(["god_mode"])}>
					{copy.customizePlayer.godModeLink}
				</a>
			),
		})}
	</p>
);

const Intro = ({ isNew }: { isNew: boolean }) => (
	<p>
		{fill(copy.customizePlayer.intro, {
			action: isNew
				? copy.customizePlayer.introCreate
				: copy.customizePlayer.introEdit,
		})}
	</p>
);

type FormState = ReturnType<typeof useCustomizePlayerState>;

const ContractMoodRow = ({
	form,
	props,
}: {
	form: FormState;
	props: View<"customizePlayer">;
}) => {
	const { godMode, state, handleChange, updateP } = form;
	const section = { p: state.p, godMode, handleChange, updateP };

	return (
		<div className="row">
			<ContractField
				state={state}
				setState={form.setState}
				godMode={godMode}
				canBeVariable={form.canBeVariable}
				contractVariable={form.contractVariable}
				contractStart={props.contractSeasons.start}
				handleChange={handleChange}
				onToggleVariable={form.handleContractVariableChange}
			/>
			{props.playerMoodTraits ? <MoodTraitsField {...section} /> : null}
			<CustomMoodItemsField {...section} />
		</div>
	);
};

const AttributesColumn = ({
	form,
	props,
}: {
	form: FormState;
	props: View<"customizePlayer">;
}) => {
	const { godMode, state, handleChange, updateP, autoPos } = form;
	const { teams } = props;
	const section = { p: state.p, godMode, handleChange, updateP };

	return (
		<div className="col-md-7 mb-3">
			<h2>{copy.customizePlayer.attributes}</h2>

			<div className="row">
				<NameFields {...section} teams={teams} />
				<PositionJerseyFields {...section} autoPos={autoPos} tid={form.tid} />
				<OriginFields {...section} />
				<DraftFields
					{...section}
					teams={teams}
					season={form.season}
					phase={form.phase}
				/>
				<HealthFields {...section} />
			</div>
			<ContractMoodRow form={form} props={props} />

			<AppearanceSection
				{...section}
				appearanceOption={state.appearanceOption}
				onChangeOption={form.handleChangeAppearanceOption}
				randomizeFace={form.randomizeFace}
			/>
		</div>
	);
};

const CustomizePlayer = (props: View<"customizePlayer">) => {
	const form = useCustomizePlayerState(props);
	const { godMode, state, handleChange, updateP, autoPos } = form;
	const { originalTid, playersRelativesList } = props;
	const section = { p: state.p, godMode, handleChange, updateP };

	const title =
		originalTid === undefined
			? copy.customizePlayer.createTitle
			: copy.customizePlayer.editTitle;

	useTitleBar({
		hideBar: true,
		title,
	});

	return (
		<>
			{!godMode ? <GodModeWarning /> : null}

			<Intro isNew={originalTid === undefined} />

			<form onSubmit={form.handleSubmit}>
				<div className="row">
					<AttributesColumn form={form} props={props} />

					<div className="col-md-5 mb-3">
						<RatingsColumn
							{...section}
							autoPos={autoPos}
							playersRelativesList={playersRelativesList}
							adjustRatings={form.adjustRatings}
						/>
					</div>
				</div>

				<div className="text-center">
					<button
						type="submit"
						className="btn btn-primary btn-lg"
						disabled={state.saving}
					>
						{title}
					</button>
				</div>
			</form>
		</>
	);
};

export default toolPage(CustomizePlayer, (props: View<"customizePlayer">) => ({
	context: copy.customizePlayer.context,
	title:
		props.originalTid === undefined
			? copy.customizePlayer.createTitle
			: copy.customizePlayer.editTitle,
}));
