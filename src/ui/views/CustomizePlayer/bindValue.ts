import type { HandleChange } from "./formState.ts";

export const bindValue =
	(handleChange: HandleChange, type: string, field: string) =>
	(value: string) => {
		handleChange(type, field, { target: { value } });
	};
