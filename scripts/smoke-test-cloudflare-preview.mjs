const baseUrl = new URL(
  process.env.CLOUDFLARE_PREVIEW_URL || "http://127.0.0.1:8787",
);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(path) {
  const url = new URL(path, baseUrl);
  return fetch(url, {
    method: "GET",
    redirect: "manual",
    headers: { "cache-control": "no-cache" },
  });
}

const login = await request("/login");
assert(login.status === 200, `/login should be public (expected 200, got ${login.status}).`);

const proxyProbe = await request("/api/__open_next_proxy_smoke_test__");
assert(
  proxyProbe.status === 401,
  `The Next.js proxy should intercept a private API path before routing (expected 401, got ${proxyProbe.status}).`,
);
const proxyBody = await proxyProbe.json();
assert(
  proxyBody?.ok === false && proxyBody?.error === "Authentication required",
  "The private API proxy response did not match the expected unauthenticated response.",
);

const dashboard = await request("/dashboard");
assert(
  dashboard.status === 307 || dashboard.status === 308,
  `An unauthenticated dashboard navigation should redirect (got ${dashboard.status}).`,
);
const location = dashboard.headers.get("location");
assert(location, "The dashboard redirect did not include a Location header.");
const redirectUrl = new URL(location, baseUrl);
assert(
  redirectUrl.pathname === "/login" &&
    redirectUrl.searchParams.get("redirect") === "/dashboard",
  `Unexpected dashboard redirect target: ${redirectUrl.toString()}`,
);

const health = await request("/api/health");
assert(
  health.status !== 401,
  `The public health endpoint was incorrectly blocked by the authentication proxy (got ${health.status}).`,
);

console.log("Cloudflare preview smoke test passed: public login, private API interception, dashboard redirect, and public health route.");
