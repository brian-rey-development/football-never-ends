import { signed } from "@fne/kernel";
import { useState } from "react";
import type { TrainingPlan } from "../../../common/executiveTypes.ts";
import type { View } from "@fne/contract";
import { getCols } from "../../util/getCols.ts";
import {
	Button,
	DecisionFlowLayout,
	EmptyState,
	FormField,
	Pairs,
	RadioGroup,
	SectionHeading,
	Select,
	Slope,
	Stack,
	StatGrid,
	Text,
	TextLink,
	teamAccentVars,
	type StatItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import { GradeBars, gradeRow } from "../Staff/parts.tsx";

type Props = View<"training">;

const SLOPE_HEIGHT = 240;
const PERCENT = 100;
const FOCUS_BOOST = 0.25;
const DEVELOPED_RATINGS = 20;
const INTENSITIES = ["light", "normal", "hard"] as const;

const signedPercent = (share: number) =>
	`${signed(share * PERCENT, 1, { trim: true })}%`;

const ratingName = (key: string) => getCols([`rating:${key}`])[0]?.desc ?? key;

const samePlan = (a: TrainingPlan, b: TrainingPlan) =>
	a.focus === b.focus && a.intensity === b.intensity;

const effectItems = (
	plan: TrainingPlan,
	{ foci, intensities }: Pick<Props, "foci" | "intensities">,
): StatItem[] => {
	const count = foci.find((f) => f.focus === plan.focus)?.ratings.length ?? 0;
	const level = intensities.find((i) => i.intensity === plan.intensity);
	const cost =
		count === 0 ? 0 : (FOCUS_BOOST * count) / (DEVELOPED_RATINGS - count);
	return [
		{
			label: copy.training.effects.focus,
			value: signedPercent(count === 0 ? 0 : FOCUS_BOOST),
			note: copy.training.effects.focusNote,
		},
		{
			label: copy.training.effects.other,
			value: signedPercent(-cost),
			note: copy.training.effects.otherNote,
		},
		{
			label: copy.training.effects.overall,
			value: signedPercent(level?.development ?? 0),
			note: copy.training.effects.overallNote,
		},
		{
			label: copy.training.effects.injuries,
			value: signedPercent((level?.injury ?? 1) - 1),
			note: copy.training.effects.injuriesNote,
		},
	];
};

const SuggestedPlan = ({ suggested }: Pick<Props, "suggested">) => (
	<Pairs
		rows={[
			[
				{
					label: copy.training.coach.focus,
					value: copy.training.foci[suggested.focus],
				},
				{
					label: copy.training.coach.intensity,
					value: copy.training.intensities[suggested.intensity],
				},
			],
		]}
	/>
);

const DEVELOPED = ["quarterbacks", "defense", "others"] as const;

const developmentRows = (coach: NonNullable<Props["coach"]>) =>
	DEVELOPED.map((group) => {
		const { person, grade, gradedAmong } = coach[group];
		return {
			...gradeRow(group, copy.training.coach[group], grade, gradedAmong),
			note: person && (
				<TextLink href={helpers.leagueUrl(["coach", person.eid])}>
					{fullName(person)}
				</TextLink>
			),
		};
	});

const CoachSection = ({
	coach,
	suggested,
}: Pick<Props, "coach" | "suggested">) => (
	<>
		<SectionHeading>{copy.training.coach.title}</SectionHeading>
		{coach ? (
			<Stack>
				<GradeBars
					label={copy.training.coach.title}
					rows={developmentRows(coach)}
				/>
				<SuggestedPlan suggested={suggested} />
			</Stack>
		) : (
			<EmptyState>{copy.training.coach.none}</EmptyState>
		)}
	</>
);

const CampSection = ({
	camp,
	campSeason,
}: Pick<Props, "camp" | "campSeason">) => (
	<>
		<SectionHeading>{copy.training.camp.title}</SectionHeading>
		{camp.length > 1 ? (
			<Stack gap="sm">
				<Text tone="sub" as="p">
					{fill(copy.training.camp.sub, { season: campSeason })}
				</Text>
				<Slope
					items={camp.map((row) => ({
						id: row.group,
						label: copy.training.camp.groups[row.group],
						before: row.before,
						after: row.after,
					}))}
					beforeTitle={copy.training.camp.before}
					afterTitle={copy.training.camp.after}
					format={(v) => v.toFixed(1)}
					height={SLOPE_HEIGHT}
					label={copy.training.camp.label}
				/>
			</Stack>
		) : (
			<EmptyState>{copy.training.camp.empty}</EmptyState>
		)}
	</>
);

type Draft = {
	plan: TrainingPlan;
	setPlan: (plan: TrainingPlan) => void;
};

const focusHint = (ratings: readonly string[]) =>
	ratings.length > 0
		? `${copy.training.plan.focusRatings} ${ratings.map(ratingName).join(", ")}`
		: copy.training.plan.allRatings;

const FocusSelect = ({ plan, setPlan, foci }: Draft & Pick<Props, "foci">) => (
	<FormField
		label={copy.training.plan.focus}
		hint={focusHint(foci.find((f) => f.focus === plan.focus)?.ratings ?? [])}
	>
		<Select
			value={plan.focus}
			onChange={(e) =>
				setPlan({
					...plan,
					focus:
						foci.find((f) => f.focus === e.target.value)?.focus ?? plan.focus,
				})
			}
		>
			{foci.map((f) => (
				<option key={f.focus} value={f.focus}>
					{copy.training.foci[f.focus]}
				</option>
			))}
		</Select>
	</FormField>
);

const ControlsSection = (props: Draft & Pick<Props, "foci">) => (
	<>
		<SectionHeading>{copy.training.plan.settings}</SectionHeading>
		<Stack gap="lg">
			<FocusSelect {...props} />
			<RadioGroup
				label={copy.training.plan.intensity}
				options={INTENSITIES.map((id) => ({
					id,
					label: copy.training.intensities[id],
					hint: copy.training.intensityHints[id],
				}))}
				value={props.plan.intensity}
				onChange={(intensity) => props.setPlan({ ...props.plan, intensity })}
			/>
		</Stack>
	</>
);

const EffectSection = ({
	plan,
	...rest
}: { plan: TrainingPlan } & Pick<Props, "foci" | "intensities">) => (
	<>
		<SectionHeading>{copy.training.effects.title}</SectionHeading>
		<Stack gap="sm">
			<StatGrid size="sm" columns={4} items={effectItems(plan, rest)} />
			<Text tone="sub" as="p">
				{copy.training.plan.applies}
			</Text>
		</Stack>
	</>
);

const useDraft = (saved: TrainingPlan) => {
	const [plan, setPlan] = useState(saved);
	const [saving, setSaving] = useState(false);
	const save = async () => {
		setSaving(true);
		await toWorker("main", "setTrainingPlan", plan);
		setSaving(false);
	};
	return { plan, setPlan, saving, save, changed: !samePlan(plan, saved) };
};

const coachBlock = (props: Props, draft: TrainingPlan) => {
	if (!props.coach) {
		return copy.training.plan.noCoach;
	}
	return samePlan(draft, props.suggested)
		? copy.training.plan.matchesCoach
		: undefined;
};

const Actions = ({
	props,
	draft,
}: {
	props: Props;
	draft: ReturnType<typeof useDraft>;
}) => {
	const blocked = coachBlock(props, draft.plan);
	return (
		<>
			<Button
				disabled={blocked !== undefined}
				reason={blocked ?? ""}
				onClick={() => draft.setPlan(props.suggested)}
			>
				{copy.training.plan.useCoach}
			</Button>
			<Button
				variant="primary"
				busy={draft.saving}
				disabled={!draft.changed}
				reason={copy.training.plan.saved}
				onClick={() => void draft.save()}
			>
				{copy.training.plan.save}
			</Button>
		</>
	);
};

const Training = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const info = teamInfoCache[userTid];
	const draft = useDraft(props.plan);
	return (
		<DecisionFlowLayout
			header={{
				title: copy.training.title,
				context: info ? `${info.region} ${info.name}` : undefined,
				facts: [
					{
						label: copy.training.plan.source,
						value: props.custom
							? copy.training.plan.yours
							: copy.training.plan.coachs,
					},
				],
				accent: teamAccentVars(info?.colors ?? []),
			}}
			title={copy.training.plan.title}
			actions={<Actions props={props} draft={draft} />}
		>
			<>
				<CoachSection coach={props.coach} suggested={props.suggested} />
				<CampSection camp={props.camp} campSeason={props.campSeason} />
				<ControlsSection
					plan={draft.plan}
					setPlan={draft.setPlan}
					foci={props.foci}
				/>
				<EffectSection
					plan={draft.plan}
					foci={props.foci}
					intensities={props.intensities}
				/>
			</>
		</DecisionFlowLayout>
	);
};

export default Training;
