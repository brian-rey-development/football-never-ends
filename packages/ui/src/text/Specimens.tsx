import type { ReactNode } from "react";
import { Text } from "./Text.tsx";

// The colors of one family of tokens as a grid of swatches under a title
export const SwatchGroup = ({
	title,
	children,
}: {
	title: ReactNode;
	children: ReactNode;
}) => (
	<div className="dsx-swatches">
		<h3 className="ds-section">{title}</h3>
		<div>{children}</div>
	</div>
);

// A color token drawn as a square with its name beside it
export const Swatch = ({ token }: { token: string }) => (
	<div className="dsx-swatch">
		<i style={{ background: `var(--${token})` }} />
		<code>{token}</code>
	</div>
);

type TypeSpecimenProps = {
	step: string;
	usage: ReactNode;
	weight: number;
	children: ReactNode;
};

const TypeSample = ({
	step,
	weight,
	children,
}: Omit<TypeSpecimenProps, "usage">) => (
	<span
		style={{
			fontSize: `var(--text-${step})`,
			lineHeight: `var(--leading-${step})`,
			fontWeight: weight,
		}}
	>
		{children}
	</span>
);

// One step of the type scale: its name and role in a column, then the sample set at that size
export const TypeSpecimen = ({
	step,
	usage,
	weight,
	children,
}: TypeSpecimenProps) => (
	<div className="dsx-type">
		<Text tone="muted">
			<code>text-{step}</code> {usage}
		</Text>
		<TypeSample step={step} weight={weight}>
			{children}
		</TypeSample>
	</div>
);

// A space token as a bar as wide as the space
export const SpaceStep = ({ token }: { token: string }) => (
	<div className="dsx-space">
		<code>{token}</code>
		<i style={{ width: `var(--${token})` }} />
	</div>
);

// A row of corner radii, each drawn on a square and named under it
export const RadiusSamples = ({ tokens }: { tokens: readonly string[] }) => (
	<div className="dsx-radii">
		{tokens.map((token) => (
			<div key={token}>
				<i style={{ borderRadius: `var(--${token})` }} />
				<code>{token}</code>
			</div>
		))}
	</div>
);

// Every glyph of the icon set on one grid
export const GlyphSheet = ({ children }: { children: ReactNode }) => (
	<div className="ds-glyph-sheet">{children}</div>
);
