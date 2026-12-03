import { useLocal } from "../util/local.ts";
import { Select } from "@fne/ui";
import { copy } from "../copy.ts";

export type SeasonChoice<T extends string> = { value: T; label: string };

// Some pages reach seasons before the league began, such as draft classes of the players it started with
export type SeasonRange = { first: number; last: number };

// Pages that draw their own heading pick the season here, newest first. Some pages add choices above the seasons, such as a whole career, or set their own range
export const SeasonSelect = <T extends string = never>({
	value,
	onChange,
	extra = [],
	range,
	format = String,
}: {
	value: number | NoInfer<T>;
	onChange: (season: number | NoInfer<T>) => void;
	extra?: SeasonChoice<T>[];
	range?: SeasonRange;
	format?: (season: number) => string;
}) => {
	const { season, startingSeason } = useLocal(["season", "startingSeason"]);
	const { first, last } = range ?? { first: startingSeason, last: season };
	const seasons = Array.from({ length: last - first + 1 }, (_, i) => last - i);
	const parse = (raw: string) =>
		extra.find((choice) => choice.value === raw)?.value ?? Number(raw);
	return (
		<Select
			aria-label={copy.terms.season.label}
			value={value}
			onChange={(e) => onChange(parse(e.target.value))}
		>
			{extra.map((choice) => (
				<option key={choice.value} value={choice.value}>
					{choice.label}
				</option>
			))}
			{seasons.map((s) => (
				<option key={s} value={s}>
					{format(s)}
				</option>
			))}
		</Select>
	);
};
