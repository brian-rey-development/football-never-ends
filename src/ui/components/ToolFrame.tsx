import type { ComponentType, ReactNode } from "react";
import { EntityHeader, Page } from "@fne/ui";

type ToolMeta = {
	context: string;
	title: string;
	details?: ReactNode[];
};

// Tools and settings keep their working forms, and in football they sit on a library page as one panel under a library header
const ToolFrame = ({
	meta,
	children,
}: {
	meta: ToolMeta;
	children: ReactNode;
}) => (
	<Page>
		<EntityHeader
			context={meta.context}
			title={meta.title}
			details={meta.details}
		/>
		<div className="ds-tool">{children}</div>
	</Page>
);

export const toolPage = <Props extends object>(
	Content: ComponentType<Props>,
	metaOf: ToolMeta | ((props: Props) => ToolMeta),
) => {
	const Tool = (props: Props) => (
		<ToolFrame meta={typeof metaOf === "function" ? metaOf(props) : metaOf}>
			<Content {...props} />
		</ToolFrame>
	);
	return Tool;
};
