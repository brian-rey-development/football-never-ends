import type { ReactNode } from "react";
import { Page, PageHeader, Panel } from "@fne/ui";
import { initView } from "./initView.ts";

export const genStaticPage = (
	name: string,
	title: string,
	content: ReactNode,
	inLeague: boolean,
) => {
	return initView({
		id: name,
		inLeague,
		Component: () => (
			<Page>
				<PageHeader title={title} />
				<Panel>{content}</Panel>
			</Page>
		),
	});
};
