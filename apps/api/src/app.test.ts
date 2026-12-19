import request from "supertest";
import { expect, it } from "vitest";
import { app } from "./app.ts";

it("reports health without requiring credentials", async () => {
  const response = await request(app).get("/health").expect(200);
  expect(response.body).toEqual({ status: "ok" });
});
