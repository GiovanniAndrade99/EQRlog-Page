import nodemailer, { Transporter } from "nodemailer";
import { IContactNotifier } from "@application/interfaces/IContactNotifier";
import { ContactKind, ContactMessageData } from "@domain/repositories/IContactMessageRepository";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
  to: string;
}

const KIND_LABELS: Record<ContactKind, string> = {
  QUOTE: "Pedido de cotação",
  PARTNERSHIP: "Parceria",
  QUESTION: "Dúvida",
  CAREER: "Candidatura",
};

const EXTRA_LABELS: Record<string, string> = {
  company: "Empresa",
  profile: "Perfil",
  area: "Área",
  link: "Link",
  cvFileName: "Currículo",
  phone: "Telefone / WhatsApp",
  origin: "Origem",
  destination: "Destino",
  cargoType: "Tipo de carga",
  pickupDate: "Data da coleta",
  weightKg: "Peso (kg)",
  volume: "Volume / dimensões",
};

/** Quebras de linha no assunto viram espaco (evita injecao de cabecalho). */
const oneLine = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

export function buildContactEmail(message: ContactMessageData): { subject: string; text: string } {
  const kind = KIND_LABELS[message.kind];
  const lines = [
    `Tipo: ${kind}`,
    `Nome: ${message.name}`,
    `E-mail: ${message.email}`,
    ...Object.entries(message.extra ?? {}).map(([key, value]) => `${EXTRA_LABELS[key] ?? key}: ${value}`),
    "",
    "Mensagem:",
    message.message,
    "",
    `Recebida em ${message.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · id ${message.id}`,
    "Responda este e-mail para falar direto com quem enviou.",
  ];
  return { subject: oneLine(`[EQR.log] ${kind} — ${message.name}`), text: lines.join("\n") };
}

export class SmtpContactNotifier implements IContactNotifier {
  private readonly transporter: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      // Na porta 587 (secure=false) exige STARTTLS: sem isso, um servidor ou
      // intermediario que nao ofereca TLS receberia a senha SMTP em texto puro.
      requireTLS: !config.secure,
      auth: config.user ? { user: config.user, pass: config.pass } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async notify(message: ContactMessageData): Promise<void> {
    const { subject, text } = buildContactEmail(message);
    await this.transporter.sendMail({
      from: this.config.from,
      to: this.config.to,
      replyTo: { name: oneLine(message.name), address: message.email },
      subject,
      text,
    });
  }
}

/** Usado quando o SMTP nao esta configurado: a mensagem fica so no banco. */
export class NoopContactNotifier implements IContactNotifier {
  async notify(): Promise<void> {}
}
