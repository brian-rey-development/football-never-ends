import { clamp } from "@fne/kernel";
import { useLayoutEffect, useRef, useState } from "react";

export type Domain = readonly [number, number];

const NICE_STEPS = [1, 2, 2.5, 5, 10] as const;

export const linear =
	(dom: Domain, range: Domain) =>
	(value: number): number =>
		range[0] +
		((value - dom[0]) / (dom[1] - dom[0] || 1)) * (range[1] - range[0]);

export const percentOf = (value: number, dom: Domain) =>
	clamp(((value - dom[0]) / (dom[1] - dom[0] || 1)) * 100, 0, 100);

const niceStep = (span: number, count: number) => {
	const raw = span / Math.max(1, count);
	const magnitude = 10 ** Math.floor(Math.log10(raw));
	const step = NICE_STEPS.find((s) => s * magnitude >= raw) ?? 10;
	return step * magnitude;
};

export const niceDomain = (values: number[], count = 4): Domain => {
	const min = Math.min(...values);
	const max = Math.max(...values);
	const span = max - min || Math.abs(max) || 1;
	const step = niceStep(span, count);
	return [Math.floor(min / step) * step, Math.ceil(max / step) * step];
};

export const ticks = (dom: Domain, count = 4) => {
	const step = niceStep(dom[1] - dom[0], count);
	const first = Math.ceil(dom[0] / step) * step;
	const out: number[] = [];
	for (let v = first; v <= dom[1] + step * 1e-6; v += step) {
		out.push(Number(v.toFixed(6)));
	}
	return out;
};

// Width and height of an element, for a chart that grows to the room its panel gives it
export const useSize = <T extends HTMLElement>(initial = 600) => {
	const ref = useRef<T>(null);
	const [size, setSize] = useState({ width: initial, height: 0 });
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) {
			return;
		}
		const observer = new ResizeObserver(([entry]) => {
			setSize({
				width: Math.round(entry!.contentRect.width),
				height: Math.round(entry!.contentRect.height),
			});
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return { ref, ...size };
};
