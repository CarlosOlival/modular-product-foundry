// Leitura tolerante dos dados de uma pessoa vindos de outra solução: cada uma
// nomeia os campos do seu jeito (TypeFlow manda `nome_empresa`, InstaReply
// identifica por `instagram_user`, AssinaAí pela lista `signers`).
// Usado pelo webhook de entrada; testado em entradaPessoa_test.ts.

export type Dados = Record<string, unknown>;

/** UUID completo (8-4-4-4-12). Uma string de hífens passava na regex antiga e virava 500 no banco. */
export const UUID_VALIDO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Chave de custom_fields onde o usuário do Instagram fica guardado. */
export const CAMPO_INSTAGRAM = "instagram";

/** Regra do Instagram: 1 a 30 caracteres entre letras, números, ponto e sublinhado. */
const USUARIO_INSTAGRAM = /^[a-z0-9._]{1,30}$/;

export function texto(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
}

export function primeiro(obj: Dados | null | undefined, ...chaves: string[]): unknown {
  if (!obj) return undefined;
  for (const c of chaves) {
    if (obj[c] !== undefined && obj[c] !== null && obj[c] !== "") return obj[c];
  }
  return undefined;
}

/** Bloco de quem é o contato: data.contact, data.lead, data.cliente... ou o próprio data. */
export function blocoPessoa(dados: Dados): Dados {
  const aninhado = primeiro(dados, "contact", "lead", "cliente", "customer", "client", "signer", "patient", "paciente", "person");
  if (aninhado && typeof aninhado === "object" && !Array.isArray(aninhado)) return aninhado as Dados;
  const assinantes = dados.signers;
  if (Array.isArray(assinantes) && assinantes[0] && typeof assinantes[0] === "object") return assinantes[0] as Dados;
  return dados;
}

/** Só dígitos; celular/fixo brasileiro sem DDI ganha o 55. */
export function normalizarTelefone(v: unknown): string | null {
  const digitos = String(v ?? "").replace(/\D/g, "");
  if (digitos.length < 8) return null;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
}

/** Usuário do Instagram em minúsculas, sem "@" nem o endereço do perfil. */
export function normalizarInstagram(v: unknown): string | null {
  const bruto = texto(v);
  if (!bruto) return null;
  const usuario = bruto
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
    .split(/[/?#]/)[0]
    .replace(/^@+/, "")
    .trim()
    .toLowerCase();
  return USUARIO_INSTAGRAM.test(usuario) ? usuario : null;
}

export interface Pessoa {
  email: string | null;
  telefone: string | null;
  instagram: string | null;
  primeiroNome: string | null;
  sobrenome: string | null;
  empresa: string | null;
  tags: string[];
  origem: string | null;
  camposExtras: Dados | null;
}

export function lerPessoa(dados: Dados): Pessoa {
  const p = blocoPessoa(dados);
  const nomeCompleto = texto(primeiro(p, "name", "nome", "full_name", "fullName", "nome_completo"));
  let primeiroNome = texto(primeiro(p, "first_name", "firstName", "primeiro_nome"));
  let sobrenome = texto(primeiro(p, "last_name", "lastName", "sobrenome"));
  if (!primeiroNome && nomeCompleto) {
    const [a, ...resto] = nomeCompleto.split(/\s+/);
    primeiroNome = a;
    sobrenome = sobrenome ?? (resto.join(" ") || null);
  }
  const empresaBruta = primeiro(p, "company", "empresa", "company_name", "empresa_nome", "nome_empresa")
    ?? primeiro(dados, "company", "empresa", "nome_empresa");
  const empresa = empresaBruta && typeof empresaBruta === "object"
    ? texto((empresaBruta as Dados).name ?? (empresaBruta as Dados).nome)
    : texto(empresaBruta);
  const tagsBrutas = primeiro(p, "tags", "etiquetas") ?? primeiro(dados, "tags");
  const instagram = normalizarInstagram(
    primeiro(p, "instagram_user", "instagram_username", "instagram", "ig_username", "ig_user")
      ?? primeiro(dados, "instagram_user", "instagram_username"),
  );
  const extrasBrutos = primeiro(p, "custom_fields", "campos_extras");
  const extras = extrasBrutos && typeof extrasBrutos === "object" && !Array.isArray(extrasBrutos) ? extrasBrutos as Dados : null;
  return {
    email: texto(primeiro(p, "email", "e_mail", "email_cliente", "cliente_email", "mail"))?.toLowerCase() ?? null,
    telefone: normalizarTelefone(primeiro(p, "whatsapp", "phone", "telefone", "celular", "mobile", "phone_number", "phoneNumber", "whatsapp_phone")),
    instagram,
    primeiroNome,
    sobrenome,
    empresa,
    tags: Array.isArray(tagsBrutas) ? tagsBrutas.map((t) => texto(typeof t === "object" ? (t as Dados).name : t)).filter(Boolean) as string[] : [],
    origem: texto(primeiro(p, "source", "origem", "utm_source") ?? primeiro(dados, "source", "origem")),
    // O Instagram vai junto dos campos extras: é por custom_fields.instagram que o contato é reencontrado.
    camposExtras: instagram ? { ...(extras ?? {}), [CAMPO_INSTAGRAM]: instagram } : extras,
  };
}

/** Como a pessoa aparece quando não veio nome: e-mail, telefone ou @instagram. */
export function rotuloDaPessoa(pessoa: Pessoa): string | null {
  return pessoa.primeiroNome ?? pessoa.email ?? pessoa.telefone ?? (pessoa.instagram ? `@${pessoa.instagram}` : null);
}
