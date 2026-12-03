import { gameAttributeHasHistory } from "./gameAttributeHasHistory.ts";
import type {
	GameAttributesLeague,
	GameAttributeWithHistory,
} from "./types/gameAttributes.ts";
import { last } from "@fne/kernel";

// Get latest value
export const unwrapGameAttribute = <T extends keyof GameAttributesLeague>(
	gameAttributes: Readonly<Record<string, unknown>>,
	key: T,
): GameAttributesLeague[T] => {
	// The key names the setting, so its stored value is that setting's type or its history
	const value = gameAttributes[key] as
		| GameAttributesLeague[T]
		| GameAttributeWithHistory<GameAttributesLeague[T]>;
	if (gameAttributeHasHistory(value)) {
		return last(value).value;
	}

	return value;
};
