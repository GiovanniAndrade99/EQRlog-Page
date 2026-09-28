import bcrypt from "bcrypt";
import { IHasher } from "@application/interfaces/IHasher";

export class BcryptHasher implements IHasher {
  constructor(private readonly saltRounds: number) {}

  async hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.saltRounds);
  }

  async compare(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}
