const NODE_ENVS = ["development", "test", "production"];

export function loadEnvFile(): void {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

// The messages name the variable and never its value.
export function loadEnv(): { port: number; nodeEnv: string } {
  const port = process.env.PORT ?? "3000";
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error("PORT inválida: debe ser un número entre 1 y 65535");
  }
  const nodeEnv = process.env.NODE_ENV ?? "development";
  if (!NODE_ENVS.includes(nodeEnv)) {
    throw new Error(`NODE_ENV inválida: usa ${NODE_ENVS.join(", ")}`);
  }
  return { port: Number(port), nodeEnv };
}
