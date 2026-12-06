import {
	createContext,
	use,
	useCallback,
	useEffect,
	useState,
	type RefObject,
	type SetStateAction,
} from "react";

// Enough for a long session of back and forth, small enough that a stale screen's filters cannot pile up forever
const MAX_ENTRIES = 300;
const RESTORE_TRIES = 30;

const store = new Map<string, unknown>();

const remember = (key: string, value: unknown) => {
	store.delete(key);
	store.set(key, value);
	if (store.size > MAX_ENTRIES) {
		const oldest = store.keys().next().value;
		if (oldest !== undefined) {
			store.delete(oldest);
		}
	}
};

// The app names the route the view state belongs to. Without it the path and query of the page are the key, which is the route in a single-page app
export const ViewStateRoute = createContext<string | undefined>(undefined);

const useRouteKey = () => {
	const route = use(ViewStateRoute);
	return route ?? `${window.location.pathname}${window.location.search}`;
};

const keysOf = (value: object) => Object.keys(value).toSorted().join();

// The store lives only as long as the page, so a remembered value was written by the same code. The check guards against two hooks on one route sharing a name, and narrows the type without a cast
const sameShape = <T>(initial: T, stored: unknown): stored is T => {
	if (initial === null || initial === undefined) {
		return true;
	}
	if (typeof stored !== typeof initial || typeof initial !== "object") {
		return typeof stored === typeof initial;
	}
	return (
		Array.isArray(initial) === Array.isArray(stored) &&
		(Array.isArray(initial) || keysOf(initial) === keysOf(Object(stored)))
	);
};

const recall = <T>(key: string, initial: T): T => {
	const stored = store.get(key);
	return store.has(key) && sameShape(initial, stored) ? stored : initial;
};

// useState that survives leaving the screen and coming back, keyed by the route and a name, for filters, sort, page and selection
export const useViewState = <T>(name: string, initial: T) => {
	const key = `${useRouteKey()}::${name}`;
	const [value, setValue] = useState<T>(() => recall(key, initial));
	const set = useCallback(
		(next: SetStateAction<T>) =>
			setValue((current) => {
				const resolved = next instanceof Function ? next(current) : next;
				remember(key, resolved);
				return resolved;
			}),
		[key],
	);
	return [value, set] as const;
};

type Scroller = RefObject<HTMLElement | null> | undefined;

const readScroll = (ref: Scroller) =>
	ref ? (ref.current?.scrollTop ?? 0) : window.scrollY;

const writeScroll = (ref: Scroller, top: number) => {
	if (ref) {
		ref.current?.scrollTo({ top });
	} else {
		window.scrollTo({ top });
	}
};

// The page may still be growing as its rows render, so the scroll is tried again for a few frames until it lands
const restoreScroll = (ref: Scroller, top: number) => {
	let tries = 0;
	const attempt = () => {
		writeScroll(ref, top);
		tries += 1;
		if (Math.abs(readScroll(ref) - top) > 1 && tries < RESTORE_TRIES) {
			requestAnimationFrame(attempt);
		}
	};
	attempt();
};

// Puts the window, or a pane given by ref, back where it was when the user left the route. It starts a frame late, after the shell's own scroll to the top of a newly loaded page
export const useScrollMemory = (name: string, ref?: Scroller) => {
	const key = `${useRouteKey()}::scroll:${name}`;
	useEffect(() => {
		const top = store.get(key);
		if (typeof top !== "number" || top <= 0) {
			return;
		}
		const frame = requestAnimationFrame(() => restoreScroll(ref, top));
		return () => cancelAnimationFrame(frame);
	}, [key, ref]);
	useEffect(() => {
		const target = ref ? ref.current : window;
		const save = () => remember(key, readScroll(ref));
		target?.addEventListener("scroll", save, { passive: true });
		return () => target?.removeEventListener("scroll", save);
	}, [key, ref]);
};
