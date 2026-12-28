import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { cleanup } from "@testing-library/react";
import { setupServer } from "msw/node";
import { setAccessToken } from "../api/client";
import { resetConsumedOAuthCodesForTests } from "../pages/OAuthCallbackPage";

export const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  setAccessToken(null);
  resetConsumedOAuthCodesForTests();
});

afterAll(() => {
  server.close();
});
