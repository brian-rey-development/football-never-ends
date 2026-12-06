import type { ReactNode } from "react";
import { Stack, Text } from "@fne/ui";

// A form control with its name above it and an optional hint below, since a bare input in a panel names nothing
export const LabeledField = ({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: string;
	children: ReactNode;
}) => (
	<Stack gap="xs">
		<Text tone="sub" as="div">
			{label}
		</Text>
		{children}
		{hint ? (
			<Text tone="muted" as="div">
				{hint}
			</Text>
		) : null}
	</Stack>
);
