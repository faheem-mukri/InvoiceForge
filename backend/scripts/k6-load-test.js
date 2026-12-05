/* global __ENV */
/**
 * InvoiceForge k6 Load Test Script
 *
 * Run against a staging/local instance (with TEST_EMAIL / TEST_PASSWORD seeded):
 *   k6 run -e BASE_URL=http://localhost:4000 -e TEST_EMAIL=demo@example.com -e TEST_PASSWORD=secret backend/scripts/k6-load-test.js
 */
import http from "k6/http";
import { check, sleep, group } from "k6";

export const options = {
  stages: [
    { duration: "15s", target: 10 },
    { duration: "30s", target: 25 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(50)<150", "p(95)<500", "p(99)<1200"],
  },
};

const BASE_URL = (__ENV.BASE_URL || "http://localhost:4000").replace(/\/$/, "");
const TEST_EMAIL = __ENV.TEST_EMAIL || "loadtest@invoiceforge.local";
const TEST_PASSWORD = __ENV.TEST_PASSWORD || "LoadTest123!";

export function setup() {
  const loginRes = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: { "Content-Type": "application/json" } }
  );

  check(loginRes, {
    "setup login succeeded": (r) => r.status === 200,
  });

  const body = loginRes.json();
  return { token: body?.data?.accessToken || "" };
}

export default function (data) {
  const headers = {
    "Content-Type": "application/json",
    ...(data.token ? { Authorization: `Bearer ${data.token}` } : {}),
  };

  group("Health check", () => {
    const res = http.get(`${BASE_URL}/health`);
    check(res, { "health 200": (r) => r.status === 200 });
  });

  if (!data.token) {
    sleep(1);
    return;
  }

  let createdId = null;

  group("Invoice list and create flow", () => {
    const listRes = http.get(`${BASE_URL}/invoices?limit=20&page=1`, { headers });
    check(listRes, { "list 200": (r) => r.status === 200 });

    const createPayload = JSON.stringify({
      type: "SERVICE",
      client_name: "k6 Benchmark Client",
      client_email: "client@k6.local",
      currency: "USD",
      items: [{ name: "Load Test Line Item", quantity: 1, unit_price: 5000 }],
    });

    const createRes = http.post(`${BASE_URL}/invoices`, createPayload, { headers });
    check(createRes, { "create 201": (r) => r.status === 201 });
    createdId = createRes.json()?.data?.id || null;
  });

  if (createdId) {
    group("Invoice detail, update, and cleanup", () => {
      const detailRes = http.get(`${BASE_URL}/invoices/${createdId}`, { headers });
      check(detailRes, { "detail 200": (r) => r.status === 200 });

      const updateRes = http.put(
        `${BASE_URL}/invoices/${createdId}`,
        JSON.stringify({ notes: "Updated under k6 load" }),
        { headers }
      );
      check(updateRes, { "update 200": (r) => r.status === 200 });

      const delRes = http.del(`${BASE_URL}/invoices/${createdId}`, null, { headers });
      check(delRes, { "delete 200": (r) => r.status === 200 });
    });
  }

  sleep(0.5);
}
