import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, it } from "node:test";
import { ShellPath } from "./shell-path.service";

const STARTED_WITH = "/usr/bin:/bin";

describe("ShellPath", () => {
  let environment: NodeJS.ProcessEnv;

  beforeEach(async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "coder-shell-path-"));

    await writeFile(path.join(home, ".profile"), 'echo "Last login"\nexport PATH="/coder/bin:$PATH"\n');

    environment = {
      HOME: home,
      PATH: STARTED_WITH,
    };
  });

  it("takes the PATH the login shell holds, past what the shell's own files print", async () => {
    const shellPath = new ShellPath("/bin/sh", environment);

    await shellPath.adopt();

    assert.equal(environment.PATH?.startsWith("/coder/bin:"), true);
    assert.equal(environment.PATH?.includes("Last login"), false);
  });

  it("keeps the PATH it was started with when the shell fails", async () => {
    const shellPath = new ShellPath("/usr/bin/false", environment);

    await shellPath.adopt();

    assert.equal(environment.PATH, STARTED_WITH);
  });

  it("keeps the PATH it was started with where the system names no shell", async () => {
    const shellPath = new ShellPath(null, environment);

    await shellPath.adopt();

    assert.equal(environment.PATH, STARTED_WITH);
  });
});
