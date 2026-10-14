import "dotenv/config";
import { z } from "zod";

/** Trata "VAR=" (valor vazio no .env) como ausente, em vez de valor invalido. */
const emptyAsUndefined = (value: unknown) => (value === "" ? undefined : value);

const isBase64Key32 = (value: string) =>
  /^[A-Za-z0-9+/]{43}=$/.test(value) && Buffer.from(value, "base64").length === 32;

/**
 * Validacao estrita das variaveis de ambiente na inicializacao.
 * Se algo obrigatorio estiver ausente ou invalido, o processo falha
 * imediatamente (fail-fast) em vez de subir um servidor mal configurado.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  SERVICE_NAME: z.string().default("eqrlog-backend"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL e obrigatorio"),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET deve ter pelo menos 32 caracteres"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET deve ter pelo menos 32 caracteres"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  JWT_ISSUER: z.string().default("eqrlog"),
  JWT_AUDIENCE: z.string().default("eqrlog-clients"),

  REFRESH_COOKIE_NAME: z.string().default("eqrlog_rt"),
  COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("lax"),
  COOKIE_DOMAIN: z.string().optional().default(""),

  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  CORS_ORIGINS: z.string().default(""),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(8),
  LOGIN_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  // Limite separado do de login: /register precisa aguentar uma onda de
  // cadastros legitimos vindos do mesmo IP (rede de empresa, campus,
  // operadora com CGNAT) sem ficar tao apertado quanto o anti-brute-force
  // de senha. Ainda bloqueia abuso automatizado.
  REGISTER_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  REGISTER_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(60),
  CONTACT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  CONTACT_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(60),
  GLOBAL_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  GLOBAL_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  RECAPTCHA_SECRET_KEY: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  RECAPTCHA_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.5),
  RECAPTCHA_ALLOWED_HOSTNAMES: z.string().default(""),
  // Quantos proxies na frente da API sao confiaveis pra ler o IP real do
  // X-Forwarded-For. Padrao 0 (nao confia): se a API ficar exposta direto e
  // confiar nesse header, qualquer cliente forja um IP novo por requisicao e
  // escapa de todo rate limit (inclusive o anti-brute-force do login). Em
  // producao e obrigatorio declarar — ver superRefine abaixo.
  TRUST_PROXY_HOPS: z.preprocess(emptyAsUndefined, z.coerce.number().int().min(0).max(10).optional()),

  // Token exigido (Authorization: Bearer ...) pra ler /health/metrics.
  // Sem ele, a rota de metricas fica desligada (404).
  METRICS_TOKEN: z.preprocess(
    emptyAsUndefined,
    z.string().min(32, "METRICS_TOKEN deve ter pelo menos 32 caracteres").optional(),
  ),

  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  LOG_FORMAT: z.enum(["json", "pretty"]).default("json"),

  // Criptografia de dados pessoais (nome/e-mail) na tabela users — ver
  // infrastructure/security/FieldEncryption.ts. Duas chaves de 32 bytes em
  // base64, obrigatoriamente diferentes: uma cifra (AES-256-GCM), a outra
  // so gera o indice cego do e-mail (HMAC-SHA256) pra busca no login.
  // Perder DATA_ENCRYPTION_KEY = perder nome/e-mail de todos os usuarios.
  DATA_ENCRYPTION_KEY: z.string().refine((v) => isBase64Key32(v), "DATA_ENCRYPTION_KEY deve ser 32 bytes em base64"),
  BLIND_INDEX_KEY: z.string().refine((v) => isBase64Key32(v), "BLIND_INDEX_KEY deve ser 32 bytes em base64"),

  // Aviso por e-mail de cada mensagem enviada pelo site (cotacao, parceria,
  // duvida, candidatura). Sem SMTP_HOST o aviso fica desligado e as mensagens
  // ficam so no banco (leitura via `npm run contact:list`).
  SMTP_HOST: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.preprocess((v) => v === "true" || v === "1", z.boolean()).default(false),
  SMTP_USER: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  SMTP_PASS: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  CONTACT_NOTIFY_TO: z.string().email().default("comercial@eqrlog.com.br"),
  CONTACT_NOTIFY_FROM: z.preprocess(emptyAsUndefined, z.string().min(3).optional()),

  // Retencao (LGPD, minimizacao): sessoes com IP/navegador sao apagadas
  // esse numero de dias depois de expirarem. 0 = apaga assim que expira.
  SESSION_RETENTION_DAYS: z.coerce.number().int().min(0).max(365).default(7),
}).superRefine((data, ctx) => {
  if (data.DATA_ENCRYPTION_KEY === data.BLIND_INDEX_KEY) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["BLIND_INDEX_KEY"],
      message: "BLIND_INDEX_KEY deve ser diferente de DATA_ENCRYPTION_KEY (nunca reusar chave entre finalidades)",
    });
  }

  // Protege o cookie de refresh token contra um erro de configuracao em
  // producao: "lax" ainda deixa o cookie ir em navegacao top-level vinda de
  // outro site (ex.: clicar num link), o que "strict" bloqueia por completo.
  // Isso e fail-fast de proposito — mesma filosofia do resto deste arquivo:
  // falhar no boot e melhor que subir com uma protecao mais fraca do que
  // deveria sem ninguem perceber.
  if (data.NODE_ENV === "production" && data.COOKIE_SAME_SITE !== "strict") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["COOKIE_SAME_SITE"],
      message: 'Em producao, COOKIE_SAME_SITE deve ser "strict" (esta como "' + data.COOKIE_SAME_SITE + '")',
    });
  }
  // Errar pra qualquer lado em producao e ruim: confiar em hops demais abre
  // bypass de rate limit; confiar de menos (atras de um proxy) faz todo
  // cliente "ter" o IP do proxy e um rate limit derrubar todo mundo junto.
  // Por isso nao existe default silencioso aqui — quem faz o deploy decide.
  if (data.NODE_ENV === "production" && data.TRUST_PROXY_HOPS === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["TRUST_PROXY_HOPS"],
      message: "Em producao, TRUST_PROXY_HOPS deve ser definido explicitamente (0 = API exposta direto, 1 = atras de um proxy/load balancer, etc.)",
    });
  }

  if (data.NODE_ENV === "production" && !data.RECAPTCHA_SECRET_KEY) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["RECAPTCHA_SECRET_KEY"],
      message: "RECAPTCHA_SECRET_KEY e obrigatoria em producao",
    });
  }
  if (data.NODE_ENV === "production" && !data.RECAPTCHA_ALLOWED_HOSTNAMES.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["RECAPTCHA_ALLOWED_HOSTNAMES"],
      message: "RECAPTCHA_ALLOWED_HOSTNAMES deve listar os dominios autorizados em producao",
    });
  }

  // Sem sslmode, o Prisma conecta sem TLS: senha do banco e dados trafegam em
  // texto puro ate um Postgres gerenciado. Mesma logica do TRUST_PROXY_HOPS:
  // sem default silencioso — "sslmode=require" (ou verify-full) na nuvem;
  // "sslmode=disable" so se o banco estiver na mesma rede privada, e escrito
  // de proposito.
  if (data.NODE_ENV === "production" && !/[?&]sslmode=/.test(data.DATABASE_URL)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["DATABASE_URL"],
      message: "Em producao, DATABASE_URL deve definir sslmode explicitamente (ex.: sslmode=require para banco gerenciado)",
    });
  }
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Nao usamos o logger estruturado aqui pois ele proprio depende do env.
    // Este e o unico ponto do sistema onde escrevemos direto no console.
    console.error("[FATAL] Variaveis de ambiente invalidas:");
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }
  return parsed.data;
}

const rawEnv = loadEnv();

export const env = {
  ...rawEnv,
  isProduction: rawEnv.NODE_ENV === "production",
  isDevelopment: rawEnv.NODE_ENV === "development",
  trustProxyHops: rawEnv.TRUST_PROXY_HOPS ?? 0,
  corsOrigins: rawEnv.CORS_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean),
  recaptchaAllowedHostnames: rawEnv.RECAPTCHA_ALLOWED_HOSTNAMES.split(",").map((host) => host.trim().toLowerCase()).filter(Boolean),
};

export type Env = typeof env;
