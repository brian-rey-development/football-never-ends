import { VisuallyHidden } from "../text/VisuallyHidden.tsx";
import { uiStrings } from "../host.ts";
import { usePageBackground } from "./usePageBackground.ts";

const TILES = 4;
const MAIN_ROWS = 8;
const SIDE_ROWS = 5;

const SIZE_CLASS = {
	xs: "ds-loading-bar ds-loading-xs",
	sm: "ds-loading-bar ds-loading-sm",
	md: "ds-loading-bar ds-loading-md",
	full: "ds-loading-bar ds-loading-full",
} as const;

const Bar = ({ size }: { size: keyof typeof SIZE_CLASS }) => (
	<span className={SIZE_CLASS[size]} />
);

const Rows = ({ count }: { count: number }) => (
	<div className="ds-loading-rows">
		{Array.from({ length: count }, (_, i) => (
			<Bar key={i} size="full" />
		))}
	</div>
);

const HeaderShape = () => (
	<div className="ds-loading-panel ds-loading-head">
		<div className="ds-loading-top">
			<span className="ds-loading-media" />
			<div className="ds-loading-lines">
				<Bar size="xs" />
				<span className="ds-loading-bar ds-loading-title" />
				<Bar size="md" />
			</div>
		</div>
		<div className="ds-loading-tiles">
			{Array.from({ length: TILES }, (_, i) => (
				<div key={i} className="ds-loading-lines">
					<Bar size="xs" />
					<Bar size="sm" />
				</div>
			))}
		</div>
	</div>
);

// Every page shows the same shapes while its data loads: a header and two panels where the real ones will land, so nothing jumps when they do
export const PageLoading = () => {
	usePageBackground();
	return (
		<div className="ds-page ds-loading" role="status">
			<VisuallyHidden>{uiStrings().loading}</VisuallyHidden>
			<div className="ds-loading-shapes" aria-hidden="true">
				<HeaderShape />
				<div className="ds-loading-body">
					<div className="ds-loading-panel">
						<Bar size="sm" />
						<Rows count={MAIN_ROWS} />
					</div>
					<div className="ds-loading-panel">
						<Bar size="sm" />
						<Rows count={SIDE_ROWS} />
					</div>
				</div>
			</div>
		</div>
	);
};
