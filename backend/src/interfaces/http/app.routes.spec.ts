import { AddressInfo } from "node:net";
import { Server } from "node:http";
import { NextFunction, Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@interfaces/http/app";
import { Container } from "@shared/container";
import { UnauthorizedError } from "@shared/errors/AppError";

describe("HTTP routes and access control", () => {
  let server: Server;
  let baseUrl: string;
  const updateStatus = vi.fn(async (_req: Request, res: Response) => res.status(200).json({ data: "updated" }));

  beforeEach(async () => {
    updateStatus.mockClear();
    const authMiddleware = (req: Request, _res: Response, next: NextFunction) => {
      const role = req.header("authorization")?.replace("Bearer ", "");
      if (role !== "USER" && role !== "MANAGER" && role !== "ADMIN") return next(new UnauthorizedError());
      req.user = { id: "test-user", role, email: "test@example.com" };
      next();
    };
    const emptyHandler = async (_req: Request, res: Response) => res.status(200).json({ data: [] });
    const container = {
      authMiddleware,
      authController: { register: emptyHandler, login: emptyHandler, refresh: emptyHandler, logout: emptyHandler, me: emptyHandler },
      expenseController: { create: emptyHandler, list: emptyHandler, summary: emptyHandler, updateStatus, remove: emptyHandler },
      healthController: { live: emptyHandler, ready: emptyHandler, metrics: emptyHandler },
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

  it("keeps expense routes behind authentication", async () => {
    const response = await fetch(`${baseUrl}/api/v1/expenses`);
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
  });

  it("blocks regular users from approving expenses", async () => {
    const response = await fetch(`${baseUrl}/api/v1/expenses/00000000-0000-4000-8000-000000000001/status`, {
      method: "PATCH",
      headers: { authorization: "Bearer USER", "content-type": "application/json" },
      body: JSON.stringify({ status: "APPROVED" }),
    });
    expect(response.status).toBe(403);
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it("allows managers to reach the expense status action", async () => {
    const response = await fetch(`${baseUrl}/api/v1/expenses/00000000-0000-4000-8000-000000000001/status`, {
      method: "PATCH",
      headers: { authorization: "Bearer MANAGER", "content-type": "application/json" },
      body: JSON.stringify({ status: "APPROVED" }),
    });
    expect(response.status).toBe(200);
    expect(updateStatus).toHaveBeenCalledOnce();
  });

  it("rejects malformed JSON as a 400 client error, not a 500", async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"email":',
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_JSON");
  });

  it("blocks HTTP methods outside the firewall allowlist", async () => {
    const response = await fetch(`${baseUrl}/api/v1/expenses`, { method: "PROPFIND" });
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toContain("GET");
    expect((await response.json()).error.code).toBe("METHOD_NOT_ALLOWED");
  });

  it("rejects bodies above the 1mb limit with 413", async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "a".repeat(1_100_000) }),
    });
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe("PAYLOAD_TOO_LARGE");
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
