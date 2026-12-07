import { copy, fill } from "../../copy.ts";
import { getCols, hasCol } from "../../util/getCols.ts";

// Team records come as raw keys without a column of their own
const PLAIN_LABELS: Record<string, string> = copy.playerStatDists.teamRecords;

// Some descriptions end in the formula, which belongs in the tip rather than the row label
const FORMULA = /\s*\(.*\)$/;

const OPPONENT_KEY = /^opp([A-Z])(.*)$/;

const opponentLabel = (stat: string) => {
	const match = stat.match(OPPONENT_KEY);
	const base = match ? `${match[1]!.toLowerCase()}${match[2]}` : undefined;
	return base && hasCol(`stat:${base}`)
		? fill(copy.playerStatDists.opponentPrefix, {
				label: statLabel(base).label,
			})
		: undefined;
};

export const statLabel = (stat: string): { label: string; tip?: string } => {
	if (!hasCol(`stat:${stat}`)) {
		return { label: PLAIN_LABELS[stat] ?? opponentLabel(stat) ?? stat };
	}
	const col = getCols([`stat:${stat}`])[0]!;
	const desc = col.desc ?? col.title;
	return {
		label: desc.replace(FORMULA, ""),
		tip:
			desc === col.title
				? undefined
				: fill(copy.playerStatDists.statTip, { title: col.title, desc }),
	};
};

// Position abilities come as ovrQB and potQB, plain ratings have their own column names
export const ratingLabel = (rating: string) => {
	if (rating === "ovr" || rating === "pot") {
		return rating === "ovr"
			? copy.terms.ability.label
			: copy.terms.potential.label;
	}
	const pos = rating.match(/^(ovr|pot)([A-Z]+)$/);
	if (pos) {
		return fill(
			pos[1] === "ovr"
				? copy.playerStatDists.posAbility
				: copy.playerStatDists.posPotential,
			{ pos: pos[2]! },
		);
	}
	return hasCol(`rating:${rating}`)
		? (getCols([`rating:${rating}`])[0]!.desc ?? rating)
		: rating;
};
