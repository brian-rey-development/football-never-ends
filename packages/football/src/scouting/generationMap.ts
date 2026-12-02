// A map that holds at most about two limits of weight. When the current generation has reached the limit it becomes the previous one and the one before it is dropped, so a search that goes past the limit loses its oldest half and never everything at once. A hit in the previous generation is moved to the current one, and onRotate is called whenever entries are dropped so what was kept alongside them can go too. What an entry weighs is what it costs, so a limit in bytes bounds memory whatever the mix of entries.
export const createGenerationMap = <V>(
	limit: number,
	weigh: (value: V) => number,
	onRotate?: () => void,
) => {
	let current = new Map<string, V>();
	let previous = new Map<string, V>();
	let currentWeight = 0;

	const rotate = () => {
		previous = current;
		current = new Map();
		currentWeight = 0;
		onRotate?.();
	};

	const set = (key: string, value: V) => {
		if (currentWeight >= limit) {
			rotate();
		}
		current.set(key, value);
		currentWeight += weigh(value);
	};

	const get = (key: string) => {
		const found = current.get(key);
		if (found !== undefined) {
			return found;
		}
		const old = previous.get(key);
		if (old !== undefined) {
			set(key, old);
		}
		return old;
	};

	const clear = () => {
		current = new Map();
		previous = new Map();
		currentWeight = 0;
		onRotate?.();
	};

	const size = () => current.size + previous.size;

	return { get, set, clear, size };
};
