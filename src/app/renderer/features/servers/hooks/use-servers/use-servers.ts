import { useCallback, useEffect, useRef, useState } from "react";
import { closeServer, lookServer, seenServer, sweepServerKeys } from "../../api";
import { serverReach } from "../../logic";
import { isConsentMissing } from "../../../../interfaces";
import type { McpLook, ProjectMcpServer } from "../../../../interfaces";
import type { ServersState } from "./interfaces";

/**
 * Every declared server, asked what it hands over. The answer is held only while the project is open, never written
 * down. A remote server is asked once when the project names it; a local one is started by nobody but a person, so it
 * stands unknown until «ЗАПУСТИТИ». Either is asked again on request, and once it has been asked, when it is redeclared
 * or the values this machine holds for it are written (`revalued`, by server id).
 */
export function useServers(
  directory: string,
  servers: ProjectMcpServer[],
  revalued: Record<string, number>,
): ServersState {
  const [looks, setLooks] = useState<Record<string, McpLook>>({});
  // When each ask began, from which the row counts a clock up.
  const [askingSince, setAskingSince] = useState<Record<string, number>>({});
  // The declared list as it stands now, so `look` stays one callback.
  const declared = useRef(servers);

  declared.current = servers;
  /**
   * Which servers have been asked and how each stood then; a server whose address, sign-in or values changed is a
   * different server behind the same id, so its old answer is dropped.
   */
  const asked = useRef(new Map<string, string>());
  /**
   * The turn of asking each server is on. An ask cannot be recalled, so «СКАСУВАТИ» moves to the next turn and the
   * earlier turn's answer is dropped on arrival.
   */
  const turns = useRef(new Map<string, number>());
  /** The servers asked in this session; only those are asked afresh when redeclared. */
  const raised = useRef(new Set<string>());

  const ask = useCallback(
    (serverId: string) => {
      const server = declared.current.find((held) => held.id === serverId) ?? null;

      if (server === null) {
        return;
      }

      const turn = (turns.current.get(serverId) ?? 0) + 1;

      raised.current.add(serverId);
      turns.current.set(serverId, turn);
      setAskingSince((asking) => (asking[serverId] === undefined ? started(asking, serverId) : asking));
      void lookServer(directory, server)
        .then((look) => {
          if (turns.current.get(serverId) !== turn) {
            return;
          }

          // A line not agreed to started nothing and says nothing of the server: the row stays unknown.
          setLooks((held) =>
            isConsentMissing(look)
              ? withoutLook(held, serverId)
              : {
                  ...held,
                  [serverId]: look,
                },
          );
        })
        .finally(() => {
          if (turns.current.get(serverId) !== turn) {
            return;
          }

          setAskingSince((asking) => without(asking, serverId));
        });
    },
    [directory],
  );

  const restart = useCallback(
    (serverId: string) => {
      setAskingSince((asking) => (asking[serverId] === undefined ? started(asking, serverId) : asking));
      void closeServer(serverId).then(() => ask(serverId));
    },
    [ask],
  );

  /** «СКАСУВАТИ»: releases the process, ends the row's waiting and drops what the server said before. */
  const cancel = useCallback((serverId: string) => {
    turns.current.set(serverId, (turns.current.get(serverId) ?? 0) + 1);
    setAskingSince((asking) => without(asking, serverId));
    setLooks((held) => withoutLook(held, serverId));
    void closeServer(serverId);
  }, []);

  /**
   * «ЗУПИНИТИ»: lets the process go and drops what the server said, as «СКАСУВАТИ» does, and forgets that it was
   * raised, so a change of its line in the file starts nothing. The consent to its line stays on this machine.
   */
  const stop = useCallback(
    (serverId: string) => {
      raised.current.delete(serverId);
      cancel(serverId);
    },
    [cancel],
  );

  /** The page was opened, so the «34 → 33» arrow goes out here as well as on this machine. */
  const seen = useCallback((serverId: string) => {
    void seenServer(serverId);
    setLooks((held) => {
      const look = held[serverId];

      if (look === undefined || look.wasCount === null) {
        return held;
      }

      return {
        ...held,
        [serverId]: {
          ...look,
          wasCount: null,
        },
      };
    });
  }, []);

  /** Finishes a deletion interrupted by an app close: the debt left written is paid once when the project opens. */
  const swept = useRef(false);

  useEffect(() => {
    if (swept.current) {
      return;
    }

    swept.current = true;
    void sweepServerKeys(servers.map((server) => server.id));
  }, [servers]);

  // A server the project does not name is forgotten with its answer.
  useEffect(() => {
    const ids = new Set(servers.map((server) => server.id));
    // Declared anew or given other values since it was asked, so its answer is the old server's and is dropped.
    const redeclared = new Set(
      servers
        .filter((server) => {
          const asFound = asked.current.get(server.id);

          return asFound !== undefined && asFound !== asAsked(server, revalued);
        })
        .map((server) => server.id),
    );

    setLooks((held) => {
      const kept = Object.fromEntries(Object.entries(held).filter(([id]) => ids.has(id) && !redeclared.has(id)));

      return Object.keys(kept).length === Object.keys(held).length ? held : kept;
    });

    for (const id of asked.current.keys()) {
      if (!ids.has(id)) {
        asked.current.delete(id);
        raised.current.delete(id);
      }
    }

    // A remote server is asked when first named; any server already asked is asked afresh when redeclared or given
    // other values, since its process is stale. A local one named for the first time is left alone: opening a project
    // runs nothing.
    for (const server of servers) {
      const reach = asAsked(server, revalued);

      if (asked.current.get(server.id) === reach) {
        continue;
      }

      const isNew = !asked.current.has(server.id);

      asked.current.set(server.id, reach);

      if (raised.current.has(server.id)) {
        restart(server.id);

        continue;
      }

      if (isNew && !server.isLocal) {
        ask(server.id);
      }
    }
  }, [servers, revalued, ask, restart]);

  return {
    looks,
    askingSince,
    look: ask,
    restart,
    stop,
    cancel,
    seen,
  };
}

/** A server as it stands when asked: how it is reached, and which writing of its values on this machine it is under. */
function asAsked(server: ProjectMcpServer, revalued: Record<string, number>): string {
  return `${serverReach(server)}\n${revalued[server.id] ?? 0}`;
}

/** Records the moment an ask begins, for the row's clock. */
function started(asking: Record<string, number>, serverId: string): Record<string, number> {
  return {
    ...asking,
    [serverId]: Date.now(),
  };
}

function without(asking: Record<string, number>, serverId: string): Record<string, number> {
  return Object.fromEntries(Object.entries(asking).filter(([id]) => id !== serverId));
}

function withoutLook(looks: Record<string, McpLook>, serverId: string): Record<string, McpLook> {
  return Object.fromEntries(Object.entries(looks).filter(([id]) => id !== serverId));
}
