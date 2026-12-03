import * as React from "react";
import { reportError } from "../util/reportError.ts";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { copy } from "../copy.ts";

const FallbackGlobal = ({ error, info }: { error: Error; info?: unknown }) => {
	console.log(error, info);
	useTitleBar({
		title: copy.errorBoundary.title,
		hideNewWindow: true,
	});
	return (
		<>
			<p>{error.message}</p>
			<pre>{error.stack}</pre>
		</>
	);
};

const FallbackLocal = ({ error, info }: { error: Error; info?: unknown }) => {
	console.log(error, info);
	return (
		<p>
			<span className="text-danger">{copy.errorBoundary.label}</span>{" "}
			{error.message}
		</p>
	);
};

type FallbackProps = { error: Error; info?: unknown };

type Props = {
	children: React.ReactNode;
	FallbackComponent: React.ComponentType<FallbackProps>;
};

type State = { error?: Error; info?: React.ErrorInfo };

class ReactErrorBoundary extends React.Component<Props, State> {
	override state: State = {};

	static getDerivedStateFromError(error: Error): State {
		return { error };
	}

	override componentDidCatch(error: Error, info: React.ErrorInfo) {
		this.setState({ info });
		reportError(error);
	}

	override render() {
		const { error, info } = this.state;
		if (error) {
			return <this.props.FallbackComponent error={error} info={info} />;
		}
		return this.props.children;
	}
}

export const ErrorBoundary = ({
	children,
	local,
}: {
	children: React.ReactNode;
	local?: boolean;
}) => {
	return (
		<ReactErrorBoundary
			FallbackComponent={local ? FallbackLocal : FallbackGlobal}
		>
			{children}
		</ReactErrorBoundary>
	);
};
