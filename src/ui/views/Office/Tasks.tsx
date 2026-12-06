import { useState, type FormEvent } from "react";
import type { GmTask } from "../../../common/officeTypes.ts";
import {
	Button,
	SheetSection,
	TaskAdd,
	TaskCheck,
	TaskItem,
	TaskList,
	TaskRemove,
	Text,
	TextField,
} from "@fne/ui";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { doneTasks, openTasks, openText, whenText } from "./model.ts";
import { copy, fill } from "../../copy.ts";

const MAX_TEXT = 200;

const useAddTask = () => {
	const [text, setText] = useState("");
	const { busy, run } = useAction();
	const submit = (event: FormEvent) => {
		event.preventDefault();
		void run(async () => {
			await toWorker("main", "addTask", { text });
			setText("");
		});
	};
	return { text, setText, busy, submit };
};

const AddTask = () => {
	const { text, setText, busy, submit } = useAddTask();
	return (
		<TaskAdd onSubmit={submit}>
			<TextField
				label={copy.office.tasks.newTask}
				placeholder={copy.office.tasks.placeholder}
				value={text}
				maxLength={MAX_TEXT}
				onChange={setText}
			/>
			{text.trim() === "" ? null : (
				<Button type="submit" disabled={busy}>
					{copy.office.tasks.add}
				</Button>
			)}
		</TaskAdd>
	);
};

const useTaskActions = (id: number) => {
	const { busy, run } = useAction();
	return {
		busy,
		toggle: (done: boolean) =>
			void run(() => toWorker("main", "setTaskDone", { id, done })),
		remove: () => void run(() => toWorker("main", "deleteTask", id)),
	};
};

const DoneWhen = ({ task }: { task: GmTask }) =>
	task.completed ? (
		<Text tone="sub">
			{fill(copy.office.tasks.done, { when: whenText(task.completed) })}
		</Text>
	) : null;

const TaskRow = ({ task }: { task: GmTask }) => {
	const { busy, toggle, remove } = useTaskActions(task.id);
	return (
		<TaskItem>
			<TaskCheck checked={task.done} disabled={busy} onChange={toggle}>
				{task.text}
			</TaskCheck>
			<DoneWhen task={task} />
			<TaskRemove
				label={fill(copy.office.tasks.delete, { text: task.text })}
				disabled={busy}
				onClick={remove}
			/>
		</TaskItem>
	);
};

const OfficeTaskList = ({ tasks }: { tasks: GmTask[] }) => (
	<TaskList>
		{tasks.map((task) => (
			<TaskRow key={task.id} task={task} />
		))}
	</TaskList>
);

// The GM's own to-do list, kept in the league so it travels with the save
export const Tasks = ({ tasks }: { tasks: GmTask[] }) => {
	const open = openTasks(tasks);
	const done = doneTasks(tasks);
	return (
		<SheetSection title={copy.office.tasks.title} meta={openText(tasks)}>
			{open.length > 0 ? <OfficeTaskList tasks={open} /> : null}
			<AddTask />
			{done.length > 0 ? <OfficeTaskList tasks={done} /> : null}
		</SheetSection>
	);
};
