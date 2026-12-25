// 013: RF-14 — a name that is valid as a package name and safe inside any generated file.
export function isValidProjectName(name: string): boolean {
  return /^[a-z0-9][a-z0-9_-]{0,213}$/.test(name);
}
