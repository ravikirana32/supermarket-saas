import { createRefundProviderCapabilityProfile, normalizeRefundProviderStatus, validateRefundProviderIdempotencyIdentity } from "./refund-provider-conformance.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dispatchProviderRefund as dispatchProviderRefundRaw, parseRefundProviderAdapterConfig, reconcileProviderRefund as reconcileProviderRefundRaw, summarizeRefundProviderAdapterConfig
} from "./refund-provider-adapter.js";

const testGate = async (_action: "provider.read" | "provider.write", operation: (context: any) => Promise<any>) => operation({operationId:"test-operation-uuid",tenantId:"tenant-1",providerCode:"acme",actorId:"test",action:_action});
const dispatchProviderRefund = (config: any, request: any) => dispatchProviderRefundRaw(config, request, testGate);
const reconcileProviderRefund = (config: any, input: any) => reconcileProviderRefundRaw(config, input, testGate);

describe("refund provider reconciliation contract", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requires HTTPS and validates configured read-only status endpoint", () => {
    expect(() => parseRefundProviderAdapterConfig(JSON.stringify({
      provider: { endpoint: "http://provider.example/refunds", bearerToken: "1234567890123456" }
    }))).toThrow();
    const parsed = parseRefundProviderAdapterConfig(JSON.stringify({
      provider: { endpoint: "https://provider.example/refunds",
        statusEndpoint: "https://provider.example/refunds/status", bearerToken: "1234567890123456" }
    }));
    expect(parsed.provider.statusEndpoint).toBe("https://provider.example/refunds/status");
  });

  it("queries status by original idempotency key without sending a refund request", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      expect(init?.method).toBe("GET");
      expect(url.searchParams.get("idempotencyKey")).toBe("retry-key:provider-dispatch");
      expect(url.searchParams.get("refundIntentId")).toBe("refund-uuid");
      return new Response(JSON.stringify({ status: "accepted", providerReference: "provider-ref" }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await reconcileProviderRefund({
      endpoint: "https://provider.example/refunds",
      statusEndpoint: "https://provider.example/refunds/status",
      bearerToken: "1234567890123456"
    }, { refundIntentId: "refund-uuid", idempotencyKey: "retry-key:provider-dispatch" });
    expect(result).toEqual({ status: "accepted", providerReference: "provider-ref" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed when status endpoint is not configured", async () => {
    await expect(reconcileProviderRefund({
      endpoint: "https://provider.example/refunds", bearerToken: "1234567890123456"
    }, { refundIntentId: "refund-uuid", idempotencyKey: "retry-key" }))
      .rejects.toThrow("REFUND_PROVIDER_STATUS_ENDPOINT_NOT_CONFIGURED");
  });

  it("rejects malformed provider status payloads", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"status":"maybe"}', { status: 200, headers: { "content-type": "application/json" } })));
    await expect(reconcileProviderRefund({
      endpoint: "https://provider.example/refunds",
      statusEndpoint: "https://provider.example/refunds/status",
      bearerToken: "1234567890123456"
    }, { refundIntentId: "refund-uuid", idempotencyKey: "retry-key" }))
      .rejects.toThrow("INVALID_REFUND_PROVIDER_STATUS_RESPONSE");
  });
});


describe("refund provider adapter configuration hardening", () => {
  const token = "1234567890123456";
  const valid = { endpoint: "https://provider.example/refunds", bearerToken: token };

  it("normalizes both endpoints and returns only safe configuration diagnostics", () => {
    const parsed = parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { ...valid, endpoint: "https://provider.example:443/refunds", statusEndpoint: "https://provider.example/status" }
    }));
    expect(parsed.acme.endpoint).toBe("https://provider.example/refunds");
    expect(parsed.acme.statusEndpoint).toBe("https://provider.example/status");
    expect(summarizeRefundProviderAdapterConfig(parsed)).toEqual({
      configuredProviderCount: 1, configuredDispatchProviderCount: 1, configuredStatusProviderCount: 1, providerCodes: ["acme"]
    });
  });

  it("rejects reserved provider keys and unknown fields", () => {
    expect(() => parseRefundProviderAdapterConfig(`{"__proto__":{"endpoint":"${valid.endpoint}","bearerToken":"${token}"}}`))
      .toThrow("INVALID_REFUND_PROVIDER_ADAPTER_ENTRY");
    expect(() => parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { ...valid, status_endpoint: "https://provider.example/status" }
    }))).toThrow("UNKNOWN_REFUND_PROVIDER_ADAPTER_CONFIG_FIELD");
  });

  it("rejects credentials, fragments and non-HTTPS remote endpoints", () => {
    for (const endpoint of [
      "https://user:pass@provider.example/refunds",
      "https://provider.example/refunds#fragment",
      "http://provider.example/refunds"
    ]) {
      expect(() => parseRefundProviderAdapterConfig(JSON.stringify({ acme: { ...valid, endpoint } }))).toThrow();
    }
  });

  it("allows explicit loopback development endpoints only", () => {
    const parsed = parseRefundProviderAdapterConfig(JSON.stringify({
      local: { endpoint: "http://localhost:8080/refunds", bearerToken: token }
    }));
    expect(parsed.local.endpoint).toBe("http://localhost:8080/refunds");
    expect(() => parseRefundProviderAdapterConfig(JSON.stringify({
      local: { endpoint: "http://192.168.1.10:8080/refunds", bearerToken: token }
    }))).toThrow("REFUND_PROVIDER_ENDPOINT_MUST_USE_HTTPS");
  });

  it("requires a numeric bounded timeout and a trimmed bounded token", () => {
    for (const timeoutMs of ["15000", 999, 60001, 1.5]) {
      expect(() => parseRefundProviderAdapterConfig(JSON.stringify({ acme: { ...valid, timeoutMs } })))
        .toThrow("INVALID_REFUND_PROVIDER_TIMEOUT");
    }
    expect(() => parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { ...valid, bearerToken: ` ${token}` }
    }))).toThrow("INVALID_REFUND_PROVIDER_BEARER_TOKEN");
  });

  it("treats an absent configuration as an empty safe map", () => {
    const parsed = parseRefundProviderAdapterConfig(undefined);
    expect(Object.keys(parsed)).toEqual([]);
    expect(Object.getPrototypeOf(parsed)).toBeNull();
    expect(summarizeRefundProviderAdapterConfig(parsed).configuredProviderCount).toBe(0);
  });
});


describe("refund provider adapter conformance", () => {
  afterEach(() => vi.unstubAllGlobals());
  const config = { endpoint: "https://provider.example/refunds", statusEndpoint: "https://provider.example/status", bearerToken: "1234567890123456" };
  const request = { refundIntentId: "refund-uuid", providerCode: "acme", amountMinor: "1250", currencyCode: "INR", idempotencyKey: "retry-key:provider-dispatch" };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

  it("normalizes a valid dispatch response and preserves the idempotency key", async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("idempotency-key")).toBe(request.idempotencyKey);
      return json({ providerReference: "  provider-ref-1  " });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(dispatchProviderRefund(config, request)).resolves.toEqual({
      accepted: true, outcome: "accepted", providerReference: "provider-ref-1", statusCode: 200
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects accepted dispatch responses without a usable provider reference", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ status: "accepted" })));
    await expect(dispatchProviderRefund(config, request)).rejects.toThrow("PROVIDER_ACCEPTED_REFUND_WITHOUT_REFERENCE");
    vi.stubGlobal("fetch", vi.fn(async () => json({ providerReference: "x".repeat(181) })));
    await expect(dispatchProviderRefund(config, request)).rejects.toThrow("INVALID_REFUND_PROVIDER_REFERENCE");
  });

  it("rejects invalid dispatch request contracts before network access", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(dispatchProviderRefund(config, { ...request, amountMinor: "0" })).rejects.toThrow("INVALID_REFUND_PROVIDER_DISPATCH_REQUEST");
    await expect(dispatchProviderRefund(config, { ...request, currencyCode: "inr" })).rejects.toThrow("INVALID_REFUND_PROVIDER_DISPATCH_REQUEST");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects non-JSON, non-object and oversized success responses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{\"providerReference\":\"ref\"}", { status: 200, headers: { "content-type": "text/plain" } })));
    await expect(dispatchProviderRefund(config, request)).rejects.toThrow("INVALID_REFUND_PROVIDER_CONTENT_TYPE");
    vi.stubGlobal("fetch", vi.fn(async () => json(["provider-ref"])));
    await expect(dispatchProviderRefund(config, request)).rejects.toThrow("INVALID_REFUND_PROVIDER_RESPONSE");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(" ".repeat(8193), { status: 200, headers: { "content-type": "application/json" } })));
    await expect(dispatchProviderRefund(config, request)).rejects.toThrow("REFUND_PROVIDER_RESPONSE_TOO_LARGE");
  });

  it("treats non-2xx dispatch as rejection without parsing provider error bodies", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "declined" }, 422)));
    await expect(dispatchProviderRefund(config, request)).resolves.toEqual({
      accepted: false, outcome: "rejected", providerReference: null, statusCode: 422
    });
  });

  it("rejects malformed reconciliation references instead of truncating them", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ status: "accepted", providerReference: "r".repeat(181) })));
    await expect(reconcileProviderRefund(config, { refundIntentId: "refund-uuid", idempotencyKey: "retry-key" }))
      .rejects.toThrow("INVALID_REFUND_PROVIDER_REFERENCE");
  });

  it("requires JSON content type and bounded bodies for reconciliation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "text/plain" } })));
    await expect(reconcileProviderRefund(config, { refundIntentId: "refund-uuid", idempotencyKey: "retry-key" }))
      .rejects.toThrow("INVALID_REFUND_PROVIDER_STATUS_CONTENT_TYPE");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(" ".repeat(8193), { status: 200, headers: { "content-type": "application/json" } })));
    await expect(reconcileProviderRefund(config, { refundIntentId: "refund-uuid", idempotencyKey: "retry-key" }))
      .rejects.toThrow("REFUND_PROVIDER_STATUS_RESPONSE_TOO_LARGE");
  });
});


describe("refund provider capability profiles and reusable fixtures", () => {
  const profile = createRefundProviderCapabilityProfile({
    providerCode: "acme", supportsDispatch: true, supportsStatusLookup: true,
    statusAliases: {
      succeeded: "accepted", declined: "rejected", in_progress: "processing", missing: "not_found"
    }
  });

  const responseFixtures: Array<{ name: string; raw: unknown; expected: string }> = [
    { name: "provider accepted alias", raw: " SUCCEEDED ", expected: "accepted" },
    { name: "provider rejected alias", raw: "declined", expected: "rejected" },
    { name: "provider processing alias", raw: "IN_PROGRESS", expected: "processing" },
    { name: "provider not-found alias", raw: "missing", expected: "not_found" },
    { name: "unknown future status", raw: "settlement_review", expected: "unknown" },
    { name: "non-string status", raw: { status: "accepted" }, expected: "unknown" }
  ];

  it.each(responseFixtures)("normalizes $name without guessing", fixture => {
    expect(normalizeRefundProviderStatus(fixture.raw, profile)).toBe(fixture.expected);
  });

  it("rejects malformed profiles, duplicate normalized aliases and unsupported capability sets", () => {
    expect(() => createRefundProviderCapabilityProfile({
      providerCode: "acme", supportsDispatch: false, supportsStatusLookup: false, statusAliases: {}
    })).toThrow("REFUND_PROVIDER_HAS_NO_SUPPORTED_CAPABILITIES");
    expect(() => createRefundProviderCapabilityProfile({
      providerCode: "acme", supportsDispatch: true, supportsStatusLookup: true,
      statusAliases: { Pending: "processing", pending: "accepted" }
    })).toThrow("INVALID_REFUND_PROVIDER_STATUS_ALIAS");
    expect(() => createRefundProviderCapabilityProfile({
      providerCode: "acme", supportsDispatch: false, supportsStatusLookup: true, statusAliases: {}
    })).toThrow("REFUND_PROVIDER_STATUS_ALIASES_REQUIRED");
  });

  it("keeps the exact idempotency identity stable for dispatch and reconciliation", () => {
    const identity = { refundIntentId: "refund-uuid", idempotencyKey: "retry-key:provider-dispatch" };
    expect(validateRefundProviderIdempotencyIdentity(identity)).toEqual(identity);
    expect(() => validateRefundProviderIdempotencyIdentity({ ...identity, idempotencyKey: "bad\nkey" }))
      .toThrow("INVALID_REFUND_PROVIDER_IDEMPOTENCY_IDENTITY");
    expect(() => validateRefundProviderIdempotencyIdentity({ ...identity, refundIntentId: "x".repeat(129) }))
      .toThrow("INVALID_REFUND_PROVIDER_IDEMPOTENCY_IDENTITY");
  });
});


describe("provider-specific capability configuration and routing", () => {
  afterEach(() => vi.unstubAllGlobals());
  const token = "1234567890123456";
  const endpoint = "https://provider.example/refunds";
  const statusEndpoint = "https://provider.example/refunds/status";

  it("loads provider-specific status aliases and capability flags", () => {
    const adapters = parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { endpoint, statusEndpoint, bearerToken: token, supportsDispatch: true, supportsStatusLookup: true,
        statusAliases: { paid_out: "accepted", denied: "rejected", queued: "processing", absent: "not_found" } },
      dispatch_only: { endpoint, bearerToken: token, supportsDispatch: true, supportsStatusLookup: false }
    }));
    expect(adapters.acme.capabilityProfile?.providerCode).toBe("acme");
    expect(normalizeRefundProviderStatus("PAID_OUT", adapters.acme.capabilityProfile!)).toBe("accepted");
    expect(normalizeRefundProviderStatus("queued", adapters.acme.capabilityProfile!)).toBe("processing");
    expect(adapters.dispatch_only.capabilityProfile?.supportsStatusLookup).toBe(false);
  });

  it("rejects missing capability endpoints and malformed aliases", () => {
    expect(() => parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { endpoint, bearerToken: token, supportsStatusLookup: true }
    }))).toThrow("REFUND_PROVIDER_STATUS_ENDPOINT_REQUIRED_FOR_CAPABILITY");
    expect(() => parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { statusEndpoint, bearerToken: token, supportsDispatch: true, supportsStatusLookup: true }
    }))).toThrow("REFUND_PROVIDER_DISPATCH_ENDPOINT_REQUIRED_FOR_CAPABILITY");
    expect(() => parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { endpoint, bearerToken: token, statusAliases: { queued: "successful" } }
    }))).toThrow("INVALID_REFUND_PROVIDER_STATUS_ALIAS");
  });

  it("blocks dispatch when provider capability is disabled or provider code mismatches", async () => {
    const adapters = parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { endpoint, statusEndpoint, bearerToken: token, supportsDispatch: false, supportsStatusLookup: true,
        statusAliases: { accepted: "accepted" } }
    }));
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const request = { refundIntentId: "refund-uuid", providerCode: "acme", amountMinor: "100", currencyCode: "INR", idempotencyKey: "retry-key" };
    await expect(dispatchProviderRefund(adapters.acme, request)).rejects.toThrow("REFUND_PROVIDER_HAS_NO_SUPPORTED_CAPABILITIES");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("routes reconciliation through the selected provider's status aliases", async () => {
    const adapters = parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { endpoint, statusEndpoint, bearerToken: token, supportsDispatch: false, supportsStatusLookup: true,
        statusAliases: { paid_out: "accepted", queued: "processing", denied: "rejected", absent: "not_found" } }
    }));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: "paid_out", providerReference: "acme-ref-1" }), {
      status: 200, headers: { "content-type": "application/json" }
    }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(reconcileProviderRefund(adapters.acme, {
      refundIntentId: "refund-uuid", idempotencyKey: "retry-key", providerCode: "acme"
    })).resolves.toEqual({ status: "accepted", providerReference: "acme-ref-1" });
    await expect(reconcileProviderRefund(adapters.acme, {
      refundIntentId: "refund-uuid", idempotencyKey: "retry-key", providerCode: "other"
    })).rejects.toThrow("REFUND_PROVIDER_CODE_MISMATCH");
  });

  it("fails closed when a provider has no status lookup capability", async () => {
    const adapters = parseRefundProviderAdapterConfig(JSON.stringify({
      acme: { endpoint, statusEndpoint, bearerToken: token, supportsDispatch: true, supportsStatusLookup: false }
    }));
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(reconcileProviderRefund(adapters.acme, {
      refundIntentId: "refund-uuid", idempotencyKey: "retry-key", providerCode: "acme"
    })).rejects.toThrow("REFUND_PROVIDER_STATUS_LOOKUP_NOT_SUPPORTED");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});


describe("refund provider HTTP outcome safety", () => {
  afterEach(() => vi.unstubAllGlobals());
  const config = { endpoint: "https://provider.example/refunds", bearerToken: "1234567890123456" };
  const request = { refundIntentId: "refund-uuid", providerCode: "acme", amountMinor: "1250", currencyCode: "INR", idempotencyKey: "retry-key" };
  const response = (status: number) => new Response("{\"error\":\"provider response omitted\"}", { status });

  it.each([408, 409, 425, 429, 500, 502, 503, 504])("classifies HTTP %i as ambiguous and never as requeue-safe rejection", async status => {
    vi.stubGlobal("fetch", vi.fn(async () => response(status)));
    await expect(dispatchProviderRefund(config, request)).resolves.toMatchObject({
      accepted: false, outcome: "unknown", providerReference: null, statusCode: status
    });
  });

  it.each([400, 401, 403, 404, 422])("classifies definitive HTTP %i as rejected", async status => {
    vi.stubGlobal("fetch", vi.fn(async () => response(status)));
    await expect(dispatchProviderRefund(config, request)).resolves.toMatchObject({
      accepted: false, outcome: "rejected", providerReference: null, statusCode: status
    });
  });

  it("rejects control characters in the original provider reference before network access", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(dispatchProviderRefund(config, { ...request, originalProviderReference: "ref\nInjected: true" }))
      .rejects.toThrow("INVALID_REFUND_PROVIDER_DISPATCH_REQUEST");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});


describe("P214 provider operation gate",()=>{afterEach(()=>vi.unstubAllGlobals());it("requires gate before dispatch",async()=>{const f=vi.fn();vi.stubGlobal("fetch",f);await expect(dispatchProviderRefundRaw({endpoint:"https://provider.example/refunds",bearerToken:"1234567890123456"},{refundIntentId:"refund-uuid",providerCode:"acme",amountMinor:"100",currencyCode:"INR",idempotencyKey:"retry-key"})).rejects.toThrow("P214_PROVIDER_OPERATION_GATE_REQUIRED");expect(f).not.toHaveBeenCalled();});it("denies before provider fetch",async()=>{const f=vi.fn();vi.stubGlobal("fetch",f);await expect(dispatchProviderRefundRaw({endpoint:"https://provider.example/refunds",bearerToken:"1234567890123456"},{refundIntentId:"refund-uuid",providerCode:"acme",amountMinor:"100",currencyCode:"INR",idempotencyKey:"retry-key"},async()=>{throw Error("PROVIDER_EMERGENCY_DISABLED")})).rejects.toThrow("PROVIDER_EMERGENCY_DISABLED");expect(f).not.toHaveBeenCalled();});});


describe("P216 provider operation correlation",()=>{afterEach(()=>vi.unstubAllGlobals());it("propagates governance operation ID to provider dispatch",async()=>{const f=vi.fn(async(_input:any,init?:RequestInit)=>{expect(new Headers(init?.headers).get("x-provider-operation-id")).toBe("test-operation-uuid");return new Response(JSON.stringify({providerReference:"provider-ref"}),{status:200,headers:{"content-type":"application/json"}})});vi.stubGlobal("fetch",f);await dispatchProviderRefundRaw({endpoint:"https://provider.example/refunds",bearerToken:"1234567890123456"},{refundIntentId:"refund-uuid",providerCode:"acme",amountMinor:"100",currencyCode:"INR",idempotencyKey:"retry-key"},testGate);expect(f).toHaveBeenCalledTimes(1);});});
