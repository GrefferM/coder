/** Printed on its own line before and after the `PATH`, so what a shell's own files print around it is told apart. */
export const SHELL_PATH_MARK = "__CODER_SHELL_PATH__";

/** A login, interactive shell, since a `PATH` is as often made in the interactive file as in the login one. */
export const SHELL_PATH_ARGUMENTS = ["-ilc", `echo ${SHELL_PATH_MARK}; printenv PATH; echo ${SHELL_PATH_MARK}`];

/** How long a shell is given to answer before it is let go. */
export const SHELL_PATH_TIMEOUT_MS = 10_000;
