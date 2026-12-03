import { runAction } from "../../util/runAction.ts";
import { useEffect, useState } from "react";
import { levelForAmount, levelToAmount } from "../../../common/budgetLevels.ts";
import { useLocal } from "../../util/local.ts";
import type { View } from "@fne/contract";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { BUDGET_KEYS, formatTicketPrice, type BudgetKey } from "./effects.ts";

type Team = View<"teamFinances">["t"];

export type BudgetForm = Record<BudgetKey, string> & {
	ticketPrice: string;
	autoTicketPrice: boolean;
	adjustForInflation: boolean;
};

// Budget amounts are stored in thousands and edited in millions
const THOUSANDS_PER_MILLION = 1000;

export const millionsOf = (level: number, salaryCap: number) =>
	String(levelToAmount(level, salaryCap) / THOUSANDS_PER_MILLION);

export const levelOf = (millions: string, salaryCap: number) =>
	levelForAmount(
		helpers.localeParseFloat(millions) * THOUSANDS_PER_MILLION,
		salaryCap,
	);

const formOf = (t: Team, salaryCap: number): BudgetForm => ({
	scouting: millionsOf(t.budget.scouting, salaryCap),
	coaching: millionsOf(t.budget.coaching, salaryCap),
	health: millionsOf(t.budget.health, salaryCap),
	facilities: millionsOf(t.budget.facilities, salaryCap),
	ticketPrice: formatTicketPrice(t.budget.ticketPrice),
	autoTicketPrice: t.autoTicketPrice,
	adjustForInflation: t.adjustForInflation,
});

const CENTS = 2;

const saveBudget = async (form: BudgetForm, salaryCap: number) => {
	const levels = Object.fromEntries(
		BUDGET_KEYS.map((key) => [key, levelOf(form[key], salaryCap)]),
	) as Record<BudgetKey, number>;
	const ticketPrice = Math.max(
		0,
		Number(helpers.localeParseFloat(form.ticketPrice).toFixed(CENTS)),
	);
	await toWorker("main", "updateBudget", {
		budgetLevels: { ...levels, ticketPrice },
		adjustForInflation: form.adjustForInflation || form.autoTicketPrice,
		autoTicketPrice: form.autoTicketPrice,
	});
	showNotification({
		type: "success",
		text: copy.teamFinances.budget.savedNotice,
	});
};

// The form follows the saved budget until the user edits it, then holds the edits until they save or leave
export const useBudgetForm = (t: Team) => {
	const { dirty, setDirty } = useBlocker();
	const { salaryCap } = useLocal(["salaryCap"]);
	const [form, setForm] = useState(() => formOf(t, salaryCap));
	const [saving, setSaving] = useState(false);
	useEffect(() => {
		if (!dirty) {
			setForm(formOf(t, salaryCap));
		}
	}, [dirty, t, salaryCap]);
	const set = <Key extends keyof BudgetForm>(
		key: Key,
		value: BudgetForm[Key],
	) => {
		setForm((cur) => ({ ...cur, [key]: value }));
		setDirty(true);
	};
	const save = () =>
		runAction(setSaving, async () => {
			await saveBudget(form, salaryCap);
			setDirty(false);
		});
	return { form, set, save, saving, dirty };
};
