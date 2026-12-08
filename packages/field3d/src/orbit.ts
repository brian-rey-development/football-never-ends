// How far the viewer has turned, tipped and moved the camera from its spot
export type ViewAngle = { yaw: number; tilt: number; zoom: number };

type Offset = { x: number; y: number; z: number };

export const RESTING: ViewAngle = { yaw: 0, tilt: 1, zoom: 1 };

const YAW_PER_PIXEL = 0.006;
const TILT_PER_PIXEL = 0.004;
const TILT = { min: 0.35, max: 2.2 };
const ZOOM = { min: 0.35, max: 2.2 };
const ZOOM_STEP = 0.08;
const MIN_HEIGHT = 1;

const within = (value: number, { min, max }: { min: number; max: number }) =>
	Math.min(max, Math.max(min, value));

export const dragged = (
	{ yaw, tilt, zoom }: ViewAngle,
	dx: number,
	dy: number,
): ViewAngle => ({
	yaw: yaw - dx * YAW_PER_PIXEL,
	tilt: within(tilt + dy * TILT_PER_PIXEL, TILT),
	zoom,
});

export const zoomed = (view: ViewAngle, direction: number): ViewAngle => ({
	...view,
	zoom: within(view.zoom * (1 + Math.sign(direction) * ZOOM_STEP), ZOOM),
});

// Where the camera stands from the point it looks at, once the viewer has had their say
export const orbit = (
	{ x, y, z }: Offset,
	{ yaw, tilt, zoom }: ViewAngle,
): Offset => {
	const cos = Math.cos(yaw);
	const sin = Math.sin(yaw);
	return {
		x: (x * cos - z * sin) * zoom,
		y: Math.max(MIN_HEIGHT, y * zoom * tilt),
		z: (x * sin + z * cos) * zoom,
	};
};
