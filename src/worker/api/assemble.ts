type KeysOf<T> = T extends unknown ? keyof T : never;

type SharedNames<Domains extends readonly object[]> = Domains extends readonly [
	infer Head,
	...infer Tail extends readonly object[],
]
	? Extract<keyof Head, KeysOf<Tail[number]>> | SharedNames<Tail>
	: never;

type NoSharedNames<Domains extends readonly object[]> = [
	SharedNames<Domains>,
] extends [never]
	? unknown
	: { definedTwice: SharedNames<Domains> };

type Merged<Domains extends readonly object[]> = (
	Domains[number] extends infer Domain
		? Domain extends unknown
			? (merged: Domain) => void
			: never
		: never
) extends (merged: infer All) => void
	? All
	: never;

// Fails to compile when two domains define the same handler name, naming it in the error, because a spread would silently keep only the last one
export const assembleDomains = <const Domains extends readonly object[]>(
	...domains: Domains & NoSharedNames<Domains>
): Merged<Domains> => Object.assign({}, ...domains);
