import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { SHELL_PATH_ARGUMENTS, SHELL_PATH_MARK, SHELL_PATH_TIMEOUT_MS } from "../constants";

const run = promisify(execFile);

/** The `PATH` of the person's own shell, which a process the system starts is not handed. */
export class ShellPath {
  constructor(
    /** The person's login shell; `null` where the system names none. */
    private readonly shell: string | null,
    private readonly environment: NodeJS.ProcessEnv,
  ) {}

  /** Puts the shell's `PATH` over the environment's; a shell that says none leaves it as it was. */
  async adopt(): Promise<void> {
    const printed = await this.printed();
    const [, marked] = printed.split(SHELL_PATH_MARK);
    const held = marked?.trim() ?? "";

    if (held === "") {
      return;
    }

    this.environment.PATH = held;
  }

  /** Everything the shell printed when asked; nothing where there is no shell, it failed or it would not end. */
  private async printed(): Promise<string> {
    if (this.shell === null) {
      return "";
    }

    try {
      const { stdout } = await run(this.shell, SHELL_PATH_ARGUMENTS, {
        env: this.environment,
        timeout: SHELL_PATH_TIMEOUT_MS,
      });

      return stdout;
    } catch {
      // A shell that fails has said nothing, and the process keeps the PATH it was started with.
      return "";
    }
  }
}
