import clsx from "clsx";
import { GAME_NAME } from "../../common/constants.ts";
import {
	CANVAS_HEIGHT,
	MARK,
	WORDMARK,
	type BrandShape,
} from "./brandShapes.ts";

const LAYER_TRANSFORM = `translate(0 ${CANVAS_HEIGHT}) scale(0.1 -0.1)`;

const BrandArt = ({
	shape,
	className,
}: {
	shape: BrandShape;
	className: string;
}) => (
	<svg
		className={className}
		viewBox={shape.viewBox}
		role="img"
		aria-label={GAME_NAME}
	>
		<g transform={LAYER_TRANSFORM}>
			{shape.layers.map((layer) => (
				<path key={layer.id} className={`brand-${layer.tone}`} d={layer.d} />
			))}
		</g>
	</svg>
);

// The laces and FNE, for tight spots like the app bar, pulsing while the game works
export const BrandBadge = ({ busy = false }: { busy?: boolean }) => (
	<BrandArt
		shape={MARK}
		className={clsx("brand-badge", busy && "brand-busy")}
	/>
);

// The mark with Football Never Ends spelled out under it, for places with room for the name
export const BrandWordmark = () => (
	<BrandArt shape={WORDMARK} className="brand-wordmark" />
);
