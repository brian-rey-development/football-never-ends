import { assert, beforeEach, test } from "vitest";
import { PHASE } from "../../common/constants.ts";
import { resetCache, resetG } from "../../test/helpers.ts";
import { userTasks } from "../views/office/tasks.ts";
import g from "../util/g.ts";
import { addTask, deleteTask, setTaskDone } from "./office.ts";

const MAX_TEXT = 200;

beforeEach(async () => {
	resetG();
	g.setWithoutSavingToDB("userTid", 0);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	await resetCache({});
});

const texts = async () => (await userTasks(0)).map((task) => task.text);

test("adds a trimmed task stamped with the user's team and the current game time", async () => {
	await addTask({ text: "  Scout a backup quarterback  " });
	const [task] = await userTasks(0);
	assert.strictEqual(task?.text, "Scout a backup quarterback");
	assert.strictEqual(task?.done, false);
	assert.deepStrictEqual(task?.created, {
		season: g.get("season"),
		phase: PHASE.REGULAR_SEASON,
	});
});

test("skips blank tasks and caps long ones", async () => {
	await addTask({ text: "   " });
	await addTask({ text: "x".repeat(MAX_TEXT + 50) });
	const tasks = await userTasks(0);
	assert.strictEqual(tasks.length, 1);
	assert.strictEqual(tasks[0]?.text.length, MAX_TEXT);
});

test("lists open tasks first, newest first, and only the user's team", async () => {
	await addTask({ text: "first" });
	await addTask({ text: "second" });
	await addTask({ text: "third" });
	g.setWithoutSavingToDB("userTid", 1);
	await addTask({ text: "other team" });
	const [first] = (await userTasks(0)).filter((t) => t.text === "first");
	await setTaskDone({ id: first!.id, done: true });
	assert.deepStrictEqual(await texts(), ["third", "second", "first"]);
	const done = (await userTasks(0)).find((t) => t.done);
	assert.strictEqual(done?.text, "first");
	assert.deepStrictEqual(done?.completed?.phase, PHASE.REGULAR_SEASON);
});

test("reopening clears the completion time and delete removes the task", async () => {
	await addTask({ text: "only" });
	const [task] = await userTasks(0);
	await setTaskDone({ id: task!.id, done: true });
	await setTaskDone({ id: task!.id, done: false });
	assert.strictEqual((await userTasks(0))[0]?.completed, undefined);
	await deleteTask(task!.id);
	assert.deepStrictEqual(await texts(), []);
});
