export type ContactKind = "PARTNERSHIP" | "QUESTION" | "CAREER" | "QUOTE";

export interface ContactMessageData {
  id: string;
  kind: ContactKind;
  name: string;
  email: string;
  message: string;
  extra: Record<string, string> | null;
  consentAt: Date;
  createdAt: Date;
}

export interface IContactMessageRepository {
  save(data: ContactMessageData): Promise<void>;
  list(limit: number): Promise<ContactMessageData[]>;
}
