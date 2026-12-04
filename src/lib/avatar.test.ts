import { describe, expect, it } from "vitest";
import { avatarAindaValido, origemDoAvatar } from "./avatar";

describe("avatarAindaValido", () => {
  const agora = 1_800_000_000_000; // ms
  it("aceita URL sem prazo", () => {
    expect(avatarAindaValido("https://cdn.exemplo.com/foto.jpg", agora)).toBe(true);
  });
  it("aceita URL cujo prazo ainda não venceu", () => {
    const oe = (agora / 1000 + 3600).toString(16);
    expect(avatarAindaValido(`https://pps.whatsapp.net/v/x.jpg?ccb=1&oe=${oe}`, agora)).toBe(true);
  });
  it("recusa URL vencida", () => {
    const oe = (agora / 1000 - 60).toString(16);
    expect(avatarAindaValido(`https://pps.whatsapp.net/v/x.jpg?oe=${oe}`, agora)).toBe(false);
  });
  it("recusa vazio e URL inválida", () => {
    expect(avatarAindaValido(null, agora)).toBe(false);
    expect(avatarAindaValido("isto não é url", agora)).toBe(false);
  });
});

describe("origemDoAvatar", () => {
  it("caminho no bucket é o que o perfil guarda hoje", () => {
    expect(origemDoAvatar("abc-123/avatar.png")).toEqual({ tipo: "bucket", caminho: "abc-123/avatar.png" });
    expect(origemDoAvatar("/abc-123/avatar.png")).toEqual({ tipo: "bucket", caminho: "abc-123/avatar.png" });
  });
  it("URL pública de antes vira o caminho, sem o cache-busting", () => {
    expect(origemDoAvatar("https://x.supabase.co/storage/v1/object/public/avatars/abc-123/avatar.jpg?t=1700000"))
      .toEqual({ tipo: "bucket", caminho: "abc-123/avatar.jpg" });
  });
  it("foto do WhatsApp e data URL passam direto", () => {
    expect(origemDoAvatar("https://pps.whatsapp.net/v/x.jpg?oe=1")).toEqual({ tipo: "externa", url: "https://pps.whatsapp.net/v/x.jpg?oe=1" });
    expect(origemDoAvatar("data:image/png;base64,AAAA")).toEqual({ tipo: "externa", url: "data:image/png;base64,AAAA" });
  });
  it("vazio é nada", () => {
    expect(origemDoAvatar(null)).toBeNull();
    expect(origemDoAvatar("  ")).toBeNull();
  });
});
