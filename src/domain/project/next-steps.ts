// 013: RF-18, RF-23, RF-27 — the commands shown to the user, safe to paste in a POSIX shell.
export const NODE_VERSION = "22.12";

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function nextSteps(target: string): string[] {
  return [
    `Requiere Node ${NODE_VERSION} o posterior.`,
    `cd ${shellQuote(target)}`,
    "corepack enable",
    "yarn install",
    "yarn dev",
  ];
}

export function gitSteps(
  target: string,
  message: string,
  ownRepository: boolean
): string[] {
  return [
    `cd ${shellQuote(target)}`,
    // RF-27.H1: a new repository needs init first.
    ...(ownRepository ? ["git init"] : []),
    "git add .",
    // RF-27.E1: inside another repository commit only this folder.
    `git commit -m ${shellQuote(message)}${ownRepository ? "" : " -- ."}`,
  ];
}
