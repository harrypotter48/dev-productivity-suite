import "reflect-metadata";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { loadEnv, loadEnvFile } from "./config/env";

async function bootstrap(): Promise<void> {
  loadEnvFile();
  const { port } = loadEnv();
  const app = await NestFactory.create(AppModule);
  await app.listen(port);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
