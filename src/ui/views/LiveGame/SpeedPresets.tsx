import { copy } from "../../copy.ts";
// Playback waits 4000 / 1.2^speed ms per event, so each preset is about four speed steps above the last, which doubles the pace
const PRESETS = [
	{ label: "1×", speed: 7 },
	{ label: "2×", speed: 11 },
	{ label: "4×", speed: 15 },
	{ label: "8×", speed: 18 },
	{ label: "16×", speed: 22 },
] as const;

const nearest = (speed: number) =>
	PRESETS.reduce((best, p) =>
		Math.abs(p.speed - speed) < Math.abs(best.speed - speed) ? p : best,
	);

export const SpeedPresets = ({
	speed,
	onChange,
}: {
	speed: number;
	onChange: (speed: number) => void;
}) => {
	const active = nearest(speed);
	return (
		<div
			className="ds-seg mc-speed"
			role="group"
			aria-label={copy.liveGame.playback.speed}
		>
			{PRESETS.map((preset) => (
				<button
					key={preset.label}
					type="button"
					aria-pressed={preset === active}
					onClick={() => onChange(preset.speed)}
				>
					{preset.label}
				</button>
			))}
		</div>
	);
};
