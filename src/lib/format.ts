// Gösterim biçimleri. Para API'den metin gelir ("1234.56"); burada yalnız GÖSTERİLİR.
// Hesap gerekiyorsa decimal.js — parseFloat ile toplama/çıkarma yapılmaz.
import Decimal from "decimal.js";

const TR = "tr-TR";

const moneyFmt = new Intl.NumberFormat(TR, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat(TR);
const dateFmt = new Intl.DateTimeFormat(TR, { day: "2-digit", month: "2-digit", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat(TR, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const monthFmt = new Intl.DateTimeFormat(TR, { month: "long", year: "numeric" });

type MoneyIn = string | number | null | undefined;

function toDecimal(v: MoneyIn): Decimal | null {
  if (v === null || v === undefined || v === "") return null;
  try {
    return new Decimal(v);
  } catch {
    return null;
  }
}

/** "1234.5" → "1.234,50 ₺" */
export function formatMoney(v: MoneyIn, withSymbol = true): string {
  const d = toDecimal(v);
  if (!d) return "—";
  // Intl'e giden değer yalnız gösterim için; iki basamağa yuvarlanmış metinden üretilir.
  const s = moneyFmt.format(Number(d.toFixed(2)));
  return withSymbol ? `${s} ₺` : s;
}

/** KPI için kısa gösterim: 2,4 mn ₺ · 141 bin ₺ (Türkçe kısaltma; "B" İngilizcede milyar sanılıyordu) */
export function formatMoneyShort(v: MoneyIn): string {
  const d = toDecimal(v);
  if (!d) return "—";
  const abs = d.abs();
  const one = new Intl.NumberFormat(TR, { maximumFractionDigits: 1 });
  if (abs.gte(1_000_000)) return `${one.format(Number(d.div(1_000_000).toFixed(1)))} mn ₺`;
  if (abs.gte(10_000)) return `${new Intl.NumberFormat(TR, { maximumFractionDigits: 0 }).format(Number(d.div(1000).toFixed(0)))} bin ₺`;
  return formatMoney(v);
}

export function moneySign(v: MoneyIn): -1 | 0 | 1 {
  const d = toDecimal(v);
  if (!d || d.isZero()) return 0;
  return d.isNegative() ? -1 : 1;
}

export function formatInt(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : intFmt.format(v);
}

/** Ondalıklı sayı (alan, katsayı): "102.30" → "102,3" */
export function formatDecimal(v: string | number | null | undefined, maxDigits = 2): string {
  if (v === null || v === undefined || v === "") return "—";
  return new Intl.NumberFormat(TR, { maximumFractionDigits: maxDigits }).format(Number(v));
}

export function formatArea(v: string | number | null | undefined): string {
  return v === null || v === undefined || v === "" ? "—" : `${formatDecimal(v)} m²`;
}

export function formatPercent(v: string | number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || v === "") return "—";
  return `%${new Intl.NumberFormat(TR, { maximumFractionDigits: digits }).format(Number(v))}`;
}

/** "2026-06-15" → "15.06.2026". Saat dilimi kaymasın diye yerel gece yarısı kullanılır. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T00:00:00") : new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateFmt.format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateTimeFmt.format(d);
}

const timeFmt = new Intl.DateTimeFormat(TR, { hour: "2-digit", minute: "2-digit" });
/** ISO zaman damgası → "14:05" (yerel saat). */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : timeFmt.format(d);
}

/** "2026-06-01" → "Haziran 2026" */
export function formatMonth(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.slice(0, 10) + "T00:00:00");
  if (Number.isNaN(d.getTime())) return "—";
  const s = monthFmt.format(d);
  return s.charAt(0).toLocaleUpperCase(TR) + s.slice(1);
}

export const trUpper = (s: string) => s.toLocaleUpperCase(TR);
export const trLower = (s: string) => s.toLocaleLowerCase(TR);

export function initials(fullName: string | null | undefined): string {
  return (fullName ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toLocaleUpperCase(TR))
    .join("");
}

/**
 * Kullanıcının yazdığı tutarı API biçimine çevirir: "1.234,56" / "1234,56" / "1234.56" → "1234.56".
 * Geçersizse null.
 */
export function parseMoneyInput(raw: string): string | null {
  let s = raw.trim().replace(/\s|₺/g, "");
  if (!s) return null;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return new Decimal(s).toFixed(2);
}

/** "TR330006100519786457841326" → "TR33 0006 1005 1978 6457 8413 26" (okunur ve elle yazılabilir) */
export function formatIban(iban: string): string {
  return iban.replace(/\s/g, "").toLocaleUpperCase("tr-TR").replace(/(.{4})/g, "$1 ").trim();
}

export function todayIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// --- Sayıya gelen ek -------------------------------------------------------------------
// Türkçede ek, sayının okunuşunun son sözcüğüne göre değişir: 10'u (on), 6'sı (altı),
// 3'ten (üç), 2'ye (iki). Okunuşun son sözcüğü: son basamak 0 değilse birler, değilse onlar,
// yüz, bin, milyon. Ondalıklıda virgülden sonrası okunur (12,5 → "beş").
type Ending = { v: string; open: boolean; hard: boolean };
const UNITS: Record<string, Ending> = {
  "1": { v: "i", open: false, hard: false }, // bir
  "2": { v: "i", open: true, hard: false }, // iki
  "3": { v: "ü", open: false, hard: true }, // üç
  "4": { v: "ü", open: false, hard: true }, // dört
  "5": { v: "e", open: false, hard: true }, // beş
  "6": { v: "ı", open: true, hard: false }, // altı
  "7": { v: "i", open: true, hard: false }, // yedi
  "8": { v: "i", open: false, hard: false }, // sekiz
  "9": { v: "u", open: false, hard: false }, // dokuz
};
const TENS: Record<string, Ending> = {
  "1": { v: "o", open: false, hard: false }, // on
  "2": { v: "i", open: true, hard: false }, // yirmi
  "3": { v: "u", open: false, hard: false }, // otuz
  "4": { v: "ı", open: false, hard: true }, // kırk
  "5": { v: "i", open: true, hard: false }, // elli
  "6": { v: "ı", open: false, hard: true }, // altmış
  "7": { v: "i", open: false, hard: true }, // yetmiş
  "8": { v: "e", open: false, hard: false }, // seksen
  "9": { v: "a", open: false, hard: false }, // doksan
};
const HUNDRED: Ending = { v: "ü", open: false, hard: false }; // yüz
const THOUSAND: Ending = { v: "i", open: false, hard: false }; // bin
const MILLION: Ending = { v: "o", open: false, hard: false }; // milyon

function endingOf(digits: string): Ending {
  const d = digits.replace(/^0+/, "");
  if (!d) return { v: "ı", open: true, hard: false }; // sıfır → "0'ı"
  const n = d.length;
  const last = d[n - 1]!;
  if (last !== "0") return UNITS[last]!;
  const ten = d[n - 2];
  if (ten && ten !== "0") return TENS[ten]!;
  if (/[1-9]/.test(d.slice(-3, -2))) return HUNDRED;
  if (/[1-9]/.test(d.slice(-6, -3))) return THOUSAND;
  return MILLION;
}

const FOUR: Record<string, string> = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" };
const TWO: Record<string, string> = { a: "a", ı: "a", o: "a", u: "a", e: "e", i: "e", ö: "e", ü: "e" };

/**
 * Sayıya ek getirir; sayı GÖSTERİLDİĞİ gibi verilir ("10", "%12,5", "1.000").
 * - `"i"`  iyelik (ayın 10'u, 6'sı, %25'i)
 * - `"den"` ayrılma (%50'den, 3'ten)
 * - `"e"`  yönelme (2'ye, 10'a)
 */
export function withSuffix(shown: string | number, kind: "i" | "den" | "e"): string {
  const text = String(shown);
  const m = text.match(/(\d[\d.]*)(?:,(\d+))?\D*$/);
  const word = m ? endingOf(m[2] ?? m[1]!.replace(/\./g, "")) : endingOf("0");
  let suffix: string;
  if (kind === "i") suffix = (word.open ? "s" : "") + FOUR[word.v];
  else if (kind === "e") suffix = (word.open ? "y" : "") + TWO[word.v];
  else suffix = (word.hard ? "t" : "d") + TWO[word.v] + "n";
  return `${text}'${suffix}`;
}

// --- Adres kısaltması (slug) önizlemesi -----------------------------------------------
// Backend kuralının birebir kopyası (docs/04 §11, domain/text.py slugify): yalnız ÖNİZLEME içindir,
// kaydedilen değeri backend üretir (benzersizlik ve düzeltme `slug_adjusted` ile bildirilir).
const SLUG_MAP: Record<string, string> = { ç: "c", Ç: "c", ğ: "g", Ğ: "g", ı: "i", I: "i", İ: "i", i: "i", ö: "o", Ö: "o", ş: "s", Ş: "s", ü: "u", Ü: "u" };
export function slugPreview(name: string): string {
  const mapped = Array.from(name.trim()).map((ch) => SLUG_MAP[ch] ?? ch).join("");
  const lowered = mapped.replace(/[A-Z]/g, (c) => c.toLowerCase());
  return lowered
    .replace(/[\s\-_.]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}
