// DevBooster writes one request on stdin and reads one answer from stdout.
// An unknown command ends in 2 (DevBooster RF-5.H1).
import fs from "node:fs";

import { hello } from "./hello.js";

const commands: Record<string, ((args: string[]) => string) | undefined> = {
  hello,
};

const request = JSON.parse(fs.readFileSync(0, "utf8")) as {
  command: string;
  args: string[];
};
const command = commands[request.command];

process.stdout.write(
  JSON.stringify({
    protocol: 1,
    output: command
      ? command(request.args)
      : `Comando desconocido: ${request.command}\n`,
    exitCode: command ? 0 : 2,
  })
);
