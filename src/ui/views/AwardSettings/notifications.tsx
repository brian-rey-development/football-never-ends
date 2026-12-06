import { showNotification } from "../../util/showNotification.ts";

export const showErrors = (errorMessages: string[]) => {
	showNotification({
		type: "error",
		text: (
			<>
				{errorMessages.map((errorMessage, i) => (
					<p key={i}>{errorMessage}</p>
				))}
			</>
		),
	});
};

export const showError = (error: Error) =>
	showNotification({ type: "error", text: error.message });
