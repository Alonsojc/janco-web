const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const test = require("node:test");

const handler = require("./leads");

const ORIGINAL_ENV = { ...process.env };

function createRequest({ body = "", headers = {}, method = "POST" } = {}) {
  const request = Readable.from(body ? [Buffer.from(body)] : []);
  request.method = method;
  request.headers = {
    "content-type": "application/json",
    host: "janco.tech",
    origin: "https://janco.tech",
    "sec-fetch-site": "same-origin",
    ...headers,
  };
  return request;
}

function createResponse() {
  return {
    body: "",
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(body = "") {
      this.body = body;
    },
  };
}

async function invoke(options) {
  const request = createRequest(options);
  const response = createResponse();
  await handler(request, response);
  return {
    ...response,
    json: response.body ? JSON.parse(response.body) : null,
  };
}

function validPayload(overrides = {}) {
  return {
    nombre: "Prueba Janco",
    privacidad: "acepto",
    sistema: "Arrendamiento puro",
    telefono: "+52 442 000 0000",
    ...overrides,
  };
}

test.beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.RESEND_API_KEY;
  delete process.env.LEADS_WEBHOOK_URL;
  delete process.env.LEADS_WEBHOOK_SECRET;
});

test.after(() => {
  process.env = ORIGINAL_ENV;
});

test("rechaza solicitudes GET", async () => {
  const response = await invoke({ method: "GET" });
  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.allow, "POST, HEAD, OPTIONS");
});

test("HEAD verifica la configuración sin registrar contactos ni enviar mensajes", async (t) => {
  const fetch = t.mock.method(global, "fetch", async () => Response.json({ ok: true }));
  assert.equal((await invoke({ method: "HEAD" })).statusCode, 503);
  for (const key of ["RESEND_API_KEY", "LEADS_WEBHOOK_URL"]) {
    process.env[key] = "test";
    const response = await invoke({ method: "HEAD" });
    assert.equal(response.statusCode, 204);
    assert.equal(response.body, "");
    assert.equal(response.headers["cache-control"], "no-store");
    delete process.env[key];
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("rechaza contenido que no sea JSON", async () => {
  const response = await invoke({ headers: { "content-type": "text/plain" } });
  assert.equal(response.statusCode, 415);
});

test("rechaza un origen ajeno", async () => {
  const response = await invoke({ headers: { origin: "https://example.com" } });
  assert.equal(response.statusCode, 403);
});

test("rechaza JSON malformado como 400", async () => {
  const response = await invoke({ body: "{" });
  assert.equal(response.statusCode, 400);
});

test("rechaza cuerpos mayores a 64 KB como 413", async () => {
  const response = await invoke({ body: JSON.stringify({ mensaje: "x".repeat(65_000) }) });
  assert.equal(response.statusCode, 413);
});

test("valida sistema y al menos un dato de contacto", async () => {
  const missingContact = await invoke({
    body: JSON.stringify(validPayload({ telefono: "" })),
  });
  assert.equal(missingContact.statusCode, 400);
  assert.match(missingContact.json.message, /correo o teléfono/);

  const noPrivacy = await invoke({ body: JSON.stringify(validPayload({ privacidad: "" })) });
  assert.equal(noPrivacy.statusCode, 400);
  assert.match(noPrivacy.json.message, /privacidad/);

  const invalidSystem = await invoke({
    body: JSON.stringify(validPayload({ sistema: "Otro sistema" })),
  });
  assert.equal(invalidSystem.statusCode, 400);

  const retiredSystem = await invoke({
    body: JSON.stringify(validPayload({ sistema: "Panadería" })),
  });
  assert.equal(retiredSystem.statusCode, 400);
});

test("acepta el honeypot sin intentar una entrega", async () => {
  let fetchCalled = false;
  const originalFetch = global.fetch;
  global.fetch = async () => {
    fetchCalled = true;
    return { ok: true, status: 200 };
  };
  try {
    const response = await invoke({ body: JSON.stringify({ website: "bot" }) });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json.accepted, undefined);
    assert.equal(fetchCalled, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("entrega un lead válido por webhook", async () => {
  process.env.LEADS_WEBHOOK_URL = "https://example.com/webhook";
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: true, status: 200 });
  try {
    const response = await invoke({ body: JSON.stringify(validPayload()) });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json.accepted, true);
    assert.match(response.json.message, /Recibimos tu solicitud/);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.ok(response.headers["x-request-id"]);
  } finally {
    global.fetch = originalFetch;
  }
});

test("no confirma la solicitud si el único canal rechaza el registro con HTTP 200", async (t) => {
  process.env.LEADS_WEBHOOK_URL = "https://example.com/webhook";
  t.mock.method(global, "fetch", async () => Response.json({ ok: false, error: "unauthorized" }));
  const response = await invoke({ body: JSON.stringify(validPayload()) });
  assert.equal(response.statusCode, 502);
  assert.equal(response.json.accepted, undefined);
});

test("conserva la guía de origen y la campaña sin compartir la URL completa", async (t) => {
  process.env.LEADS_WEBHOOK_URL = "https://example.com/webhook";
  const fetch = t.mock.method(global, "fetch", async () => Response.json({ ok: true }));
  const guia = "https://janco.tech/recursos/software-cobranza-arrendadoras-mexico";
  const response = await invoke({
    body: JSON.stringify(validPayload({
      telefono: "",
      email: "Contacto@example.com",
      pagina: guia + "?dato=privado#simulador",
      utm_source: "github", utm_medium: "referral", utm_campaign: "perfil_alonso",
    })),
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json.accepted, true);
  const delivered = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  assert.equal(delivered.email, "contacto@example.com");
  assert.equal(delivered.pagina, guia);
  assert.equal(delivered.origen, guia);
  assert.equal(delivered.utm_source, "github");
  assert.equal(delivered.utm_medium, "referral");
  assert.equal(delivered.utm_campaign, "perfil_alonso");
  assert.doesNotMatch(JSON.stringify(delivered), /privado/);
});

test("confirma si el correo interno funciona aunque falle el webhook", async (t) => {
  process.env.LEADS_WEBHOOK_URL = "https://example.com/webhook";
  process.env.RESEND_API_KEY = "test";
  t.mock.method(global, "fetch", async (url) => {
    if (url === "https://api.resend.com/emails") return Response.json({ id: "demo" });
    return Response.json({ ok: false });
  });
  const response = await invoke({ body: JSON.stringify(validPayload()) });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json.accepted, true);
});

test("clasifica fallas de entrega sin registrar datos personales", async () => {
  process.env.LEADS_WEBHOOK_URL = "https://example.com/webhook";
  const originalFetch = global.fetch;
  const originalInfo = console.info;
  const logs = [];
  global.fetch = async () => ({ ok: false, status: 503 });
  console.info = (line) => logs.push(String(line));
  try {
    const response = await invoke({
      body: JSON.stringify(validPayload({ nombre: "NOMBRE_SENSIBLE", telefono: "555_SENSIBLE" })),
    });
    assert.equal(response.statusCode, 502);
    const combined = logs.join("\n");
    assert.doesNotMatch(combined, /NOMBRE_SENSIBLE|555_SENSIBLE/);
    assert.match(combined, /lead\.delivery/);
  } finally {
    global.fetch = originalFetch;
    console.info = originalInfo;
  }
});
