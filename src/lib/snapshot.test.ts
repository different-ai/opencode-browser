import { expect, test } from "bun:test";
import { CDPClient } from "./cdp";
import { resolveUid, takeSnapshot } from "./snapshot";

class FixtureClient extends CDPClient {
  constructor(private readonly nodes: Record<string, unknown>[]) {
    super("ws://fixture");
  }

  async send(method: string): Promise<Record<string, unknown>> {
    expect(method).toBe("Accessibility.getFullAXTree");
    return { nodes: this.nodes };
  }
}

const root = {
  nodeId: "root",
  role: { value: "RootWebArea" },
  name: { value: "Fixture" },
  backendDOMNodeId: 1,
  childIds: ["wrapper"],
};

const input = {
  nodeId: "input",
  role: { value: "textbox" },
  name: { value: "Name" },
  backendDOMNodeId: 10,
};

test("preserves an input beneath nested ignored wrappers", async () => {
  const snapshot = await takeSnapshot(new FixtureClient([
    root,
    {
      nodeId: "wrapper",
      role: { value: "none" },
      ignored: true,
      childIds: ["inner"],
    },
    {
      nodeId: "inner",
      role: { value: "none" },
      ignored: true,
      childIds: ["input"],
    },
    input,
  ]));

  expect(snapshot.text).toContain('textbox "Name"');
  expect(snapshot.text).not.toContain(" none");
  const node = [...snapshot.byUid.values()].find((node) => node.name === "Name")!;
  expect(resolveUid(snapshot, node.uid)?.backendNodeId).toBe(10);
});

test("preserves all accessible children of an ignored wrapper", async () => {
  const snapshot = await takeSnapshot(new FixtureClient([
    root,
    {
      nodeId: "wrapper",
      role: { value: "none" },
      ignored: true,
      childIds: ["input", "button"],
    },
    input,
    {
      nodeId: "button",
      role: { value: "button" },
      name: { value: "Submit" },
      backendDOMNodeId: 11,
    },
  ]));

  expect(snapshot.text).toContain('textbox "Name"');
  expect(snapshot.text).toContain('button "Submit"');
  const nodes = [...snapshot.byUid.values()].filter((node) => node.name === "Name" || node.name === "Submit");
  expect(nodes.map((node) => resolveUid(snapshot, node.uid)?.backendNodeId)).toEqual([10, 11]);
});

test("still omits an empty ignored wrapper", async () => {
  const snapshot = await takeSnapshot(new FixtureClient([
    root,
    {
      nodeId: "wrapper",
      role: { value: "none" },
      ignored: true,
      childIds: [],
    },
  ]));

  expect(snapshot.text).toBe('[1] RootWebArea "Fixture"');
  expect(snapshot.byUid.size).toBe(1);
});
