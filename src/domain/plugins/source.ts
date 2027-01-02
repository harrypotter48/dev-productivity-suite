// 016: RF-4, RF-5, RF-6 — where a plugin comes from.
import path from "node:path";

import { compareVersions } from "../rules/version.js";

import { PluginError } from "./plugin.js";

/**
 * A URL, a remote helper (`transport::…`) or, as Git reads it, anything with a colon before the
 * first slash (`[user@]host:path`). One letter is a drive, not a host.
 */
export const isGitSource = (origin: string): boolean =>
  /^[a-z][a-z0-9+.-]*(:\/\/|::)/i.test(origin) || /^[^/\\:]{2,}:/.test(origin);

/** RF-6.S1: a URL that carries its own password or token. The URL is never shown. */
export function checkNoSecret(url: string): void {
  // `transport::address` wraps a URL the checks below would not see.
  if (/^[a-z][a-z0-9+.-]*::/i.test(url))
    throw new PluginError(
      "La forma transporte::dirección no se admite; usa https, ssh o file"
    );
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    // `user@host:path` has no room for a password.
    if (/^[^/\\@]*:[^/\\]*@/.test(url))
      throw new PluginError("La URL no puede llevar contraseña ni token");
    return;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new PluginError("La URL del repositorio no es válida");
  }
  if (parsed.password || (/^https?:$/.test(parsed.protocol) && parsed.username))
    throw new PluginError(
      "La URL no puede llevar usuario, contraseña ni token; configura la credencial en Git"
    );
}

/** 019: RF-1.S1, RF-10.H1 — a URL that may be handed to Git; anything else never reaches it. */
export function checkRepositoryUrl(url: string, transports: string): void {
  checkNoSecret(url);
  // A slash short, or a query, would carry a token past the check above and into the output.
  if (
    /^(https?|ssh|file):(?!\/\/)/i.test(url) ||
    /^https?:\/\/.*[?#]/i.test(url)
  )
    throw new PluginError("La URL del repositorio no es válida");
  if (url.startsWith("-") || !isGitSource(url))
    throw new PluginError("Indica la URL de un repositorio Git");
  // `host:path` has no scheme: it is SSH.
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(url)?.[1] ?? "ssh";
  if (!transports.split(":").includes(scheme.toLowerCase()))
    throw new PluginError(
      `El transporte "${scheme}" no se admite; usa ${transports.split(":").join(", ")}`
    );
}

/** The subfolder of the repository, normalized; `""` is its root. */
export function subfolderOf(value = ""): string {
  const normalized = path.posix.normalize(value || ".");
  if (path.posix.isAbsolute(normalized) || normalized.split("/")[0] === "..")
    throw new PluginError(`La subcarpeta "${value}" sale del repositorio`);
  return normalized === "." ? "" : normalized.replace(/\/$/, "");
}

/** The version of a tag `<name>-vX.Y.Z`. */
export function tagVersion(name: string, tag: string): string | undefined {
  if (!tag.startsWith(`${name}-v`)) return undefined;
  const version = tag.slice(name.length + 2);
  return /^\d+\.\d+\.\d+$/.test(version) ? version : undefined;
}

export function highestTag(
  name: string,
  tags: string[]
): { tag: string; version: string } | undefined {
  return tags
    .flatMap(tag => {
      const version = tagVersion(name, tag);
      return version ? [{ tag, version }] : [];
    })
    .sort((a, b) => compareVersions(b.version, a.version))[0];
}
