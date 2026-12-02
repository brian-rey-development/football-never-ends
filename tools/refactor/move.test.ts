import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { moveFiles } from "./move.ts";

const FIXTURE: Record<string, string> = {
	"src/lib/helper.ts": "export const helper = 1;\n",
	"src/lib/deep/leaf.ts":
		'import { helper } from "../helper.ts";\nexport const leaf = helper;\n',
	"src/feature/index.ts":
		'export * from "./impl.ts";\nexport { helper } from "../lib/helper.ts";\n',
	"src/feature/impl.ts":
		'import { leaf } from "../lib/deep/leaf.ts";\nimport data from "../../data/table.json";\nexport const impl = leaf;\nexport { data };\n',
	"src/feature/impl.test.ts": [
		'import { vi } from "vitest";',
		'import { impl } from "./impl.ts";',
		'vi.mock("../lib/helper.ts", () => ({ helper: 2 }));',
		'vi.mock("./impl.ts");',
		'const actual = await vi.importActual<typeof import("../lib/helper.ts")>("../lib/helper.ts");',
		"export { impl, actual };",
		"",
	].join("\n"),
	"src/app/main.tsx": [
		'import { impl } from "../feature";',
		'import { leaf } from "../lib/deep/leaf.ts";',
		'import type { helper as H } from "../lib/helper.js";',
		'import "./styles.scss";',
		'const lazy = () => import("../lib/helper.ts");',
		'const worker = new URL("../lib/helper.ts", import.meta.url);',
		"export { impl, leaf, lazy, worker };",
		"",
	].join("\n"),
	"src/app/styles.scss":
		'@use "../lib/theme" as *;\n@import "../lib/_plain", "./local";\n',
	"src/app/local.scss": ".a { color: red; }\n",
	"src/lib/_theme.scss": "$c: red;\n",
	"src/lib/_plain.scss": ".b { color: blue; }\n",
	"tools/script.ts":
		'import { helper } from "../src/lib/helper.ts";\nexport { helper };\n',
	"data/table.json": "{}\n",
	"tsconfig.node.json":
		'{ "files": ["src/lib/helper.ts", "src/feature/*.ts"] }\n',
	"package.json":
		'{ "scripts": { "dev": "node tools/watch/cli.ts", "lint": "oxlint tools/watch" } }\n',
	"tools/watch/cli.ts": "export {};\n",
	"src/theme/light.scss": ".l { color: white; }\n",
	"src/theme/_tok.scss": "$t: 1;\n",
	"src/theme/main.scss": '@import "light";\n@use "tok";\n',
};

let root = "";

const read = (file: string): string =>
	readFileSync(path.join(root, file), "utf8");

const git = (...args: string[]): string =>
	execFileSync("git", args, { cwd: root, encoding: "utf8" });

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), "fne-move-"));
	for (const [file, text] of Object.entries(FIXTURE)) {
		mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
		writeFileSync(path.join(root, file), text);
	}
	git("init", "-q");
	git("add", "-A");
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

describe("moveFiles", () => {
	test("moves a file and a folder in one batch and rewrites every specifier", () => {
		const result = moveFiles({
			root,
			pairs: [
				["src/lib/helper.ts", "src/core/math/helper.ts"],
				["src/feature", "src/features/feature"],
			],
		});

		expect(result.filesMoved).toBe(4);
		expect(existsSync(path.join(root, "src/lib/helper.ts"))).toBe(false);
		expect(existsSync(path.join(root, "src/features/feature/impl.ts"))).toBe(
			true,
		);
		const tracked = git("ls-files");
		expect(tracked).toContain("src/core/math/helper.ts");
		expect(tracked).not.toContain("src/lib/helper.ts");

		expect(read("src/lib/deep/leaf.ts")).toContain(
			'from "../../core/math/helper.ts"',
		);
		expect(read("src/features/feature/index.ts")).toBe(
			'export * from "./impl.ts";\nexport { helper } from "../../core/math/helper.ts";\n',
		);
		expect(read("src/features/feature/impl.ts")).toContain(
			'from "../../lib/deep/leaf.ts"',
		);
		expect(read("src/features/feature/impl.ts")).toContain(
			'from "../../../data/table.json"',
		);
		expect(read("tools/script.ts")).toContain(
			'from "../src/core/math/helper.ts"',
		);
		expect(read("tsconfig.node.json")).toBe(
			'{ "files": ["src/core/math/helper.ts", "src/features/feature/*.ts"] }\n',
		);
	});

	test("rewrites vi.mock, importActual, dynamic imports, type imports, URLs and barrels", () => {
		moveFiles({
			root,
			pairs: [
				["src/lib/helper.ts", "src/core/math/helper.ts"],
				["src/feature", "src/features/feature"],
			],
		});

		const test = read("src/features/feature/impl.test.ts");
		expect(test).toContain('vi.mock("../../core/math/helper.ts"');
		expect(test).toContain('vi.mock("./impl.ts")');
		expect(test).toContain('typeof import("../../core/math/helper.ts")');
		expect(test).toContain('("../../core/math/helper.ts")');

		const main = read("src/app/main.tsx");
		expect(main).toContain('from "../features/feature"');
		expect(main).toContain('from "../core/math/helper.js"');
		expect(main).toContain('import("../core/math/helper.ts")');
		expect(main).toContain(
			'new URL("../core/math/helper.ts", import.meta.url)',
		);
		expect(main).toContain('import "./styles.scss"');
	});

	test("rewrites scss @use and @import keeping partial and extension style", () => {
		moveFiles({
			root,
			pairs: [
				["src/lib/_theme.scss", "src/styles/_theme.scss"],
				["src/lib/_plain.scss", "src/styles/plain/_plain.scss"],
			],
		});

		expect(read("src/app/styles.scss")).toBe(
			'@use "../styles/theme" as *;\n@import "../styles/plain/_plain", "./local";\n',
		);
	});

	test("keeps relative paths between files that move together", () => {
		moveFiles({ root, pairs: [["src/lib", "packages/lib/src"]] });

		expect(read("packages/lib/src/deep/leaf.ts")).toContain(
			'from "../helper.ts"',
		);
		expect(read("src/app/main.tsx")).toContain(
			'from "../../packages/lib/src/deep/leaf.ts"',
		);
	});

	test("uses the package name only with the alias flag", () => {
		moveFiles({
			root,
			alias: true,
			pairs: [["src/lib", "packages/lib/src"]],
		});

		expect(read("src/app/main.tsx")).toContain('from "@fne/lib"');
		expect(read("tools/script.ts")).toContain('from "@fne/lib"');
		expect(read("packages/lib/src/deep/leaf.ts")).toContain(
			'from "../helper.ts"',
		);
	});

	test("moving there and back restores every file byte for byte", () => {
		moveFiles({
			root,
			pairs: [
				["src/lib/helper.ts", "src/core/helper.ts"],
				["src/feature", "src/features/feature"],
			],
		});
		moveFiles({
			root,
			pairs: [
				["src/core/helper.ts", "src/lib/helper.ts"],
				["src/features/feature", "src/feature"],
			],
		});

		for (const [file, text] of Object.entries(FIXTURE)) {
			expect(read(file)).toBe(text);
		}
		expect(existsSync(path.join(root, "src/core"))).toBe(false);
	});

	test("dry run changes nothing and refuses bad batches", () => {
		const result = moveFiles({
			root,
			dryRun: true,
			pairs: [["src/lib/helper.ts", "src/core/helper.ts"]],
		});

		expect(result.filesRewritten).toBeGreaterThan(0);
		expect(read("tools/script.ts")).toBe(FIXTURE["tools/script.ts"]);
		expect(() =>
			moveFiles({ root, pairs: [["src/lib/helper.ts", "src/app/main.tsx"]] }),
		).toThrow("already exists");
		expect(() =>
			moveFiles({ root, pairs: [["src/nothing.ts", "src/else.ts"]] }),
		).toThrow("does not exist");
	});

	test("rewrites bare scss specifiers when the target moves", () => {
		moveFiles({
			root,
			pairs: [
				["src/theme/light.scss", "src/styles/light.scss"],
				["src/theme/_tok.scss", "src/styles/_tok.scss"],
			],
		});

		expect(read("src/theme/main.scss")).toBe(
			'@import "../styles/light";\n@use "../styles/tok";\n',
		);
	});

	test("rewrites bare scss specifiers when the importer moves", () => {
		moveFiles({ root, pairs: [["src/theme/main.scss", "src/app/main.scss"]] });

		expect(read("src/app/main.scss")).toBe(
			'@import "../theme/light";\n@use "../theme/tok";\n',
		);
	});

	test("rewrites paths inside package.json script strings", () => {
		moveFiles({ root, pairs: [["tools/watch", "tools/dev/watch"]] });

		expect(read("package.json")).toBe(
			'{ "scripts": { "dev": "node tools/dev/watch/cli.ts", "lint": "oxlint tools/dev/watch" } }\n',
		);
	});
});
