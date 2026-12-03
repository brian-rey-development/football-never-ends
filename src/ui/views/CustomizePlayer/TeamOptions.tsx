import { orderBy } from "../../../common/utils.ts";

export const TeamOptions = ({
	teams,
}: {
	teams: { tid: number; text: string }[];
}) => (
	<>
		{orderBy(teams, ["text", "tid"]).map((t) => {
			return (
				<option key={t.tid} value={t.tid}>
					{t.text}
				</option>
			);
		})}
	</>
);
