import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";

export type Achievement = View<"achievements">["achievements"][number];

export const DIFFICULTIES = ["normal", "hard", "insane"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

const PERCENT = 100;

export const levelCount = (a: Achievement, difficulty: Difficulty) =>
	a[difficulty] === 0 ? "" : a[difficulty];

export const isEarned = (a: Achievement) =>
	DIFFICULTIES.some((difficulty) => a[difficulty] > 0);

// A harder level also counts toward every easier one
const earnedAtLeast = (a: Achievement, index: number) =>
	DIFFICULTIES.slice(index).some((difficulty) => a[difficulty] > 0);

export const completionItems = (achievements: Achievement[]): StatItem[] => {
	return DIFFICULTIES.map((difficulty, i) => {
		const count = achievements.filter((a) => earnedAtLeast(a, i)).length;
		const share = achievements.length === 0 ? 0 : count / achievements.length;
		return {
			label: copy.achievements.difficulties[difficulty].label,
			value: fill(copy.achievements.ofTotal, {
				count,
				total: achievements.length,
			}),
			note: fill(copy.achievements.complete, {
				percent: Math.round(share * PERCENT),
			}),
		};
	});
};

export const achievementId = (slug: string) => `achievement-${slug}`;
