import { copy, fill } from "../copy.ts";
export const PopText = ({
	className,
	numActiveTeams,
	teams,
	tid,
}: {
	className?: string;
	numActiveTeams: number;
	teams: {
		tid: number;
		pop?: number;
		popRank: number;
	}[];
	tid: number | undefined;
}) => {
	if (tid === undefined) {
		return null;
	}

	if (tid >= 0) {
		const t = teams.find((t2) => t2.tid === tid);
		if (t) {
			let size;
			if (t.popRank <= Math.ceil((3 / 30) * numActiveTeams)) {
				size = copy.popText.sizes.veryLarge;
			} else if (t.popRank <= Math.ceil((8 / 30) * numActiveTeams)) {
				size = copy.popText.sizes.large;
			} else if (t.popRank <= Math.ceil((16 / 30) * numActiveTeams)) {
				size = copy.popText.sizes.normal;
			} else if (t.popRank <= Math.ceil((24 / 30) * numActiveTeams)) {
				size = copy.popText.sizes.small;
			} else {
				size = copy.popText.sizes.verySmall;
			}

			return (
				<span className={className}>
					{fill(
						t.pop !== undefined
							? copy.popText.withPop
							: copy.popText.withoutPop,
						{ pop: t.pop?.toFixed(1) ?? "", rank: t.popRank, size },
					)}
					<br />
				</span>
			);
		}
	}

	return <span className={className}>{copy.popText.unknown}</span>;
};
