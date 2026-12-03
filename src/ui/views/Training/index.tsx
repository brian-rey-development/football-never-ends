import { signed } from "@fne/kernel";
import type { ReactNode } from "react";
import type { TrainingPlan } from "../../../common/executiveTypes.ts";
import type { View } from "@fne/contract";
import { getCols } from "../../util/getCols.ts";
import {
	Button,
	EmptyState,
	EntityHeader,
	Grid,
	Page,
	Pairs,
	Panel,
	Segmented,
	Select,
	Slope,
	StatGrid,
	Text,
	type StatItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import { GradeRow } from "../Staff/parts.tsx";

type Props = View<"training">;

const SLOPE_HEIGHT = 300;
const PERCENT = 100;
const FOCUS_BOOST = 0.25;
const DEVELOPED_RATINGS = 20;

const signedPercent = (share: number) =>
	`${signed(share * PERCENT, 1, { trim: true })}%`;

const ratingName = (key: string) => getCols([`rating:${key}`])[0]?.desc ?? key;

const savePlan = (plan: TrainingPlan) =>
	toWorker("main", "setTrainingPlan", plan);

const FocusSelect = ({ plan, foci }: Pick<Props, "plan" | "foci">) => (
	<Select
		value={plan.focus}
		onChange={(e) =>
			void savePlan({
				...plan,
				focus: e.target.value as TrainingPlan["focus"],
			})
		}
	>
		{foci.map((f) => (
			<option key={f.focus} value={f.focus}>
				{copy.training.foci[f.focus]}
			</option>
		))}
	</Select>
);

const IntensityControl = ({ plan }: Pick<Props, "plan">) => (
	<Segmented
		label={copy.training.plan.intensity}
		items={(["light", "normal", "hard"] as const).map((id) => ({
			id,
			label: copy.training.intensities[id],
		}))}
		value={plan.intensity}
		onChange={(intensity) => void savePlan({ ...plan, intensity })}
	/>
);

const Control = ({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) => (
	<div className="st-field">
		<span className="st-field-label">{label}</span>
		{children}
	</div>
);

const PlanControls = ({ plan, foci }: Pick<Props, "plan" | "foci">) => {
	const ratings = foci.find((f) => f.focus === plan.focus)?.ratings ?? [];
	return (
		<>
			<div className="st-controls">
				<Control label={copy.training.plan.focus}>
					<FocusSelect plan={plan} foci={foci} />
				</Control>
				<Control label={copy.training.plan.intensity}>
					<IntensityControl plan={plan} />
				</Control>
			</div>
			<div className="st-section">
				<Pairs
					rows={[
						[
							{
								label: copy.training.plan.focusRatings,
								value:
									ratings.length > 0
										? ratings.map(ratingName).join(", ")
										: copy.training.plan.allRatings,
							},
						],
					]}
				/>
			</div>
		</>
	);
};

const effectItems = ({ plan, foci, intensities }: Props): StatItem[] => {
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

const PlanPanel = (props: Props) => (
	<Panel
		title={copy.training.plan.title}
		sub={props.custom ? copy.training.plan.yours : copy.training.plan.coachs}
		span={7}
	>
		<PlanControls plan={props.plan} foci={props.foci} />
		<div className="st-section">
			<StatGrid size="sm" columns={4} items={effectItems(props)} />
		</div>
		<Text tone="sub" as="p" className="st-section">
			{copy.training.plan.applies}
		</Text>
	</Panel>
);

const CoachPanel = ({
	coach,
	suggested,
}: Pick<Props, "coach" | "suggested">) => (
	<Panel title={copy.training.coach.title} span={5}>
		{coach ? (
			<>
				<p className="st-person-name">
					<a href={helpers.leagueUrl(["coach", coach.eid])}>
						{fullName(coach)}
					</a>
				</p>
				<dl className="st-rows">
					<GradeRow
						label={copy.training.coach.development}
						grade={coach.development}
						field={coach.gradedAmong}
					/>
				</dl>
				<div className="st-section">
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
				</div>
				<div className="st-actions">
					<Button onClick={() => void savePlan(suggested)}>
						{copy.training.plan.useCoach}
					</Button>
				</div>
			</>
		) : (
			<EmptyState>{copy.training.coach.none}</EmptyState>
		)}
	</Panel>
);

const CampPanel = ({
	camp,
	campSeason,
}: Pick<Props, "camp" | "campSeason">) => (
	<Panel
		title={copy.training.camp.title}
		sub={fill(copy.training.camp.sub, { season: campSeason })}
		span={12}
	>
		{camp.length > 1 ? (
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
		) : (
			<EmptyState>{copy.training.camp.empty}</EmptyState>
		)}
	</Panel>
);

const Training = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.training.pageTitle, hideBar: true });
	const info = teamInfoCache[userTid];
	return (
		<Page accent={teamAccentVars(info?.colors ?? [])}>
			<EntityHeader
				context={info ? `${info.region} ${info.name}` : undefined}
				title={copy.training.title}
			/>
			<Grid>
				<PlanPanel {...props} />
				<CoachPanel coach={props.coach} suggested={props.suggested} />
				<CampPanel camp={props.camp} campSeason={props.campSeason} />
			</Grid>
		</Page>
	);
};

export default Training;
