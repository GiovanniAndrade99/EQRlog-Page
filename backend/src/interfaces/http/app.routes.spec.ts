import { AddressInfo } from "node:net";
import { Server } from "node:http";
import { Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@interfaces/http/app";
import { Container } from "@shared/container";

describe("HTTP routes and access control", () => {
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    const emptyHandler = async (_req: Request, res: Response) => res.status(200).json({ data: [] });
    const container = {
      healthController: { live: emptyHandler, ready: emptyHandler },
      contactController: { submit: emptyHandler },
    } as unknown as Container;
    const app = createApp(container);
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  it("exposes the contact route and no longer exposes auth or expenses", async () => {
    const contact = await fetch(`${baseUrl}/api/v1/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(contact.status).toBe(400);
    for (const path of ["/api/v1/contact", "/api/v1/expenses"]) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status).toBe(404);
    }
  });

  it("rejects malformed JSON as a 400 client error, not a 500", async () => {
    const response = await fetch(`${baseUrl}/api/v1/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"email":',
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_JSON");
  });

  it("blocks HTTP methods outside the firewall allowlist", async () => {
    const response = await fetch(`${baseUrl}/api/v1/contact`, { method: "PROPFIND" });
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toContain("GET");
    expect((await response.json()).error.code).toBe("METHOD_NOT_ALLOWED");
  });

  it("rejects bodies above the 32kb limit with 413", async () => {
    const response = await fetch(`${baseUrl}/api/v1/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "a".repeat(40_000) }),
    });
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("answers 403, not 500, to browser origins outside the CORS allowlist", async () => {
    const response = await fetch(`${baseUrl}/health/live`, { headers: { origin: "https://evil.example" } });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  });

  it("returns a request id and a consistent JSON 404 for unknown routes", async () => {
    const response = await fetch(`${baseUrl}/missing`);
    const body = await response.json();
    expect(response.status).toBe(404);
    expect(response.headers.get("x-request-id")).toBeTruthy();
    expect(body.error.code).toBe("NOT_FOUND");
    expect(body.error.requestId).toBe(response.headers.get("x-request-id"));
  });
});
