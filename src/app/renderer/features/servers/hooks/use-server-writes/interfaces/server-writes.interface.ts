import type { ServerFormValues } from "../../../interfaces";

/** A server declared or changed, and a server removed with its grants and secrets. */
export interface ServerWrites {
  /**
   * Returns the server's id; a new one is named here and its secrets are held by that name. `secrets` is what was typed
   * this time, by variable name, the token under the empty one.
   */
  saveServer: (serverId: string | null, values: ServerFormValues, secrets: Record<string, string>) => Promise<string>;
  deleteServer: (serverId: string) => Promise<void>;
}
