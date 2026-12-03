import { svgsIndex } from "facesjs";
import { choice } from "../../../common/random.ts";

const genRandomJersey = () => {
	const jerseys = svgsIndex.jersey.filter((id) => id.startsWith("football"));
	const jersey = choice(jerseys);
	return jersey;
};

export default genRandomJersey;
