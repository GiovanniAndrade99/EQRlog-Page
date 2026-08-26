import multer, { FileFilterCallback } from "multer";
import { Request } from "express";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { env } from "@shared/config/env";
import { ValidationError } from "@shared/errors/AppError";

/**
 * Middleware de upload restrito — nenhuma rota usa isso ainda (nao existe
 * endpoint de upload no backend hoje). Construido de proposito ANTES de
 * existir uma rota real, pra que a restricao ja venha pronta quando alguem
 * for implementar, por exemplo, upload de nota fiscal — em vez de "vamos
 * adicionar limite depois", que e como a maioria dos uploads inseguros
 * acontece.
 *
 * Decisoes de seguranca:
 * - memoryStorage: o arquivo nunca toca o disco do servidor por conta
 *   propria antes de validado — quem for persistir decide onde (S3/R2/etc.),
 *   nunca salvando com o nome original enviado pelo cliente.
 * - whitelist de mimetype E extensao (nao so uma das duas — um arquivo
 *   .pdf.exe renomeado tem que falhar nas duas checagens, nao so numa).
 * - tamanho e quantidade de arquivo vem do .env (UPLOAD_MAX_FILE_SIZE_MB /
 *   UPLOAD_MAX_FILES), nunca hardcoded, pra dar pra ajustar sem recompilar.
 * - nome de arquivo NUNCA e usado como veio do cliente (previne path
 *   traversal tipo "../../etc/passwd") — quem for salvar deve gerar um nome
 *   novo (ex.: randomUUID() + extensao whitelisted), nunca `file.originalname`.
 */

const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp"]);

function fileFilter(_req: Request, file: Express.Multer.File, callback: FileFilterCallback): void {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
    callback(new ValidationError(`Tipo de arquivo nao permitido: ${file.mimetype || ext || "desconhecido"}`));
    return;
  }
  callback(null, true);
}

export const restrictedUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: env.UPLOAD_MAX_FILE_SIZE_MB * 1024 * 1024,
    files: env.UPLOAD_MAX_FILES,
  },
});

/**
 * Gera um nome de arquivo seguro pra persistir (disco/S3/etc.) — nunca usar
 * `file.originalname` diretamente como nome final.
 */
export function safeFileName(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  return `${randomUUID()}${ALLOWED_EXTENSIONS.has(ext) ? ext : ""}`;
}
