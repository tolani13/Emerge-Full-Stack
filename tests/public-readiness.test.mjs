import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("public docs frame the project as an honest workbench", () => {
  const readme = read("README.md");

  assert.match(readme, /^# Emerge/m);
  assert.match(readme, /portfolio\/workbench project, not production software/);
  assert.match(readme, /Demo Walkthrough/);
  assert.match(readme, /pnpm run typecheck` is expected to pass/);
});

test("OpenAPI contract exposes the fields used by the app", () => {
  const spec = read("lib/api-spec/openapi.yaml");

  assert.match(spec, /description: Emerge/);
  assert.match(spec, /name: status\s+in: query/);
  assert.match(spec, /riskScore:\s+type: integer/);
  assert.match(spec, /confidenceScore:\s+type: integer/);
  assert.match(spec, /actionTypeSlug:\s+type: string/);
});

test("tracked files do not include host scaffolding or scratch prompt artifacts", () => {
  const tracked = execFileSync("git", ["ls-files"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });

  assert.doesNotMatch(tracked, new RegExp(`(^|/)\\.re${"plit"}$`, "m"));
  assert.doesNotMatch(tracked, new RegExp(`re${"plit"}\\.md$`, "m"));
  assert.doesNotMatch(tracked, new RegExp(`attached_${"assets"}/`));
  assert.doesNotMatch(tracked, new RegExp(`mockup-${"sandbox"}/`));
});

test("architecture visual used by the README exists", () => {
  assert.equal(
    existsSync(new URL("../docs/assets/emerge-architecture.svg", import.meta.url)),
    true,
  );
});
