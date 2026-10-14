import { z } from "zod";

const short = (max: number) => z.string().trim().max(max).optional();

export const contactSchema = z.object({
  kind: z.enum(["PARTNERSHIP", "QUESTION", "CAREER", "QUOTE"]),
  name: z.string().trim().min(2, "Nome muito curto").max(120),
  email: z.string().trim().email("E-mail invalido").max(254),
  message: z.string().trim().min(5, "Mensagem muito curta").max(4000),
  // LGPD: sem consentimento explicito, nada e gravado.
  consent: z.literal(true, { errorMap: () => ({ message: "E necessario aceitar a Politica de Privacidade" }) }),
  // Campos especificos de cada formulario (todos opcionais, tamanho limitado).
  extra: z
    .object({
      company: short(200),
      profile: short(100),
      area: short(100),
      link: short(300),
      cvFileName: short(200),
      // cotacao de frete
      phone: short(40),
      origin: short(150),
      destination: short(150),
      cargoType: short(100),
      pickupDate: short(20),
      weightKg: short(30),
      volume: short(200),
    })
    .strict()
    .optional(),
  // Honeypot (campo escondido que so bot preenche) e token do reCAPTCHA.
  website: z.string().max(200).optional(),
  captchaToken: z.string().min(1).max(4096).optional(),
});

export type ContactInput = z.infer<typeof contactSchema>;
