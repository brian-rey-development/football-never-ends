/** Object.keys typed with the keys of the object rather than string. */
export const keys = <O extends object>(obj: O): Array<keyof O> =>
	Object.keys(obj) as Array<keyof O>;

export type NonEmptyArray<T> = [T, ...T[]];

/** The last item of an array that cannot be empty, typed as T rather than T | undefined. */
export const last = <T>(array: NonEmptyArray<T>): T => array.at(-1)!;
