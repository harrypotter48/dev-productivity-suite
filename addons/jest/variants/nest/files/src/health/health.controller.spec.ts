import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { AppModule } from "../app.module";

describe("health", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  it("answers that the service is available", async () => {
    await request(app.getHttpServer())
      .get("/health")
      .expect(200, { status: "ok" });
  });

  it("answers not found for an unknown route", async () => {
    await request(app.getHttpServer()).get("/nope").expect(404);
  });
});
