import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useServerSection } from "./use-server-section";
import { MCP_SECRETS_HELD_CHANNEL } from "../../../../../../contracts";
import { aConfig, standInBridge } from "../../../../testing";
import type { OpenProject, ProjectMcpServer } from "../../../../interfaces";
import type { ServerWrites } from "../use-server-writes";

const SERVER: ProjectMcpServer = {
  id: "99999999-9999-4999-8999-999999999999",
  name: "exa-mcp",
  isLocal: true,
  run: "npx -y exa-mcp-server",
  address: "",
  signIn: "none",
  env: ["EXA_API_KEY"],
};

const PROJECT: OpenProject = {
  directory: "/tmp/coder",
  config: aConfig({
    servers: [SERVER],
  }),
  print: "print",
  view: null,
};

/** A machine holding nothing for the server, and the writes that record what they were handed. */
function standing(): ServerWrites {
  standInBridge({
    invoke: vi.fn(async (channel: string) =>
      channel === MCP_SECRETS_HELD_CHANNEL
        ? {
            token: null,
            env: {},
          }
        : undefined,
    ),
  });

  return {
    saveServer: vi.fn(async () => SERVER.id),
    deleteServer: vi.fn(async () => undefined),
  };
}

describe("useServerSection", () => {
  it("hands the write what was typed, and counts a writing of values under a declaration left as it stood", async () => {
    const writes = standing();
    const { result } = renderHook(() => useServerSection(PROJECT, writes));

    act(() => result.current.openForm(SERVER.id));
    act(() => result.current.editSecret("EXA_API_KEY", "sk-exa"));

    await act(async () => {
      await result.current.saveForm();
    });

    expect(writes.saveServer).toHaveBeenCalledWith(
      SERVER.id,
      expect.objectContaining({
        run: SERVER.run,
      }),
      {
        EXA_API_KEY: "sk-exa",
      },
    );
    expect(result.current.revalued).toEqual({
      [SERVER.id]: 1,
    });
    await waitFor(() => expect(result.current.openServerId).toBeNull());
  });

  it("counts nothing when the declaration changed with the values, since the file asks the server again", async () => {
    const writes = standing();
    const { result } = renderHook(() => useServerSection(PROJECT, writes));

    act(() => result.current.openForm(SERVER.id));
    act(() =>
      result.current.editForm({
        run: "npx -y exa-mcp-server@2",
      }),
    );
    act(() => result.current.editSecret("EXA_API_KEY", "sk-exa"));

    await act(async () => {
      await result.current.saveForm();
    });

    expect(result.current.revalued).toEqual({});
  });

  it("counts nothing when no value was typed", async () => {
    const writes = standing();
    const { result } = renderHook(() => useServerSection(PROJECT, writes));

    act(() => result.current.openForm(SERVER.id));
    act(() =>
      result.current.editForm({
        name: "exa",
      }),
    );

    await act(async () => {
      await result.current.saveForm();
    });

    expect(result.current.revalued).toEqual({});
  });
});
