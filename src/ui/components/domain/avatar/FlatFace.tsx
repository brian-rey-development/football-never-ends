import { useEffect, useMemo, useRef } from "react";
import {
	drawPortrait,
	makePerson,
	type Kit,
	type Person,
	type PersonInput,
} from "../../../util/flatFace/engine.ts";
import {
	loadImage,
	loadKit,
	type KitSpec,
} from "../../../util/flatFace/kits.ts";
import { copy } from "../../../copy.ts";

const HEIGHT_PER_WIDTH = 1.5;
const MAX_PIXEL_RATIO = 2;

const canvasStyle = {
	aspectRatio: "2/3",
	display: "block",
	width: "100%",
	objectFit: "cover",
	objectPosition: "50% 0",
} as const;

const pixelWidth = (canvas: HTMLCanvasElement) =>
	Math.round(
		canvas.clientWidth * Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
	);

const kitFrom = async (spec: KitSpec | undefined) => {
	if (!spec) {
		return undefined;
	}
	try {
		return await loadKit(spec);
	} catch {
		return undefined;
	}
};

// A logo that fails to load leaves the letters in its place
const logoFrom = async (url: string | undefined) => {
	if (!url) {
		return undefined;
	}
	try {
		return await loadImage(url);
	} catch {
		return undefined;
	}
};

// The observer reports once as soon as it starts, and a resize that keeps the pixel width needs no new drawing
const drawerFor = (
	canvas: HTMLCanvasElement,
	person: Person,
	kit?: Kit,
	logo?: HTMLImageElement,
) => {
	let drawnWidth = 0;
	return () => {
		const width = pixelWidth(canvas);
		if (width === 0 || width === drawnWidth) {
			return;
		}
		drawnWidth = width;
		canvas.width = width;
		canvas.height = Math.round(width * HEIGHT_PER_WIDTH);
		drawPortrait(canvas, person, kit, logo);
	};
};

export const FlatFace = ({
	input,
	kit: kitSpec,
	logo: logoUrl,
}: {
	input: PersonInput;
	kit?: KitSpec;
	logo?: string;
}) => {
	const ref = useRef<HTMLCanvasElement>(null);
	// Data from the worker is a new object on every update, so the person is rebuilt only when its contents change
	const key = JSON.stringify(input);
	const [person, spec] = useMemo(() => {
		const parsed: PersonInput = JSON.parse(key);
		const player = (parsed.role ?? "player") === "player";
		return [makePerson(parsed), player ? kitSpec : undefined];
	}, [key, kitSpec]);

	useEffect(() => {
		const canvas = ref.current;
		if (!canvas) {
			return;
		}
		let cancelled = false;
		let observer: ResizeObserver | undefined;
		// Waiting for the sprite keeps the plain jersey from flashing before the real one
		const logoWanted = person.role === "coach" ? logoUrl : undefined;
		void Promise.all([kitFrom(spec), logoFrom(logoWanted)]).then(
			([kit, logo]) => {
				if (cancelled) {
					return;
				}
				const draw = drawerFor(canvas, person, kit, logo);
				draw();
				observer = new ResizeObserver(draw);
				observer.observe(canvas);
			},
		);
		return () => {
			cancelled = true;
			observer?.disconnect();
		};
	}, [person, spec, logoUrl]);

	return (
		<canvas
			ref={ref}
			className="flat-face"
			role="img"
			aria-label={copy.flatFace.portrait}
			style={canvasStyle}
		/>
	);
};
