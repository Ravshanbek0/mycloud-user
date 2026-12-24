/**
 * Yagona API klient (axios).
 *
 * - Manzil faqat `REACT_APP_API_URL` dan olinadi (boshqa joyda qattiq yozilmaydi).
 * - Access token avtomatik qo'shiladi; 401 bo'lsa refresh token bilan BIR marta
 *   yangilanadi (parallel so'rovlar bitta refresh'ni kutadi) va so'rov qaytariladi.
 *   Backend refresh tokenni aylantiradi (rotation), shuning uchun yangi refresh ham saqlanadi.
 * - `localized: true` — URL oldiga til prefiksi qo'shiladi (uz → "", ru → "ru/", en → "en/").
 * - `skipAuth: true` — token yuborilmaydi va 401 sessiyani tugatmaydi (login, ochiq ro'yxatlar).
 */
import axios from "axios";
import i18n from "../i18n";

const rawBaseUrl = process.env.REACT_APP_API_URL || "http://127.0.0.1:8000/";
export const API_BASE_URL = rawBaseUrl.endsWith("/") ? rawBaseUrl : `${rawBaseUrl}/`;

const ACCESS_KEY = "access_token";
const REFRESH_KEY = "refresh_token";
const SIGN_IN_PATH = "/auth/sign-in";

/**
 * Tokenlar: "Meni eslab qol" belgilansa localStorage (brauzer yopilsa ham qoladi),
 * aks holda sessionStorage (tab yopilganda sessiya tugaydi) — FE-21.
 */
const activeStore = () =>
  sessionStorage.getItem(REFRESH_KEY) || sessionStorage.getItem(ACCESS_KEY) ? sessionStorage : localStorage;

export const tokenStorage = {
  getAccess: () => activeStore().getItem(ACCESS_KEY),
  getRefresh: () => activeStore().getItem(REFRESH_KEY),
  /** persist berilmasa (token yangilanishi) — tokenlar hozirgi joyida yangilanadi */
  set({ access, refresh } = {}, { persist } = {}) {
    let store = activeStore();
    if (persist !== undefined) {
      tokenStorage.clear();
      store = persist ? localStorage : sessionStorage;
    }
    if (access) store.setItem(ACCESS_KEY, access);
    if (refresh) store.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    [localStorage, sessionStorage].forEach((store) => {
      store.removeItem(ACCESS_KEY);
      store.removeItem(REFRESH_KEY);
    });
  },
};

export const isAuthenticated = () => Boolean(tokenStorage.getAccess());

/** Backend `i18n_patterns(prefix_default_language=False)` bilan mos prefiks. */
export const langPrefix = (lang = i18n.language) => {
  const code = (lang || "").slice(0, 2).toLowerCase();
  return code === "ru" || code === "en" ? `${code}/` : "";
};

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { Accept: "application/json" },
});

api.interceptors.request.use((config) => {
  let url = (config.url || "").replace(/^\/+/, "");
  if (config.localized) {
    url = `${langPrefix()}${url}`;
    config.localized = false; // qayta yuborilganda prefiks ikki marta qo'shilmasin
  }
  config.url = url;

  if (!config.skipAuth) {
    const token = tokenStorage.getAccess();
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise = null;

function refreshAccessToken() {
  const refresh = tokenStorage.getRefresh();
  if (!refresh) return Promise.reject(new Error("Refresh token yo'q"));
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE_URL}auth/token-refresh/`, { refresh })
      .then(({ data }) => {
        tokenStorage.set(data);
        return data.access;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

let redirecting = false;

/** Sessiya tugadi: tokenlarni o'chirib, kirish sahifasiga yuboramiz. */
export function endSession({ redirect = true } = {}) {
  tokenStorage.clear();
  if (redirect && !redirecting && !window.location.pathname.startsWith("/auth/")) {
    redirecting = true;
    window.location.assign(SIGN_IN_PATH);
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    if (response?.status !== 401 || !config || config.skipAuth) {
      return Promise.reject(error);
    }
    if (!config._retry && tokenStorage.getRefresh()) {
      config._retry = true;
      try {
        const access = await refreshAccessToken();
        config.headers.Authorization = `Bearer ${access}`;
        return api(config);
      } catch (refreshError) {
        endSession();
        return Promise.reject(error);
      }
    }
    endSession();
    return Promise.reject(error);
  }
);

/**
 * Backend xato formatidan foydalanuvchiga ko'rsatiladigan matn:
 * `{detail, message, errors: [{field, message}]}`.
 */
export function getErrorMessage(error, fallback) {
  const data = error?.response?.data;
  if (data && typeof data === "object") {
    if (data.detail) return String(data.detail);
    if (data.message) return String(data.message);
    if (Array.isArray(data.errors) && data.errors.length) {
      return data.errors.map((e) => e.message).join(", ");
    }
  }
  if (error?.request && !error?.response) return i18n.t("no_connection");
  return fallback || error?.message || i18n.t("server_error");
}

/** Sahifalangan javobdan ro'yxatni oladi (`{results: [...]}` yoki oddiy massiv). */
export const listFrom = (data) => (Array.isArray(data) ? data : data?.results || []);

// ---------------------------------------------------------------------------
// Endpointlar — barcha sahifalar shu funksiyalar orqali murojaat qiladi.
// ---------------------------------------------------------------------------

export const authApi = {
  login: (email, password, { remember = true } = {}) =>
    api.post("auth/token/", { email, password }, { skipAuth: true }).then(({ data }) => {
      tokenStorage.set(data, { persist: remember });
      return data;
    }),
  logout: async () => {
    const refresh = tokenStorage.getRefresh();
    try {
      if (refresh) await api.post("auth/logout/", { refresh }, { skipAuth: true });
    } finally {
      tokenStorage.clear();
    }
  },
  register: (payload) => api.post("users/register/", payload, { skipAuth: true }),
  verifyEmail: (uid, token) => api.post("users/verify-email", { uid, token }, { skipAuth: true }),
  resendVerification: (email) =>
    api.post("users/resend-verification", { email }, { skipAuth: true }),
  sendResetPasswordEmail: (email) =>
    api.post("auth/send-reset-password-email/", { email }, { skipAuth: true }),
  resetPassword: (uid, token, newPassword) =>
    api.post("auth/reset-password/", { uid, token, new_password: newPassword }, { skipAuth: true }),
  changePassword: (payload) => api.post("auth/change-password/", payload),
};

export const userApi = {
  profile: () => api.get("users/user-profile/", { localized: true }),
  updateProfile: (data) => api.patch("users/user-profile/", data, { localized: true }),
  balance: () => api.get("users/user-balance/"),
};

export const geoApi = {
  countries: () => api.get("common/geolocation/countries", { localized: true, skipAuth: true }),
  regions: (countryId) =>
    api.get(`common/geolocation/countries/${countryId}/regions`, { localized: true, skipAuth: true }),
  region: (regionId) =>
    api.get(`common/geolocation/regions/${regionId}`, { localized: true, skipAuth: true }),
};

export const catalogApi = {
  services: () =>
    api.get("user-side-services/services-with-tariff-names/", {
      localized: true,
      params: { limit: 100, offset: 0 },
    }),
  tariff: (name) =>
    api.get(`user-side-services/tariff-with-plans-by-tariff-name/${encodeURIComponent(name)}/`, {
      localized: true,
    }),
  operatingSystems: () =>
    api.get("user-side-services/operating-systems/", { localized: true, params: { limit: 100 } }),
  colocationAddons: () =>
    api.get("user-side-services/active-colocation-addons/", {
      localized: true,
      params: { limit: 100 },
    }),
};

export const cartApi = {
  get: () => api.get("shopping-cart/auth-user-cart/"),
  clear: () => api.post("shopping-cart/auth-user-cart/clear"),
  items: () =>
    api.get("shopping-cart-item/auth-user-cart-items/list/", { localized: true, params: { limit: 50 } }),
  /** Keyingi sahifa: backend qaytargan `next` (to'liq URL, til prefiksi bilan) */
  page: (url) => api.get(url),
  addItem: (payload) => api.post("shopping-cart-item/auth-user-cart-item/create/", payload),
  updateItem: (id, payload) => api.patch(`shopping-cart-item/auth-user-cart-item/${id}/update/`, payload),
  deleteItem: (id) => api.delete(`shopping-cart-item/auth-user-cart-item/${id}/delete/`),
};

export const orderApi = {
  /** Savatdan bitta atomik so'rov bilan buyurtma + hisob-faktura yaratadi. */
  checkout: (payload) => api.post("orders/checkout/", payload),
  validateCoupon: (code) => api.post("orders/coupons/validate/", { code }),
  list: (params) => api.get("orders/auth-user-orders/list/", { params }),
  withServices: (id) => api.get(`orders/auth-user-order/with-order-services/${id}`),
  services: (params) => api.get("order-services/auth-user-order-service/list", { params }),
  service: (id) => api.get(`order-services/auth-user-order-service/${id}`),
  cancelService: (id) => api.post(`order-services/auth-user-order-service/${id}/cancel/`),
  /** Uzaytirish variantlari: { options: [{ plan, period_months, discount, monthly_price, total }] } */
  renewOptions: (id) => api.get(`order-services/auth-user-order-service/${id}/renew/`),
  /** Uzaytirish buyurtmasi + hisob-faktura; payFromBalance=true bo'lsa darhol balansdan to'lanadi */
  renew: (id, periodMonths, payFromBalance) =>
    api.post(`order-services/auth-user-order-service/${id}/renew/`, {
      period_months: periodMonths,
      pay_from_balance: payFromBalance,
    }),
  setAutoRenew: (id, enabled) =>
    api.post(`order-services/auth-user-order-service/${id}/auto-renew/`, { enabled }),
};

export const notificationApi = {
  list: (params) => api.get("notifications/", { params: { limit: 20, ...params } }),
  unreadCount: () => api.get("notifications/unread-count/"),
  markRead: (id) => api.post(`notifications/${id}/read/`),
  markAllRead: () => api.post("notifications/read-all/"),
};

export const billingApi = {
  invoices: (params) => api.get("billing/invoices/", { params: { limit: 100, ...params } }),
  invoice: (id) => api.get(`billing/invoices/${id}/`),
  /** method: balance | click | payme | bank_transaction */
  payInvoice: (id, method) => api.post(`billing/invoices/${id}/pay/`, { method }),
  transactions: (params) => api.get("billing/transactions/", { params: { limit: 100, ...params } }),
  summary: () => api.get("billing/summary/"),
  /** method: click | payme — javobda `redirect_url` */
  topUp: (amount, method) => api.post("billing/top-up/", { amount, method }),
  /** Demo to'lov shlyuzi (backend PAYMENT_DEMO_MODE=true) */
  demoCheckout: (session) => api.get("billing/demo/checkout/", { params: { session } }),
  /** outcome: success | cancel */
  demoConfirm: (session, outcome) => api.post("billing/demo/checkout/confirm/", { session, outcome }),
};

export const dashboardApi = {
  summary: () => api.get("dashboard/summary/"),
};

export const supportApi = {
  departments: () => api.get("support/departments/", { localized: true }),
  tickets: (params) => api.get("support/tickets/", { params: { limit: 100, ...params } }),
  ticket: (id) => api.get(`support/tickets/${id}/`),
  createTicket: (payload) => api.post("support/tickets/", payload),
  reply: (id, body) => api.post(`support/tickets/${id}/messages/`, { body }),
  closeTicket: (id) => api.post(`support/tickets/${id}/close/`),
  announcements: () =>
    api.get("support/announcements/", { localized: true, skipAuth: true, params: { limit: 50 } }),
  knowledgeCategories: () =>
    api.get("support/knowledge/categories/", { localized: true, skipAuth: true }),
  knowledgeArticles: (params) =>
    api.get("support/knowledge/articles/", { localized: true, skipAuth: true, params: { limit: 100, ...params } }),
  knowledgeArticle: (id) =>
    api.get(`support/knowledge/articles/${id}/`, { localized: true, skipAuth: true }),
};

// Raqamli sana/summa formati. O'zbekistonda sana "22.12.2026" ko'rinishida yoziladi; ko'p brauzerlarda
// "uz-UZ" uchun ICU ma'lumoti to'liq emas ("2026 M12 22" chiqadi), shuning uchun uz ham "ru-RU" formatida.
const LOCALES = { uz: "ru-RU", ru: "ru-RU", en: "en-GB" };
export const currentLocale = () => LOCALES[(i18n.resolvedLanguage || i18n.language || "").slice(0, 2)] || "ru-RU";

/** Pul summasini "1 234 567 so'm" ko'rinishida formatlaydi (server satr qaytaradi: "616500.00"). */
export const formatMoney = (value, currency) => {
  const number = Number(value || 0);
  const text = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(number);
  return `${text} ${currency || i18n.t("UZS")}`;
};

export const formatDate = (value) => (value ? new Date(value).toLocaleDateString(currentLocale()) : "—");

export const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString(currentLocale(), { dateStyle: "short", timeStyle: "short" })
    : "—";

export default api;
