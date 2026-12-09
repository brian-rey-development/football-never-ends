import { useState } from "react";
import {
	DisclosureButton,
	EmptyTrack,
	Grade,
	GradeSegments,
	Key,
	KeyGrade,
	KeyHead,
	Panel,
	ProgressStrip,
	RangeBar,
	Stack,
	Table,
	Tint,
	TrackFigure,
	type Column,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const TEXT = copy.designComponents.scoutingMarks;
const RANGE: [number, number] = [55, 70];
const REFERENCE = 62;
const STEP = 5;
const WEEKLY = 5;
const LEFT = 3;

// The same grade in a table cell, where the segments are narrower
const GRADE_COLUMNS: Column<number>[] = [
	{
		key: "grade",
		label: TEXT.gradeColumn,
		align: "left",
		cell: (grade) => <GradeSegments value={grade} />,
	},
];

export const ScoutingMarks = () => {
	const [open, setOpen] = useState(false);
	return (
		<Panel title={TEXT.title} meta={TEXT.meta} span={6}>
			<Stack gap="md">
				<TrackFigure text={TEXT.rangeFigures}>
					<RangeBar range={RANGE} step={STEP} reference={REFERENCE} />
				</TrackFigure>
				<EmptyTrack label={TEXT.emptyLabel} marker={REFERENCE} />
				<ProgressStrip total={WEEKLY} done={LEFT} label={TEXT.allowance} />
				<GradeSegments value={LEFT} />
				<Table
					columns={GRADE_COLUMNS}
					rows={[LEFT]}
					rowKey={(grade) => grade}
				/>
				<span>
					<Tint step={7}>{TEXT.tintTop}</Tint>{" "}
					<Tint step={1}>{TEXT.tintBottom}</Tint>
				</span>
				<DisclosureButton
					open={open}
					controls="scouting-marks-more"
					onToggle={() => setOpen(!open)}
				>
					{TEXT.disclosure}
				</DisclosureButton>
				<Key>
					<KeyHead>{TEXT.keyHead}</KeyHead>
					<KeyGrade sample={TEXT.gradeSample}>{TEXT.keyBand}</KeyGrade>
					<KeyGrade sample={TEXT.keySample} hideSample>
						{TEXT.keyAttribute}
					</KeyGrade>
				</Key>
				<span>
					<Grade>{TEXT.gradeSample}</Grade> {TEXT.gradeNote}
				</span>
			</Stack>
		</Panel>
	);
};
