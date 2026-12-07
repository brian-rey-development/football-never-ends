import { ProgressBar, Stack } from "@fne/ui";

export const ProgressBarText = ({
	percent,
	text,
}: {
	percent: number;
	text: string;
}) => {
	return (
		<Stack gap="xs">
			<ProgressBar percent={percent} label={text} active />
			{text}
		</Stack>
	);
};
