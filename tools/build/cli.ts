import { build } from "./build.ts";
import { generateVersionNumber } from "./generateVersionNumber.ts";

await build(generateVersionNumber());
