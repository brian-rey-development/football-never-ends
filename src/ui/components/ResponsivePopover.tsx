import { type ReactNode, useState } from "react";
import { Dialog, Popover } from "@fne/ui";

export const ResponsivePopover = ({
	label,
	modalHeader,
	modalBody,
	popoverContent,
	renderTarget,
	toggle,
}: {
	label: string;
	modalHeader: ReactNode;
	modalBody: ReactNode;
	popoverContent: ReactNode;
	renderTarget: (props: { onClick?: () => void }) => ReactNode;
	toggle?: () => void;
}) => {
	const [showModal, setShowModal] = useState(false);

	if (window.mobile) {
		return (
			<>
				{renderTarget({
					onClick: () => {
						setShowModal(true);
						if (toggle) {
							toggle();
						}
					},
				})}
				<Dialog
					open={showModal}
					onClose={() => {
						setShowModal(false);
					}}
					size="sm"
					title={modalHeader}
				>
					{modalBody}
				</Dialog>
			</>
		);
	}

	return (
		<Popover
			label={label}
			trigger={({ onClick }) => renderTarget({ onClick })}
			onOpen={toggle}
		>
			{popoverContent}
		</Popover>
	);
};
