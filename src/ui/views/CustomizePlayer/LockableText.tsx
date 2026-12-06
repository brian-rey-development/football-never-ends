import { Text, TextField } from "@fne/ui";
import type { ComponentProps } from "react";

type LockableTextProps = ComponentProps<typeof TextField> & {
	locked: boolean;
};

// TextField has no disabled state, so a field that only god mode may change shows its value as plain text
export const LockableText = ({ locked, ...field }: LockableTextProps) =>
	locked ? (
		<Text tone="sub" as="span">
			{field.value}
		</Text>
	) : (
		<TextField {...field} />
	);
