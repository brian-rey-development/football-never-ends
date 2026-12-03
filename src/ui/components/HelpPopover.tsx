import { OverlayTrigger, Popover } from "react-bootstrap";
import { type ReactNode, useId } from "react";
import { useOverlayRoot } from "@fne/ui";
import { copy, fill } from "../copy.ts";

export const HelpPopover = ({
	children,
	className,
	style,
	title,
}: {
	children: ReactNode;
	className?: string;
	style?: {
		[key: string]: number | string;
	};
	title?: string;
}) => {
	if (!className) {
		className = "";
	}
	className += " icon-button glyphicon glyphicon-question-sign help-icon";

	const id = useId();
	const container = useOverlayRoot();

	return (
		<OverlayTrigger
			trigger="click"
			placement="auto"
			overlay={
				<Popover id={id}>
					{title ? <Popover.Header as="h3">{title}</Popover.Header> : null}
					<Popover.Body>{children}</Popover.Body>
				</Popover>
			}
			rootClose
			container={container}
		>
			<button
				type="button"
				className={className}
				style={style}
				aria-label={
					title
						? fill(copy.helpPopover.labelWithTitle, { title })
						: copy.helpPopover.label
				}
			/>
		</OverlayTrigger>
	);
};
