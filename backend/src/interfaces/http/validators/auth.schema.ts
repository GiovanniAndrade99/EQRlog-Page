import { z } from "zod";

/**
 * Politica de senha: minimo 10 caracteres, ao menos 1 maiuscula, 1 minuscula,
 * 1 numero e 1 caractere especial. Maximo alto (128) evita ataques de DoS
 * via strings gigantescas sendo processadas pelo bcrypt.
 */
const passwordSchema = z
  .string()
  .min(10, "A senha deve ter no minimo 10 caracteres")
  .max(128, "A senha e longa demais")
  .regex(/[a-z]/, "A senha deve conter ao menos uma letra minuscula")
  .regex(/[A-Z]/, "A senha deve conter ao menos uma letra maiuscula")
  .regex(/[0-9]/, "A senha deve conter ao menos um numero")
  .regex(/[^a-zA-Z0-9]/, "A senha deve conter ao menos um caractere especial");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(120),
  email: z.string().trim().email("E-mail invalido").max(254),
  password: passwordSchema,
  // Honeypot anti-bot: campo que nao existe pra gente de verdade (deve ficar
  // escondido via CSS no formulario real, nunca mostrado a uma pessoa) mas
  // que bots simples preenchem por preencher todo campo que encontram. Se
  // vier com valor, o controller finge sucesso sem criar nada de verdade —
  // ver AuthController.register.
  website: z.string().max(200).optional(),
  captchaToken: z.string().min(1).max(4096).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().max(254),
  password: z.string().min(1, "Senha obrigatoria").max(128),
  captchaToken: z.string().min(1).max(4096).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
