import { formatDate, formatIban, withSuffix, slugPreview, formatMoney, formatMonth, parseMoneyInput, trUpper } from "./format";

describe("formatMoney", () => {
  it("metin tutarı tr-TR biçiminde gösterir", () => {
    expect(formatMoney("1234.5")).toBe("1.234,50 ₺");
    expect(formatMoney("-0.10")).toBe("-0,10 ₺");
    expect(formatMoney(null)).toBe("—");
  });
});

describe("parseMoneyInput", () => {
  it.each([
    ["1.234,56", "1234.56"],
    ["1234,5", "1234.50"],
    ["1234.56", "1234.56"],
    ["1.234", "1234.00"],
    [" 250 ₺ ", "250.00"],
  ])("%s → %s", (raw, out) => expect(parseMoneyInput(raw)).toBe(out));

  it.each(["", "abc", "1,234,5", "12.345,678"])("%s geçersiz", (raw) => expect(parseMoneyInput(raw)).toBeNull());
});

describe("tarih", () => {
  it("ISO tarihi gün kaymadan gösterir", () => {
    expect(formatDate("2026-06-15")).toBe("15.06.2026");
    expect(formatMonth("2026-06-01")).toBe("Haziran 2026");
  });
});

it("Türkçe büyük harf: i → İ", () => {
  expect(trUpper("işçi")).toBe("İŞÇİ");
});

it("IBAN dörtlü gruplanır", () => {
  expect(formatIban("tr330006100519786457841326")).toBe("TR33 0006 1005 1978 6457 8413 26");
});

describe("withSuffix", () => {
  it.each([
    ["1", "1'i"], ["2", "2'si"], ["3", "3'ü"], ["4", "4'ü"], ["5", "5'i"], ["6", "6'sı"],
    ["7", "7'si"], ["8", "8'i"], ["9", "9'u"], ["10", "10'u"], ["20", "20'si"], ["30", "30'u"],
    ["40", "40'ı"], ["50", "50'si"], ["60", "60'ı"], ["70", "70'i"], ["80", "80'i"], ["90", "90'ı"],
    ["100", "100'ü"], ["1.000", "1.000'i"], ["28", "28'i"], ["%12,5", "%12,5'i"], ["%25", "%25'i"],
  ])("iyelik %s → %s", (n, out) => expect(withSuffix(n, "i")).toBe(out));

  it.each([
    ["%50", "%50'den"], ["3", "3'ten"], ["10", "10'dan"], ["40", "40'tan"], ["60", "60'tan"], ["6", "6'dan"],
  ])("ayrılma %s → %s", (n, out) => expect(withSuffix(n, "den")).toBe(out));

  it.each([
    ["2", "2'ye"], ["10", "10'a"], ["6", "6'ya"], ["5", "5'e"],
  ])("yönelme %s → %s", (n, out) => expect(withSuffix(n, "e")).toBe(out));
});

describe("slugPreview", () => {
  it.each([
    ["Aksu Konakları", "aksu-konaklari"],
    ["  İstanbul Çağdaş Şehir ", "istanbul-cagdas-sehir"],
    ["TEST-Claude Lale Evleri", "test-claude-lale-evleri"],
    ["A.B_C  D", "a-b-c-d"],
    ["Gül & Ömür (Blok)", "gul-omur-blok"],
  ])("%s → %s", (n, out) => expect(slugPreview(n)).toBe(out));
});
