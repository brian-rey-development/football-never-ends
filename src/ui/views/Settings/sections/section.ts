import type { Settings } from "../../../../common/settingsTypes.ts";
import type { Category, Key, SettingSpec } from "../types.ts";

type BodyOf<K extends Key> = Omit<
	SettingSpec,
	"category" | "key" | "validator"
> & {
	key: K;
	validator?: (
		value: Settings[K],
		output: Settings,
		initialSettings: Settings,
	) => void | Promise<void>;
};

// One row per key, so a validator receives the type of its own setting
export type SettingBody = { [K in Key]: BodyOf<K> }[Key];

export const section = (
	category: Category,
	bodies: readonly SettingBody[],
): SettingSpec[] => bodies.map((body) => ({ ...body, category }));
