import { ContactMessageData } from "@domain/repositories/IContactMessageRepository";

/** Avisa a equipe comercial que chegou uma mensagem nova pelo site. */
export interface IContactNotifier {
  notify(message: ContactMessageData): Promise<void>;
}
