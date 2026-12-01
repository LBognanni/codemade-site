import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildGraph } from "../../assets/js/git-branch-visualizer/graph.js";
import { parseLog } from "../../assets/js/git-branch-visualizer/log.js";

// Captured with git log --all --topo-order --date=iso-strict
// --pretty=format:"%H%x1f%P%x1f%D%x1f%an%x1f%ad%x1f%s"
const mergeLog = readFileSync(new URL("./fixtures/merge-log.txt", import.meta.url), "utf8");

test("parses the advertised Git log format, including both merge parents and decorations", () => {
  const commits = parseLog(mergeLog);

  assert.equal(commits.length, 7);
  assert.deepEqual(commits[0], {
    hash: "c6d47f9b03a60b3746030a0aef5544e76c59f154",
    parents: [
      "d56ec3502401071226897de38eabc40d033c60f0",
      "c8d0c7391223f2c70cef31b1a6d76567aab40442",
    ],
    refs: ["HEAD -> main"],
    author: "Ada Example",
    date: "2024-01-07T09:30:00+01:00",
    subject: "Merge feature into main",
  });
  assert.deepEqual(commits[1].refs, ["origin/feature", "feature"]);
  assert.deepEqual(commits[2].refs, []);
  assert.deepEqual(commits.at(-1).refs, ["tag: v1.0"]);
  assert.deepEqual(commits.at(-1).parents, []);
});

test("skips malformed lines and normalizes refs while preserving separators inside subjects", () => {
  const lines = [
    "",
    "branch graph text",
    "abcdef0\x1f\x1f",
    "not-a-hash\x1f\x1f\x1fAda\x1f2024-01-01\x1fInvalid",
    " abcdef1 \x1f abcdef2   abcdef3 \x1f HEAD->main, , tag:v1, origin/main \x1f Ada \x1f 2024-01-01 \x1f Subject\x1fwith a separator ",
    "",
  ];

  assert.deepEqual(parseLog(lines.join("\r\n")), [{
    hash: "abcdef1",
    parents: ["abcdef2", "abcdef3"],
    refs: ["HEAD -> main", "tag: v1", "origin/main"],
    author: "Ada",
    date: "2024-01-01",
    subject: "Subject\x1fwith a separator",
  }]);
  assert.deepEqual(parseLog(" \n\n "), []);
});

test("compresses merge history into ordered fragments and rejoins the lanes at the fork", () => {
  const graph = buildGraph(parseLog(mergeLog));
  const { nodes, edges, nodeByHash, laneCount } = graph;

  assert.equal(laneCount, 2);
  assert.equal(nodes[0].isMerge, true);
  assert.equal(nodes[0].isLeaf, true);
  assert.equal(nodes[3].isRoot, true);
  assert.equal(nodeByHash[nodes[2].hash], nodes[2]);
  assert.deepEqual(nodes.map(node => [
    node.hash.slice(0, 7), node.lane, node.row, node.branchLabel, node.branchInferred,
  ]), [
    ["c6d47f9", 0, 0, "main", false],
    ["c8d0c73", 1, 1, "origin/feature", false],
    ["011a111", 0, 2, "main", true],
    ["901677a", 0, 3, "v1.0", false],
  ]);
  assert.deepEqual(edges.map(edge => ({
    from: edge.fromHash.slice(0, 7),
    to: edge.toHash.slice(0, 7),
    commits: edge.commits.map(commit => commit.hash.slice(0, 7)),
    isPrimary: edge.isPrimary,
    branch: edge.branchLabel,
  })), [
    { from: "c6d47f9", to: "011a111", commits: ["d56ec35", "18de91c"], isPrimary: true, branch: "main" },
    { from: "c6d47f9", to: "c8d0c73", commits: [], isPrimary: false, branch: "main" },
    { from: "c8d0c73", to: "011a111", commits: ["1a4867e"], isPrimary: true, branch: "origin/feature" },
    { from: "011a111", to: "901677a", commits: [], isPrimary: true, branch: "main" },
  ]);
});

test("keeps a named commit in a linear history as a node and prefers its branch to its tag", () => {
  const commits = parseLog([
    "abcdef1\x1fabcdef2\x1f\x1fAda\x1f2024-01-03\x1fUnlabelled tip",
    "abcdef2\x1fabcdef3\x1ftag: v1, release\x1fAda\x1f2024-01-02\x1fNamed commit",
    "abcdef3\x1f\x1f\x1fAda\x1f2024-01-01\x1fRoot",
  ].join("\n"));
  const { nodes, edges } = buildGraph(commits);

  assert.deepEqual(nodes.map(node => [node.hash, node.branchLabel, node.branchInferred]), [
    ["abcdef1", null, false],
    ["abcdef2", "release", false],
    ["abcdef3", "release", true],
  ]);
  assert.deepEqual(edges.map(edge => [edge.fromHash, edge.toHash, edge.commits]), [
    ["abcdef1", "abcdef2", []],
    ["abcdef2", "abcdef3", []],
  ]);
});

test("keeps intermediate commits on a fragment ending at a missing parent", () => {
  const commits = parseLog([
    "abcdef1\x1fabcdef2\x1fmain\x1fAda\x1f2024-01-03\x1fTip",
    "abcdef2\x1fabcdef3\x1f\x1fAda\x1f2024-01-02\x1fIntermediate commit",
  ].join("\n"));
  const { nodes, edges, nodeByHash } = buildGraph(commits);

  assert.deepEqual(nodes.map(node => node.hash), ["abcdef1", "abcdef3"]);
  assert.equal(nodeByHash.abcdef3.isExternal, true);
  assert.equal(nodeByHash.abcdef3.branchLabel, "main");
  assert.deepEqual(edges, [{
    id: "e0",
    fromHash: "abcdef1",
    toHash: "abcdef3",
    commits: [commits[1]],
    external: true,
    isPrimary: true,
    branchLabel: "main",
  }]);
});
