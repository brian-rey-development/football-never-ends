import { useState } from "react";
import { toWorker } from "../../util/toWorker.ts";
import { showNotification } from "../../util/showNotification.ts";
import type { RetiredRow } from "./model.ts";

export type RetiredForm = {
	index: number | undefined;
	number: string;
	seasonRetired: string;
	seasonTeamInfo: string;
	linkToPlayer: boolean;
	pid: string;
	text: string;
};

type Setup = { tid: number; season: number; firstPid: number | undefined };

const blankForm = ({ season, firstPid }: Setup): RetiredForm => ({
	index: undefined,
	number: "",
	seasonRetired: String(season),
	seasonTeamInfo: String(season),
	linkToPlayer: true,
	pid: firstPid === undefined ? "" : String(firstPid),
	text: "",
});

const formOf = (row: RetiredRow): RetiredForm => ({
	index: row.index,
	number: row.number,
	seasonRetired: String(row.seasonRetired),
	seasonTeamInfo: String(row.seasonTeamInfo),
	linkToPlayer: row.pid !== undefined,
	pid: row.pid === undefined ? "" : String(row.pid),
	text: row.text,
});

const infoOf = (form: RetiredForm) => ({
	number: form.number,
	seasonRetired: Number.parseInt(form.seasonRetired),
	seasonTeamInfo: Number.parseInt(form.seasonTeamInfo),
	pid: form.linkToPlayer ? Number.parseInt(form.pid) : undefined,
	text: form.text,
});

export const useRetiredNumberForm = (setup: Setup) => {
	const [form, setForm] = useState<RetiredForm | undefined>();
	const set = <Key extends keyof RetiredForm>(
		key: Key,
		value: RetiredForm[Key],
	) => setForm((current) => current && { ...current, [key]: value });
	const submit = async () => {
		if (!form) {
			return;
		}
		try {
			await toWorker("main", "retiredJerseyNumberUpsert", {
				tid: setup.tid,
				i: form.index,
				info: infoOf(form),
			});
			setForm(undefined);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
		}
	};
	return {
		form,
		set,
		submit,
		startAdd: () => setForm(blankForm(setup)),
		startEdit: (row: RetiredRow) => setForm(formOf(row)),
		cancel: () => setForm(undefined),
	};
};

export type RetiredNumberForm = ReturnType<typeof useRetiredNumberForm>;
