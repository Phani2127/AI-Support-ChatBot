type Env = Record<string, string | undefined>;

/**
 * True for hosts that are clearly on the developer's machine or a private network:
 * localhost, loopback, private IP ranges, *.local, and single-label names (such as
 * the `postgres` service name in docker compose).
 */
export function isLocalHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return true;
  if (h === "::1" || h === "0.0.0.0" || h === "host.docker.internal") return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h)) return true; // IPv6 private / link-local
  return !h.includes("."); // single label, e.g. a docker service name
}

function hostOf(value: string): string | null {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

/**
 * Reasons the environment looks deployed even though NODE_ENV=development.
 * Empty when there is nothing suspicious (or when not in development mode).
 */
export function detectDevModeRisks(env: Env = process.env): string[] {
  if (env.NODE_ENV !== "development") return [];

  const risks: string[] = [];

  const dbHost = env.DATABASE_URL
    ? hostOf(env.DATABASE_URL)
    : env.DB_HOST || "localhost";
  if (dbHost && !isLocalHost(dbHost)) {
    risks.push(`the database host "${dbHost}" is not a local address`);
  }

  const remoteOrigins = (env.CORS_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .filter((origin) => {
      const host = hostOf(origin);
      return host !== null && !isLocalHost(host);
    });
  if (remoteOrigins.length) {
    risks.push(`CORS_ORIGIN allows non-local origin(s): ${remoteOrigins.join(", ")}`);
  }

  return risks;
}

/** Call once at startup. Warns loudly; never throws. */
export function warnIfDevModeLooksDeployed(
  env: Env = process.env,
  warn: (message: string) => void = console.warn,
): void {
  const risks = detectDevModeRisks(env);
  if (!risks.length) return;

  warn(
    [
      "",
      "!!! SECURITY WARNING !!!",
      "NODE_ENV is 'development', but this looks like a deployed environment:",
      ...risks.map((risk) => `  - ${risk}`),
      "In development mode the password-reset OTP is returned in API responses and",
      "printed in the logs, so anyone could reset any account's password.",
      "Set NODE_ENV=production for any environment that is not your own machine.",
      "",
    ].join("\n"),
  );
}
