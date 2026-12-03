import type { CSSProperties } from "react";
import {
	Composition,
	CompositionRow,
	Grid,
	Lead,
	Panel,
	Progression,
	type Step,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const COLOR_GROUPS: { title: string; tokens: string[] }[] = [
	{
		title: copy.designFoundations.colorGroups.surfaces,
		tokens: [
			"canvas",
			"surface",
			"surface-raised",
			"surface-sunken",
			"surface-strong",
			"line",
			"line-soft",
		],
	},
	{
		title: copy.designFoundations.colorGroups.ink,
		tokens: ["ink", "ink-2", "ink-3", "ink-4"],
	},
	{
		title: copy.designFoundations.colorGroups.accent,
		tokens: [
			"accent",
			"accent-strong",
			"accent-soft",
			"accent-band",
			"on-accent",
			"focus",
		],
	},
	{
		title: copy.designFoundations.colorGroups.data,
		tokens: ["mark-grey", "better", "worse", "win", "loss", "alert"],
	},
	{
		title: copy.designFoundations.colorGroups.field,
		tokens: [
			"turf",
			"turf-stripe",
			"turf-apron",
			"turf-tint",
			"line-of-scrimmage",
			"first-down",
		],
	},
];

const TYPE_COPY = copy.designFoundations.typeScale;

// Every step of the text scale in tokens.scss, with the weight it renders at
const TYPE_SCALE: { step: keyof typeof TYPE_COPY; weight: number }[] = [
	{ step: "xs", weight: 400 },
	{ step: "sm", weight: 400 },
	{ step: "base", weight: 400 },
	{ step: "md", weight: 400 },
	{ step: "lg", weight: 600 },
	{ step: "xl", weight: 600 },
	{ step: "2xl", weight: 600 },
	{ step: "3xl", weight: 600 },
	{ step: "4xl", weight: 700 },
	{ step: "5xl", weight: 700 },
	{ step: "6xl", weight: 700 },
	{ step: "7xl", weight: 700 },
	{ step: "8xl", weight: 700 },
];

const SPACES = [1, 2, 3, 4, 5, 6, 7];
const RADII = ["radius-sm", "radius-md", "radius-lg"];

const Swatch = ({ token }: { token: string }) => (
	<div className="dsx-swatch">
		<i style={{ background: `var(--${token})` }} />
		<code>{token}</code>
	</div>
);

const Colors = () => (
	<Panel
		title={copy.designFoundations.color.title}
		meta={copy.designFoundations.color.meta}
		span={12}
	>
		{COLOR_GROUPS.map((group) => (
			<div key={group.title} className="dsx-swatches">
				<h3 className="ds-section">{group.title}</h3>
				<div>
					{group.tokens.map((token) => (
						<Swatch key={token} token={token} />
					))}
				</div>
			</div>
		))}
	</Panel>
);

const Type = () => (
	<Panel
		title={copy.designFoundations.type.title}
		meta={copy.designFoundations.type.meta}
		span={7}
	>
		{TYPE_SCALE.map((style) => (
			<div key={style.step} className="dsx-type">
				<Text tone="muted">
					<code>text-{style.step}</code> {TYPE_COPY[style.step].role}
				</Text>
				<span
					style={{
						fontSize: `var(--text-${style.step})`,
						lineHeight: `var(--leading-${style.step})`,
						fontWeight: style.weight,
					}}
				>
					{TYPE_COPY[style.step].sample}
				</span>
			</div>
		))}
	</Panel>
);

const Space = () => (
	<Panel
		title={copy.designFoundations.space.title}
		meta={copy.designFoundations.space.meta}
		span={5}
	>
		{SPACES.map((step) => (
			<div key={step} className="dsx-space">
				<code>space-{step}</code>
				<i style={{ width: `var(--space-${step})` } as CSSProperties} />
			</div>
		))}
		<div className="dsx-radii">
			{RADII.map((radius) => (
				<div key={radius}>
					<i style={{ borderRadius: `var(--${radius})` }} />
					<code>{radius}</code>
				</div>
			))}
		</div>
	</Panel>
);

const STEPS: Step[] = [
	{
		key: "1",
		label: copy.designFoundations.steps.first,
		state: "skipped",
		note: copy.designFoundations.steps.firstNote,
	},
	{
		key: "2",
		label: copy.designFoundations.steps.semifinals,
		state: "done",
		note: copy.designFoundations.steps.semifinalsNote,
	},
	{
		key: "3",
		label: copy.designFoundations.steps.finals,
		state: "current",
		note: copy.designFoundations.steps.finalsNote,
	},
	{
		key: "4",
		label: copy.designFoundations.steps.championship,
		state: "ahead",
	},
];

const Module = ({ title, note }: { title: string; note: string }) => (
	<Panel title={title}>
		<Text tone="muted" as="p">
			{note}
		</Text>
	</Panel>
);

// Rows place modules by the width of the content: resize the window to see a pair go from 7 and 5 to even halves to a stack
const Layouts = () => (
	<Composition>
		<CompositionRow>
			<Panel title={copy.designFoundations.layouts.title}>
				<Lead
					title={copy.designFoundations.steps.finals}
					note={copy.designFoundations.layouts.leadNote}
				>
					<Progression
						steps={STEPS}
						label={copy.designFoundations.layouts.progressionLabel}
					/>
				</Lead>
			</Panel>
		</CompositionRow>
		<CompositionRow>
			<Module
				title={copy.designFoundations.layouts.primary}
				note={copy.designFoundations.layouts.primaryNote}
			/>
			<Module
				title={copy.designFoundations.layouts.supporting}
				note={copy.designFoundations.layouts.supportingNote}
			/>
		</CompositionRow>
		<CompositionRow>
			<Module
				title={copy.designFoundations.layouts.summary}
				note={copy.designFoundations.layouts.thirdsNote}
			/>
			<Module
				title={copy.designFoundations.layouts.summary}
				note={copy.designFoundations.layouts.leftOutNote}
			/>
			<Module
				title={copy.designFoundations.layouts.summary}
				note={copy.designFoundations.layouts.compactNote}
			/>
		</CompositionRow>
	</Composition>
);

export const Foundations = () => (
	<>
		<Grid>
			<Colors />
			<Type />
			<Space />
		</Grid>
		<Layouts />
	</>
);
