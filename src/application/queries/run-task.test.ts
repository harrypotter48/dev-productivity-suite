import type { TaskRunner } from "../../domain/ports/TaskRunner.js";
import { runTask } from "./run-task.js";

it("preserves the failing node:test name and assertion with the spec reporter", async () => {
  const failure = "✖ installs the selected version (2.1ms)";
  const assertion =
    "AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:";
  const logPath = "/tmp/devbooster-run/test.log";
  const runner: TaskRunner = {
    async execute() {
      return { code: 1, durationSeconds: 0.1, logPath };
    },
    async *readLog() {
      yield "\x1b[31m" + failure + "\x1b[0m";
      yield "ℹ fail 1";
      yield "✖ failing tests:";
      yield "test at install.test.js:10:1";
      yield failure;
      yield "  " + assertion;
    },
  };

  const result = await runTask(runner, "test", ".", ["node", "--test"]);

  expect(result).toEqual({
    code: 1,
    text: [failure, assertion, "exit 1 · log: " + logPath, ""].join("\n"),
  });
});
