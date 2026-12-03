import type { GameTime } from "../../common/officeTypes.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { toUI } from "../util/toUI.ts";

const MAX_TEXT = 200;

const now = (): GameTime => ({
	season: g.get("season"),
	phase: g.get("phase"),
});

const refresh = () => toUI("realtimeUpdate", [["tasks"]]);

const cleanText = (text: string) => text.trim().slice(0, MAX_TEXT);

export const addTask = async ({
	text,
	pid,
}: {
	text: string;
	pid?: number;
}) => {
	const clean = cleanText(text);
	if (clean === "") {
		return;
	}
	await idb.cache.tasks.add({
		tid: g.get("userTid"),
		text: clean,
		pid,
		done: false,
		created: now(),
	});
	await refresh();
};

export const setTaskDone = async ({
	id,
	done,
}: {
	id: number;
	done: boolean;
}) => {
	const task = await idb.cache.tasks.get(id);
	if (!task) {
		return;
	}
	await idb.cache.tasks.put({
		...task,
		done,
		completed: done ? now() : undefined,
	});
	await refresh();
};

export const deleteTask = async (id: number) => {
	await idb.cache.tasks.delete(id);
	await refresh();
};
