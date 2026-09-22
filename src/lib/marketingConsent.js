const ADS_ID = "AW-18455806124";
export const CONSENT_EVENT = "tecin:consent-changed";
export const CONSENT_KEY = "tecin_cookie_consent_v1";
export const SIGNUP_KEY = "tecin:confirmed-signup";

export function hasMarketingConsent() {
  try { return JSON.parse(localStorage.getItem(CONSENT_KEY) || "null")?.marketing === true; }
  catch { return false; }
}

export function updateMarketingConsent() {
  const granted = hasMarketingConsent();
  const state = granted ? "granted" : "denied";
  const consent = { ad_storage: state, ad_user_data: state, ad_personalization: state, analytics_storage: "denied" };
  if (!granted) {
    window.gtag?.("consent", "update", consent);
    return;
  }
  if (!window.__gads_loaded) {
    window.__gads_loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      if (arguments[0] === "event" && !hasMarketingConsent()) return;
      window.dataLayer.push(arguments);
    };
    window.gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" });
    window.gtag("consent", "update", consent);
    window.gtag("js", new Date());
    window.gtag("config", ADS_ID, { send_page_view: false });
    const script = document.createElement("script");
    script.async = true;
    script.id = "tecin-google-ads";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + ADS_ID;
    document.head.appendChild(script);
  } else {
    window.gtag?.("consent", "update", consent);
  }
}

export function trackConfirmedSignup(user) {
  if (!user?.id || !hasMarketingConsent()) return;
  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(SIGNUP_KEY) || "null"); } catch { return; }
  if (!pending || pending.email !== String(user.email || "").trim().toLowerCase()) return;
  if (Date.now() - pending.confirmedAt > 30 * 60 * 1000) {
    sessionStorage.removeItem(SIGNUP_KEY);
    return;
  }
  updateMarketingConsent();
  const key = "_aw_signup_confirmed_" + user.id;
  if (!localStorage.getItem(key)) {
    window.gtag("event", "conversion", { send_to: ADS_ID + "/dsteCJ7sjvocEKyBteBE", transaction_id: user.id });
    localStorage.setItem(key, "1");
  }
  sessionStorage.removeItem(SIGNUP_KEY);
}
