import type { CSSProperties } from "react";

export type StepState = "done" | "skipped" | "current" | "failed" | "ahead";

export type Step = {
	key: string;
	label: string;
	state: StepState;
	note?: string;
};

// Stages in order on one line, each a mark with its name and what happened there: done is filled ink, skipped (a bye) an ink ring, the current stage the accent, a failed one the worse color, and the stages still ahead an empty ring
export const Progression = ({
	steps,
	label,
}: {
	steps: readonly Step[];
	label: string;
}) => (
	<ol
		className="ds-progression"
		aria-label={label}
		style={{ "--steps": steps.length } as CSSProperties}
	>
		{steps.map((step) => (
			<li
				key={step.key}
				className="ds-step"
				data-state={step.state}
				aria-current={step.state === "current" ? "step" : undefined}
			>
				<span className="ds-step-mark" aria-hidden="true" />
				<span className="ds-step-label">{step.label}</span>
				{step.note ? <span className="ds-step-note">{step.note}</span> : null}
			</li>
		))}
	</ol>
);
