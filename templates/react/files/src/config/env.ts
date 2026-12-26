import pkg from "../../package.json";

// Read every variable through env() so `devbooster check` can see it.
function env(
  name: string,
  value: string | undefined,
  fallback: string
): string {
  return value ?? fallback;
}

export const config = {
  appTitle: env("VITE_APP_TITLE", import.meta.env.VITE_APP_TITLE, pkg.name),
};
