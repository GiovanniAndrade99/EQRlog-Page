import { NextFunction, Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@shared/config/env";
import { ForbiddenError, ServiceUnavailableError } from "@shared/errors/AppError";
import { recaptchaMiddleware } from "@interfaces/http/middlewares/recaptcha.middleware";

describe("reCAPTCHA middleware", () => {
  const previousSecret = env.RECAPTCHA_SECRET_KEY;
  const previousMinScore = env.RECAPTCHA_MIN_SCORE;
  const previousHostnames = env.recaptchaAllowedHostnames;

  beforeEach(() => {
    env.RECAPTCHA_SECRET_KEY = "test-secret";
    env.RECAPTCHA_MIN_SCORE = 0.5;
    env.recaptchaAllowedHostnames = ["app.example.com"];
  });

  afterEach(() => {
    env.RECAPTCHA_SECRET_KEY = previousSecret;
    env.RECAPTCHA_MIN_SCORE = previousMinScore;
    env.recaptchaAllowedHostnames = previousHostnames;
    vi.unstubAllGlobals();
  });

  function makeRequest(captchaToken = "captcha-token"): Request {
    return {
      body: { captchaToken },
      ip: "127.0.0.1",
      requestId: "request-test",
    } as Request;
  }

  it("accepts a successful token with the expected action, score, and hostname", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      success: true,
      score: 0.9,
      action: "contact",
      hostname: "app.example.com",
    }) }));
    const next = vi.fn((_error?: unknown) => {});

    await recaptchaMiddleware("contact")(makeRequest(), {} as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith();
  });

  it("rejects a token with the wrong action", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      success: true,
      score: 0.9,
      action: "login",
      hostname: "app.example.com",
    }) }));
    const next = vi.fn((_error?: unknown) => {});

    await recaptchaMiddleware("contact")(makeRequest(), {} as Response, next as NextFunction);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
  });

  it.each([
    { name: "a score below the configured minimum", score: 0.2, hostname: "app.example.com" },
    { name: "a hostname outside the allowlist", score: 0.9, hostname: "attacker.example.com" },
  ])("rejects $name", async ({ score, hostname }) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      success: true,
      score,
      action: "contact",
      hostname,
    }) }));
    const next = vi.fn((_error?: unknown) => {});

    await recaptchaMiddleware("contact")(makeRequest(), {} as Response, next as NextFunction);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
  });

  it("rejects a missing token without contacting the provider", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const next = vi.fn((_error?: unknown) => {});

    await recaptchaMiddleware("contact")(makeRequest(""), {} as Response, next as NextFunction);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
  });

  it("fails closed when the verification provider is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network failure")));
    const next = vi.fn((_error?: unknown) => {});

    await recaptchaMiddleware("contact")(makeRequest(), {} as Response, next as NextFunction);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ServiceUnavailableError);
  });
});