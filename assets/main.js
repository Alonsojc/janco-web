const GA_MEASUREMENT_ID = "G-LJTJ2JVW0Z";
const ATTRIBUTION_STORAGE_KEY = "janco_attribution";
const COOKIE_CONSENT_STORAGE_KEY = "janco_cookie_consent";
const ANALYTICS_GRANTED = "granted";
const ANALYTICS_DENIED = "denied";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

window.va = window.va || function vercelAnalytics() {
  (window.vaq = window.vaq || []).push(arguments);
};
window.si = window.si || function vercelSpeedInsights() {
  (window.siq = window.siq || []).push(arguments);
};
window.dataLayer = window.dataLayer || [];
window.gtag = window.gtag || function gtag() {
  window.dataLayer.push(arguments);
};

const getConsentParameters = (analyticsStorage) => ({
  ad_personalization: ANALYTICS_DENIED,
  ad_storage: ANALYTICS_DENIED,
  ad_user_data: ANALYTICS_DENIED,
  analytics_storage: analyticsStorage,
});

window.gtag("consent", "default", {
  ...getConsentParameters(ANALYTICS_DENIED),
  functionality_storage: ANALYTICS_GRANTED,
  security_storage: ANALYTICS_GRANTED,
  wait_for_update: 500,
});
window.gtag("set", "ads_data_redaction", true);

const readStoredConsent = () => {
  try {
    const stored = JSON.parse(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY) || "null");
    return [ANALYTICS_GRANTED, ANALYTICS_DENIED].includes(stored?.analytics)
      ? stored.analytics
      : null;
  } catch {
    return null;
  }
};

let analyticsConsent = readStoredConsent();
let googleTagLoaded = false;
let systemViewTracked = false;

const getAnalyticsPageLocation = () => {
  const page = new URL(window.location.href);
  const allowedParameters = new URLSearchParams();
  UTM_KEYS.forEach((key) => {
    const value = page.searchParams.get(key);
    if (value) allowedParameters.set(key, value.slice(0, 100));
  });
  page.search = allowedParameters.toString();
  page.hash = "";
  return page.href;
};

const loadGoogleTag = () => {
  if (googleTagLoaded || document.querySelector("script[data-google-analytics]")) return;
  googleTagLoaded = true;

  window.gtag("js", new Date());
  window.gtag("config", GA_MEASUREMENT_ID, {
    allow_ad_personalization_signals: false,
    allow_google_signals: false,
    page_location: getAnalyticsPageLocation(),
  });

  const googleTag = document.createElement("script");
  googleTag.async = true;
  googleTag.dataset.googleAnalytics = "true";
  googleTag.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(googleTag);
  trackSystemViewOnce();
};

const clearGoogleAnalyticsCookies = () => {
  const cookieNames = document.cookie
    .split(";")
    .map((cookie) => cookie.split("=")[0].trim())
    .filter((name) => /^(_ga|_gid|_gat)/.test(name));
  const domains = ["", window.location.hostname, `.${window.location.hostname}`, ".janco.tech"];

  cookieNames.forEach((name) => {
    domains.forEach((domain) => {
      const domainAttribute = domain ? `; domain=${domain}` : "";
      document.cookie = `${name}=; Max-Age=0; path=/${domainAttribute}; SameSite=Lax`;
    });
  });
};

const saveConsent = (analytics) => {
  try {
    window.localStorage.setItem(
      COOKIE_CONSENT_STORAGE_KEY,
      JSON.stringify({ analytics, updated_at: new Date().toISOString() }),
    );
  } catch {
    // La elección sigue vigente durante la visita aunque localStorage esté bloqueado.
  }
};

const applyAnalyticsConsent = (analytics, { persist = true } = {}) => {
  analyticsConsent = analytics;
  window.gtag("consent", "update", getConsentParameters(analytics));

  if (persist) saveConsent(analytics);

  if (analytics === ANALYTICS_GRANTED) {
    loadGoogleTag();
  } else {
    clearGoogleAnalyticsCookies();
  }
};

const readStoredAttribution = () => {
  try {
    return JSON.parse(window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
};

const captureAttribution = () => {
  const params = new URLSearchParams(window.location.search);
  const current = Object.fromEntries(
    UTM_KEYS.map((key) => [key, (params.get(key) || "").trim().slice(0, 100)]).filter(([, value]) => value),
  );
  if (!Object.keys(current).length) return readStoredAttribution();
  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // La medición sigue funcionando aunque el navegador bloquee sessionStorage.
  }
  return current;
};

const attribution = captureAttribution();

const getCampaignParameters = () => ({
  ...(attribution.utm_source ? { campaign_source: attribution.utm_source } : {}),
  ...(attribution.utm_medium ? { campaign_medium: attribution.utm_medium } : {}),
  ...(attribution.utm_campaign ? { campaign_name: attribution.utm_campaign } : {}),
});

const trackEvent = (eventName, parameters = {}) => {
  if (analyticsConsent !== ANALYTICS_GRANTED) return;

  window.gtag("event", eventName, {
    ...getCampaignParameters(),
    ...parameters,
  });
};

const trackSystemViewOnce = () => {
  if (systemViewTracked) return;
  const match = window.location.pathname.match(/^\/sistemas\/([^/]+)\/?$/);
  if (!match) return;
  trackEvent("view_system", { system_name: match[1].replace(/-/g, "_") });
  systemViewTracked = true;
};

const getLinkLocation = (link) => {
  if (link.classList.contains("floating-whatsapp")) return "floating_whatsapp";
  if (link.closest("[data-demo-dialog]")) return "demo_dialog";
  const section = link.closest("header, section, footer");
  if (!section) return "page";
  return section.id || section.classList[0] || section.tagName.toLowerCase();
};

window.jancoAnalytics = {
  getAttribution: () => attribution,
  hasConsent: () => analyticsConsent === ANALYTICS_GRANTED,
  track: trackEvent,
};

if (analyticsConsent) {
  applyAnalyticsConsent(analyticsConsent, { persist: false });
} else {
  clearGoogleAnalyticsCookies();
}

const cookieConsent = document.createElement("section");
cookieConsent.className = "privacy-preferences-panel";
cookieConsent.hidden = Boolean(analyticsConsent);
cookieConsent.setAttribute("role", "dialog");
cookieConsent.setAttribute("aria-labelledby", "privacy-preferences-title");
cookieConsent.innerHTML = `
  <div class="privacy-preferences-card">
    <div class="privacy-preferences-copy">
      <strong id="privacy-preferences-title">Tu privacidad</strong>
      <p>Las cookies de Google Analytics nos ayudan a mejorar el sitio. Puedes rechazarlas y usar todas las funciones. <a href="/privacidad">Aviso de privacidad</a>.</p>
      <span data-cookie-consent-status aria-live="polite"></span>
    </div>
    <div class="privacy-preferences-actions">
      <button class="btn btn-secondary" type="button" data-cookie-reject>Rechazar</button>
      <button class="btn btn-primary" type="button" data-cookie-accept>Aceptar</button>
    </div>
  </div>
`;

const cookieSettingsButton = document.createElement("button");
cookieSettingsButton.className = "privacy-settings-button";
cookieSettingsButton.type = "button";
cookieSettingsButton.textContent = "Preferencias de cookies";
cookieSettingsButton.setAttribute("aria-controls", "privacy-preferences-panel");
cookieSettingsButton.setAttribute("aria-expanded", String(!cookieConsent.hidden));
cookieConsent.id = "privacy-preferences-panel";

document.body.append(cookieConsent);
const footerLinks = document.querySelector('.site-footer nav[aria-label="Legal"], .site-footer .footer-links');
(footerLinks || document.querySelector(".site-footer") || document.body).append(cookieSettingsButton);

const cookieStatus = cookieConsent.querySelector("[data-cookie-consent-status]");
const updateCookieStatus = () => {
  if (!cookieStatus) return;
  cookieStatus.textContent = analyticsConsent
    ? `Medición ${analyticsConsent === ANALYTICS_GRANTED ? "aceptada" : "rechazada"}.`
    : "";
};
const closeCookieConsent = () => {
  cookieConsent.hidden = true;
  cookieSettingsButton.setAttribute("aria-expanded", "false");
  if (cookieSettingsButton.dataset.reopened) cookieSettingsButton.focus({ preventScroll: true });
};

cookieConsent.querySelector("[data-cookie-accept]").addEventListener("click", () => {
  applyAnalyticsConsent(ANALYTICS_GRANTED);
  updateCookieStatus();
  closeCookieConsent();
});

cookieConsent.querySelector("[data-cookie-reject]").addEventListener("click", () => {
  applyAnalyticsConsent(ANALYTICS_DENIED);
  updateCookieStatus();
  closeCookieConsent();
});

cookieSettingsButton.addEventListener("click", () => {
  cookieSettingsButton.dataset.reopened = "true";
  updateCookieStatus();
  cookieConsent.hidden = false;
  cookieSettingsButton.setAttribute("aria-expanded", "true");
  cookieConsent.querySelector("[data-cookie-accept]").focus();
});

updateCookieStatus();

document.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link) return;

  const href = link.getAttribute("href") || "";
  const linkLocation = getLinkLocation(link);

  if (href.includes("wa.me/")) {
    trackEvent("click_whatsapp", { link_location: linkLocation });
  } else if (href.startsWith("mailto:")) {
    trackEvent("click_email", { link_location: linkLocation });
  }

  const analyticsEvent = link.dataset.analyticsEvent
    || (link.matches('.btn[href="#contacto"], [href="/#solicitar-demo"]') ? "click_demo" : "");
  if (analyticsEvent) {
    trackEvent(analyticsEvent, { link_location: link.dataset.analyticsLocation || linkLocation });
  }
});

document.addEventListener("change", (event) => {
  if (event.target.matches('[name="sistema"]') && event.target.value) {
    trackEvent("select_system", { system_name: event.target.value });
  }
});

const header = document.querySelector(".site-header");
const menuButton = document.querySelector("[data-menu-button]");
const yearTarget = document.querySelector("[data-year]");
const demoForm = document.querySelector("[data-demo-form]");
const formStatus = document.querySelector("[data-form-status]");
const submitButton = document.querySelector("[data-submit-button]");

if (yearTarget) {
  yearTarget.textContent = new Date().getFullYear();
}

if (header && menuButton) {
  menuButton.addEventListener("click", () => {
    const isOpen = header.getAttribute("data-open") === "true";
    header.setAttribute("data-open", String(!isOpen));
    menuButton.setAttribute("aria-expanded", String(!isOpen));
  });

  header.querySelectorAll(".nav-links a").forEach((link) => {
    link.addEventListener("click", () => {
      header.setAttribute("data-open", "false");
      menuButton.setAttribute("aria-expanded", "false");
    });
  });
}

// The form lives on the homepage. Credit the article or product that led to it,
// excluding external referrers, query strings, fragments and campaign IDs.
function getDemoPage() {
  const { origin, pathname, hash } = window.location;
  if (["#solicitar-demo", "#contacto", "#producto"].includes(hash) && document.referrer) {
    const from = new URL(document.referrer);
    if (from.origin === origin && /^\/(recursos|sistemas)\/[a-z0-9-]+$/.test(from.pathname)) {
      return from.origin + from.pathname;
    }
  }
  return origin + pathname;
}

if (demoForm) {
  const sourcePage = getDemoPage();
  const sourcePath = new URL(sourcePage).pathname;
  if (sourcePath === "/recursos/software-cobranza-arrendadoras-mexico") {
    const title = document.querySelector("#demo-dialog-title");
    const intro = document.querySelector(".demo-dialog-intro");
    const whatsapp = document.querySelector(".demo-whatsapp");
    if (title) title.textContent = "Demo de cobranza";
    if (intro) intro.textContent = "Acordemos un horario para revisar pagos parciales, rentas vencidas y saldos con datos de ejemplo.";
    if (whatsapp) whatsapp.href = "https://wa.me/524422720445?text=" + encodeURIComponent(
      "Hola Janco, quiero una demo de cobranza y pagos parciales para mi arrendadora.",
    );
  }
  const emailInput = demoForm.querySelector('[name="email"]');
  const phoneInput = demoForm.querySelector('[name="telefono"]');
  const setFormStatus = (state, message) => {
    if (!formStatus) return;
    formStatus.dataset.state = state;
    formStatus.textContent = message;
  };
  let started = false;
  demoForm.addEventListener("input", () => {
    if (formStatus?.dataset.state !== "loading") setFormStatus("", "");
    if (!started) {
      trackEvent("demo_form_start", { source_page: sourcePath });
      started = true;
    }
  });

  const clearContactValidation = () => {
    if (emailInput) {
      emailInput.setCustomValidity("");
      emailInput.removeAttribute("aria-invalid");
    }
    if (phoneInput) phoneInput.removeAttribute("aria-invalid");
  };

  [emailInput, phoneInput].filter(Boolean).forEach((input) => {
    input.addEventListener("input", clearContactValidation);
    input.addEventListener("invalid", () => input.setAttribute("aria-invalid", "true"));
  });

  demoForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitButton?.disabled) return;
    const hasContact = Boolean(emailInput?.value.trim() || phoneInput?.value.trim());
    if (!hasContact) {
      const message = "Déjanos al menos un correo o teléfono para poder contactarte.";
      if (emailInput) {
        emailInput.setCustomValidity(message);
        emailInput.setAttribute("aria-invalid", "true");
      }
      if (phoneInput) phoneInput.setAttribute("aria-invalid", "true");
      setFormStatus("error", message);
      trackEvent("form_validation_error", { error_type: "missing_contact" });
      emailInput?.focus();
      emailInput?.reportValidity();
      return;
    }
    clearContactValidation();

    const data = new FormData(demoForm);
    const payload = Object.fromEntries(data.entries());
    const storedAttribution = window.jancoAnalytics.getAttribution();

    payload.pagina = sourcePage;
    ["utm_source", "utm_medium", "utm_campaign"].forEach((key) => {
      payload[key] = String(storedAttribution[key] || "").slice(0, 100);
    });

    setFormStatus("loading", "Enviando solicitud...");
    if (submitButton) submitButton.disabled = true;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(demoForm.action, {
        signal: controller.signal,
        body: JSON.stringify(payload),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || (result.accepted !== true && !payload.website)) {
        throw new Error(result.message || "No se pudo enviar la solicitud.");
      }

      if (result.accepted === true) {
        trackEvent("generate_lead", { system_name: payload.sistema, source_page: sourcePath });
      }
      demoForm.reset();
      started = false;
      demoForm.querySelector(".demo-details")?.removeAttribute("open");
      setFormStatus("success", result.message || "Listo. Recibimos tu solicitud y te contactaremos pronto.");
      formStatus?.focus();
    } catch (error) {
      trackEvent("form_submit_error", { error_type: "delivery", source_page: sourcePath });
      const message = error instanceof TypeError || controller.signal.aborted
        ? "No pudimos confirmar el envío. Revisa tu conexión o escríbenos por WhatsApp."
        : error.message;
      setFormStatus("error", message);
      formStatus?.focus();
    } finally {
      window.clearTimeout(timeout);
      if (submitButton) submitButton.disabled = false;
    }
  });
  demoForm.hidden = false;
}

if (demoForm && "IntersectionObserver" in window) {
  const formObserver = new IntersectionObserver(
    ([entry]) => document.body.classList.toggle("contact-form-visible", entry.isIntersecting),
    { threshold: 0.12 },
  );
  formObserver.observe(demoForm);
}

const lightboxLinks = document.querySelectorAll("[data-lightbox-image]");

if (lightboxLinks.length > 0) {
  const lightbox = document.createElement("dialog");
  lightbox.className = "image-lightbox";
  lightbox.setAttribute("aria-label", "Vista ampliada de captura");
  lightbox.innerHTML = `
    <div class="image-lightbox-panel">
      <div class="image-lightbox-bar">
        <p data-lightbox-caption></p>
        <div class="image-lightbox-actions">
          <a class="image-lightbox-download" href="#" download>Descargar</a>
          <button class="image-lightbox-close" type="button" aria-label="Cerrar captura">Cerrar</button>
        </div>
      </div>
      <img data-lightbox-preview src="" alt="">
    </div>
  `;
  document.body.appendChild(lightbox);

  const preview = lightbox.querySelector("[data-lightbox-preview]");
  const caption = lightbox.querySelector("[data-lightbox-caption]");
  const closeButton = lightbox.querySelector(".image-lightbox-close");
  const downloadLink = lightbox.querySelector(".image-lightbox-download");

  const closeLightbox = () => {
    if (typeof lightbox.close === "function" && lightbox.open) {
      lightbox.close();
    }
  };

  lightboxLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (typeof lightbox.showModal !== "function") return;
      event.preventDefault();

      const image = link.querySelector("img");
      const figure = link.closest("figure");
      const figcaption = figure ? figure.querySelector("figcaption") : null;
      const imageUrl = new URL(link.getAttribute("href"), window.location.href);
      if (imageUrl.origin !== window.location.origin || !imageUrl.pathname.startsWith("/assets/proof/")) return;

      preview.src = imageUrl.href;
      preview.alt = image ? image.alt : "Captura ampliada";
      const captionParts = figcaption
        ? Array.from(figcaption.children)
            .map((element) => element.innerText.replace(/\s+/g, " ").trim())
            .filter(Boolean)
        : [];
      caption.textContent = captionParts.length
        ? captionParts.join(" — ")
        : "Captura ampliada";
      downloadLink.href = imageUrl.href;
      downloadLink.download = imageUrl.pathname.split("/").pop() || "captura-janco.png";

      lightbox.showModal();
    });
  });

  closeButton.addEventListener("click", closeLightbox);

  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) {
      closeLightbox();
    }
  });

  lightbox.addEventListener("close", () => {
    preview.removeAttribute("src");
  });
}
