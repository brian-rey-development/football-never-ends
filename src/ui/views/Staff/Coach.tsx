import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	ButtonLink,
	Dialog,
	EmptyState,
	Pairs,
	Panel,
	recordText,
	SectionHeading,
	Stack,
	Text,
	TextLink,
	Tip,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import { GradeBars, gradeRow } from "./parts.tsx";

type Props = View<"staff">;
type Coach = NonNullable<Props["coach"]>;

const TEXT = copy.staff.coach;
const SKILLS = [
	"offense",
	"development",
	"defense",
	"talentEvaluation",
] as const;

const jobText = ({ won, lost, tied, seasons }: Coach["job"]) => {
	if (won + lost + tied === 0) {
		return TEXT.noGames;
	}
	const record = recordText(won, lost, tied);
	return seasons === 1
		? fill(TEXT.recordValueOne, { record })
		: fill(TEXT.recordValue, { record, seasons });
};

const facts = (coach: Coach) => [
	{
		label: TEXT.name,
		value: (
			<TextLink href={helpers.leagueUrl(["coach", coach.eid])}>
				{fullName(coach)}
			</TextLink>
		),
	},
	{ label: TEXT.since, value: coach.since },
	{
		label: TEXT.offense,
		value: copy.staffTerms.offenseShort[coach.scheme.offense],
	},
	{
		label: TEXT.defense,
		value: copy.staffTerms.defenseShort[coach.scheme.defense],
	},
	{ label: TEXT.record, value: jobText(coach.job) },
];

// A hidden skill read as one to five segments with its place among the league's coaches, never as a number
const Assessment = ({ coach }: { coach: Coach }) => (
	<Stack gap="sm">
		<SectionHeading>
			<Tip tip={copy.staffTerms.grades.tip}>{copy.staff.grades.title}</Tip>
		</SectionHeading>
		<GradeBars
			label={copy.staff.grades.title}
			rows={SKILLS.map((skill) =>
				gradeRow(
					skill,
					copy.staffTerms.grades[skill],
					coach.grades?.[skill],
					coach.gradedAmong,
				),
			)}
		/>
	</Stack>
);

const DismissDialog = ({
	coach,
	open,
	onClose,
}: {
	coach: Coach;
	open: boolean;
	onClose: () => void;
}) => {
	const [error, setError] = useState<string>();
	const dismiss = async () => {
		const result = await toWorker("main", "fireHeadCoach", undefined);
		if (!result.ok) {
			setError(result.error);
			return;
		}
		onClose();
		await realtimeUpdate(["team"]);
	};
	return (
		<Dialog
			open={open}
			onClose={onClose}
			title={fill(TEXT.fireTitle, { name: fullName(coach) })}
			footer={
				<>
					<Button onClick={onClose}>{TEXT.cancel}</Button>
					<Button variant="danger" onClick={() => void dismiss()}>
						{TEXT.fireConfirm}
					</Button>
				</>
			}
		>
			<p>{error ?? TEXT.fireBody}</p>
		</Dialog>
	);
};

const Vacant = () => (
	<Panel
		title={TEXT.title}
		actions={
			<ButtonLink variant="primary" href={helpers.leagueUrl(["coaches"])}>
				{TEXT.hire}
			</ButtonLink>
		}
	>
		<Stack gap="sm">
			<EmptyState>{TEXT.none}</EmptyState>
			<Text tone="sub" as="p">
				{TEXT.noneNote}
			</Text>
		</Stack>
	</Panel>
);

// Whether to keep or replace the head coach: who he is, his record in the job and how the league grades him, with the dismissal beside it
export const HeadCoachPanel = (props: Props) => {
	const [dismissing, setDismissing] = useState(false);
	const { coach } = props;
	if (!coach) {
		return <Vacant />;
	}
	return (
		<Panel
			title={TEXT.title}
			actions={<Button onClick={() => setDismissing(true)}>{TEXT.fire}</Button>}
		>
			<Stack>
				<Pairs rows={facts(coach)} />
				<Assessment coach={coach} />
			</Stack>
			<DismissDialog
				coach={coach}
				open={dismissing}
				onClose={() => setDismissing(false)}
			/>
		</Panel>
	);
};
