import type { FlatContractInfo } from "../../../common/types/contract.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";

// In the form, the contract fields are the player's current contract or contract demand
export type PlayerWithContract = PlayerWithoutKey & {
	contract: FlatContractInfo;
};

// While editing, every number is text in an input box, so it can be either until it is parsed on save
type Editable<T> = T extends number
	? number extends T
		? number | string
		: T
	: T extends readonly (infer Item)[]
		? Editable<Item>[]
		: T extends object
			? { [Key in keyof T]: Editable<T[Key]> }
			: T;

type EditedKeys =
	| "hgt"
	| "weight"
	| "tid"
	| "diedYear"
	| "born"
	| "draft"
	| "injury"
	| "contract"
	| "ratings"
	| "relatives";

export type FormPlayer = Omit<PlayerWithContract, EditedKeys | "face"> &
	Editable<Pick<PlayerWithContract, EditedKeys>> & {
		age: number | string;
		face: string;
	};
