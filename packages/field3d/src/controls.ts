import { dragged, RESTING, zoomed, type ViewAngle } from "./orbit.ts";

type Held = {
	angle: ViewAngle;
	from: { x: number; y: number } | undefined;
	wheels: boolean;
};

const handlers = (canvas: HTMLCanvasElement, held: Held) => ({
	pointerdown: (event: PointerEvent) => {
		held.from = { x: event.clientX, y: event.clientY };
		canvas.setPointerCapture(event.pointerId);
	},
	pointermove: (event: PointerEvent) => {
		const { from } = held;
		if (from) {
			const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
			held.angle = dragged(held.angle, dx, dy);
			held.from = { x: event.clientX, y: event.clientY };
		}
	},
	pointerup: () => {
		held.from = undefined;
	},
	pointercancel: () => {
		held.from = undefined;
	},
	dblclick: () => {
		held.angle = RESTING;
	},
});

// Drag to look around, wheel to move in and out, double click to go back to the camera's own spot
export const createControls = (canvas: HTMLCanvasElement) => {
	const held: Held = { angle: RESTING, from: undefined, wheels: false };
	const listeners = new AbortController();
	const { signal } = listeners;
	for (const [name, handle] of Object.entries(handlers(canvas, held))) {
		canvas.addEventListener(name, handle as (event: Event) => void, { signal });
	}
	const wheel = (event: WheelEvent) => {
		if (held.wheels) {
			event.preventDefault();
			held.angle = zoomed(held.angle, event.deltaY);
		}
	};
	canvas.addEventListener("wheel", wheel, { signal, passive: false });
	return {
		angle: () => held.angle,
		setWheel: (on: boolean) => {
			held.wheels = on;
		},
		reset: () => {
			held.angle = RESTING;
		},
		detach: () => listeners.abort(),
	};
};
