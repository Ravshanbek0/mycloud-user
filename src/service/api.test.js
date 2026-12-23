import { execFileSync } from "child_process";
import path from "path";
import i18n from "../i18n";
import { formatMoney, langPrefix, tokenStorage } from "./api";

describe("tokenStorage ('Meni eslab qol', FE-21)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("eslab qolinsa tokenlar localStorage'da saqlanadi", () => {
    tokenStorage.set({ access: "a1", refresh: "r1" }, { persist: true });
    expect(localStorage.getItem("access_token")).toBe("a1");
    expect(sessionStorage.getItem("access_token")).toBeNull();
    expect(tokenStorage.getRefresh()).toBe("r1");
  });

  it("eslab qolinmasa faqat sessionStorage'da (tab yopilganda sessiya tugaydi)", () => {
    tokenStorage.set({ access: "a1", refresh: "r1" }, { persist: false });
    expect(sessionStorage.getItem("refresh_token")).toBe("r1");
    expect(localStorage.getItem("refresh_token")).toBeNull();
    expect(tokenStorage.getAccess()).toBe("a1");
  });

  it("token yangilanishi tokenlarni o'z joyida almashtiradi", () => {
    tokenStorage.set({ access: "a1", refresh: "r1" }, { persist: false });
    tokenStorage.set({ access: "a2", refresh: "r2" }); // refresh rotatsiyasi
    expect(sessionStorage.getItem("access_token")).toBe("a2");
    expect(localStorage.getItem("access_token")).toBeNull();
  });

  it("yangi login eski saqlash joyini tozalaydi; clear() ikkalasini tozalaydi", () => {
    tokenStorage.set({ access: "old", refresh: "old" }, { persist: true });
    tokenStorage.set({ access: "new", refresh: "new" }, { persist: false });
    expect(localStorage.getItem("access_token")).toBeNull();
    tokenStorage.clear();
    expect(tokenStorage.getAccess()).toBeNull();
  });
});

describe("format va til", () => {
  it("summani bo'shliqlar bilan formatlaydi", async () => {
    await i18n.changeLanguage("uz");
    expect(formatMoney("554850.00", "UZS").replace(/\s/g, " ")).toBe("554 850 UZS");
  });

  it("backend i18n prefiksi: uz — prefikssiz, ru/en — prefiks bilan", () => {
    expect(langPrefix("uz")).toBe("");
    expect(langPrefix("ru-RU")).toBe("ru/");
    expect(langPrefix("en")).toBe("en/");
  });
});

it("barcha t() kalitlari uchala tilda mavjud (npm run i18n:check)", () => {
  const script = path.join(__dirname, "..", "..", "scripts", "check-i18n.js");
  expect(() => execFileSync("node", [script], { stdio: "pipe" })).not.toThrow();
});
