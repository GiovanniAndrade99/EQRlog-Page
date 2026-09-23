import "dotenv/config";
import { z } from "zod";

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

  // Chave usada por FieldCipher (src/infrastructure/security/FieldCipher.ts)
  // pra criptografar qualquer campo sensivel que venha a existir no futuro
  // (ex.: dado de documento, numero de conta). Nenhuma coluna usa isso ainda —
  // e infraestrutura pronta, nao um campo em uso hoje. 64 chars hex = 32 bytes,
  // gere com: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  FIELD_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, "FIELD_ENCRYPTION_KEY deve ser uma string hex de 64 caracteres (32 bytes)")
    .optional(),

  // Limites do middleware de upload (src/interfaces/http/middlewares/upload.middleware.ts).
  // Nenhuma rota usa isso ainda — infraestrutura pronta pra quando um endpoint
  // de upload (ex.: nota fiscal) for implementado de verdade.
  UPLOAD_MAX_FILE_SIZE_MB: z.coerce.number().int().positive().max(50).default(5),
  UPLOAD_MAX_FILES: z.coerce.number().int().positive().max(10).default(3),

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
  GLOBAL_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  GLOBAL_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),

  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  LOG_FORMAT: z.enum(["json", "pretty"]).default("json"),
}).superRefine((data, ctx) => {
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
  isTest: rawEnv.NODE_ENV === "test",
  corsOrigins: rawEnv.CORS_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean),
};

export type Env = typeof env;
