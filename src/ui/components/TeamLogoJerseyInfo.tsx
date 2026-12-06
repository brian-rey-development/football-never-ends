import { Cluster, Stack, TeamMark, Text } from "@fne/ui";
import { useLayoutEffect, useState } from "react";
import type { FaceConfig } from "facesjs";
import { toWorker } from "../util/toWorker.ts";
import { Avatar } from "./domain/avatar/Avatar.tsx";
import { JerseyNumber } from "./JerseyNumber.tsx";

const SAMPLE_NUMBER = "35";
const FACE_WIDTH = 100;

export const TeamLogoJerseyInfo = ({
	brandedTeam,
	selectedTeam,
}: {
	brandedTeam: {
		colors: [string, string, string];
		imgURL?: string;
		jersey?: string;
		name: string;
	};
	selectedTeam: {
		abbrev: string;
		region: string;
	};
}) => {
	const [face, setFace] = useState<FaceConfig | undefined>();

	useLayoutEffect(() => {
		(async () => {
			setFace(await toWorker("main", "generateJerseyFace", undefined));
		})();
	}, []);

	return (
		<Stack gap="sm">
			<Text tone={undefined} as="p">
				<b>
					{selectedTeam.region} {brandedTeam.name} ({selectedTeam.abbrev})
				</b>
			</Text>
			<Cluster gap="md">
				<TeamMark
					team={{
						abbrev: selectedTeam.abbrev,
						imgURL: brandedTeam.imgURL,
						color: brandedTeam.colors[0],
					}}
					size="hero"
				/>
				<div style={{ width: FACE_WIDTH }}>
					{face ? (
						<Avatar
							kind="player"
							colors={brandedTeam.colors}
							face={face}
							number={SAMPLE_NUMBER}
						/>
					) : null}
				</div>
				<JerseyNumber
					number={SAMPLE_NUMBER}
					start={2002}
					end={2004}
					t={{
						colors: brandedTeam.colors,
						name: brandedTeam.name,
						region: selectedTeam.region,
					}}
				/>
			</Cluster>
		</Stack>
	);
};
