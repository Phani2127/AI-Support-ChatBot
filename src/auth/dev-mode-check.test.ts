import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectDevModeRisks,
  isLocalHost,
  warnIfDevModeLooksDeployed,
} from "./dev-mode-check.js";

describe("dev-mode safety check", () => {
  it("treats local and private hosts as local", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "::1",
      "[::1]",
      "app.localhost",
      "mac.local",
      "10.1.2.3",
      "192.168.0.20",
      "172.16.5.4",
      "172.31.255.1",
      "postgres", // docker compose service name
      "host.docker.internal",
    ]) {
      assert.equal(isLocalHost(host), true, host);
    }
  });

  it("treats public hosts as remote", () => {
    for (const host of ["db.example.com", "34.120.1.5", "172.32.0.1", "abc.rds.amazonaws.com"]) {
      assert.equal(isLocalHost(host), false, host);
    }
  });

  it("finds nothing on a normal local dev setup", () => {
    assert.deepEqual(
      detectDevModeRisks({
        NODE_ENV: "development",
        DB_HOST: "localhost",
        CORS_ORIGIN: "http://localhost:5173",
      }),
      [],
    );
    assert.deepEqual(detectDevModeRisks({ NODE_ENV: "development" }), []);
  });

  it("flags a remote database host", () => {
    const risks = detectDevModeRisks({ NODE_ENV: "development", DB_HOST: "db.example.com" });
    assert.equal(risks.length, 1);
    assert.match(risks[0], /database host/);
  });

  it("reads the host from DATABASE_URL when it is set", () => {
    const risks = detectDevModeRisks({
      NODE_ENV: "development",
      DB_HOST: "localhost",
      DATABASE_URL: "postgresql://u:p@db.example.com:5432/app",
    });
    assert.equal(risks.length, 1);
    assert.ok(!risks[0].includes(":p@"), "never prints credentials");
  });

  it("flags non-local CORS origins", () => {
    const risks = detectDevModeRisks({
      NODE_ENV: "development",
      CORS_ORIGIN: "http://localhost:5173, https://app.example.com",
    });
    assert.equal(risks.length, 1);
    assert.match(risks[0], /app\.example\.com/);
    assert.ok(!risks[0].includes("localhost:5173"));
  });

  it("reports nothing outside development mode", () => {
    assert.deepEqual(
      detectDevModeRisks({ NODE_ENV: "production", DB_HOST: "db.example.com" }),
      [],
    );
    assert.deepEqual(detectDevModeRisks({ DB_HOST: "db.example.com" }), []);
  });

  it("prints a warning that names the risk and the fix", () => {
    const messages: string[] = [];
    warnIfDevModeLooksDeployed(
      { NODE_ENV: "development", DB_HOST: "db.example.com" },
      (message) => messages.push(message),
    );
    assert.equal(messages.length, 1);
    assert.match(messages[0], /SECURITY WARNING/);
    assert.match(messages[0], /db\.example\.com/);
    assert.match(messages[0], /NODE_ENV=production/);
  });

  it("stays quiet when nothing looks deployed", () => {
    const messages: string[] = [];
    warnIfDevModeLooksDeployed(
      { NODE_ENV: "development", DB_HOST: "localhost" },
      (message) => messages.push(message),
    );
    assert.deepEqual(messages, []);
  });
});
