import { Metric } from "@fne/ui";
import { moneyMillions } from "../../components/domain/money.ts";
import { copy, fill } from "../../copy.ts";
import { doneTasks, openTasks, urgentCount, type OfficeView } from "./model.ts";

const F = copy.office.figures;

const attentionNote = (urgent: number) =>
	urgent > 0
		? fill(copy.office.matters.urgentCount, { n: urgent })
		: F.noneUrgent;

const capMetric = (cap: NonNullable<OfficeView["cap"]>) => {
	const diff = cap.space - cap.average;
	return (
		<Metric
			key="cap"
			label={copy.terms.capSpace.label}
			value={moneyMillions(cap.space)}
			rank={{ rank: cap.rank, count: cap.teams, group: F.teams }}
			average={{
				diff,
				text: `${diff < 0 ? "−" : "+"}${moneyMillions(Math.abs(diff))}`,
				higherIsBetter: true,
			}}
		/>
	);
};

// What the week asks of the GM and where the cap stands, each with the context that makes it mean something
export const officeFigures = (view: OfficeView) => [
	<Metric
		key="matters"
		label={F.matters}
		value={view.matters.length}
		note={attentionNote(urgentCount(view.matters))}
	/>,
	...(view.cap ? [capMetric(view.cap)] : []),
	<Metric
		key="tasks"
		label={copy.office.tasks.title}
		value={openTasks(view.tasks).length}
		note={fill(F.completed, { n: doneTasks(view.tasks).length })}
	/>,
];
