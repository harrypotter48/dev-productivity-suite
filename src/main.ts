#!/usr/bin/env node

import { DevBoosterCLI } from "./infrastructure/cli/DevBoosterCLI.js";

async function main() {
  try {
    const cli = new DevBoosterCLI();
    await cli.run();
  } catch (error) {
    console.error("Error fatal:", error);
    process.exit(1);
  }
}

main();
