import type { Layer } from "./types.ts";

export interface Fade {
	key: string;
	from: readonly Layer[];
	shown: readonly Layer[];
	elapsed: number;
	seconds: number;
}

export const createFade = (): Fade => ({
	key: "",
	from: [],
	shown: [],
	elapsed: 0,
	seconds: 0,
});

function mixed(
	from: readonly Layer[],
	to: readonly Layer[],
	t: number,
): Layer[] {
	const out = new Map<string, Layer>();
	for (const layer of from) {
		out.set(layer.clip, { ...layer, weight: layer.weight * (1 - t) });
	}
	for (const layer of to) {
		const old = out.get(layer.clip)?.weight ?? 0;
		out.set(layer.clip, { ...layer, weight: layer.weight * t + old });
	}
	return [...out.values()];
}

export function crossfade(
	fade: Fade,
	key: string,
	layers: readonly Layer[],
	seconds: number,
	dt: number,
): readonly Layer[] {
	if (key !== fade.key) {
		fade.from = fade.shown;
		fade.elapsed = 0;
		fade.seconds = fade.shown.length > 0 ? seconds : 0;
		fade.key = key;
	}
	fade.elapsed += dt;
	const t = fade.seconds > 0 ? Math.min(1, fade.elapsed / fade.seconds) : 1;
	fade.shown = t < 1 ? mixed(fade.from, layers, t) : layers;
	return fade.shown;
}
