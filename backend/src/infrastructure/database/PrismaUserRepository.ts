import { PrismaClient, User as PrismaUser } from "@prisma/client";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { User } from "@domain/entities/User";
import { Email } from "@domain/value-objects/Email";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";

// Contexto (AAD) de cada campo cifrado: amarra o valor a coluna E a linha.
export const nameContext = (userId: string) => `users.name:${userId}`;
export const emailContext = (userId: string) => `users.email:${userId}`;

/**
 * Nome e e-mail sao cifrados aqui, na borda com o banco — o dominio nao
 * sabe que existe criptografia. Busca por e-mail usa o indice cego
 * (emailHash), ja que o texto cifrado muda a cada gravacao.
 */
export class PrismaUserRepository implements IUserRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly crypto: FieldEncryption,
  ) {}

  private toDomain(record: PrismaUser): User {
    return User.reconstitute({
      id: record.id,
      name: this.crypto.decrypt(record.nameEncrypted, nameContext(record.id)),
      email: Email.create(this.crypto.decrypt(record.emailEncrypted, emailContext(record.id))),
      passwordHash: record.passwordHash,
      role: record.role,
      isActive: record.isActive,
      failedLoginAttempts: record.failedLoginAttempts,
      failedLoginWindowStart: record.failedLoginWindowStart,
      lockedUntil: record.lockedUntil,
      lastLoginAt: record.lastLoginAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  async findById(id: string): Promise<User | null> {
    const record = await this.prisma.user.findUnique({ where: { id } });
    return record ? this.toDomain(record) : null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    // Email.create ja normalizou (trim + minusculas) — o indice cego depende disso.
    const record = await this.prisma.user.findUnique({ where: { emailHash: this.crypto.blindIndex(email.toString()) } });
    return record ? this.toDomain(record) : null;
  }

  async save(user: User): Promise<void> {
    const p = user.toPersistence();
    await this.prisma.user.create({
      data: {
        id: p.id,
        nameEncrypted: this.crypto.encrypt(p.name, nameContext(p.id)),
        emailEncrypted: this.crypto.encrypt(p.email.toString(), emailContext(p.id)),
        emailHash: this.crypto.blindIndex(p.email.toString()),
        passwordHash: p.passwordHash,
        role: p.role,
        isActive: p.isActive,
        failedLoginAttempts: p.failedLoginAttempts,
        failedLoginWindowStart: p.failedLoginWindowStart,
        lockedUntil: p.lockedUntil,
        lastLoginAt: p.lastLoginAt,
      },
    });
  }

  async update(user: User): Promise<void> {
    const p = user.toPersistence();
    await this.prisma.user.update({
      where: { id: p.id },
      data: {
        nameEncrypted: this.crypto.encrypt(p.name, nameContext(p.id)),
        passwordHash: p.passwordHash,
        role: p.role,
        isActive: p.isActive,
        failedLoginAttempts: p.failedLoginAttempts,
        failedLoginWindowStart: p.failedLoginWindowStart,
        lockedUntil: p.lockedUntil,
        lastLoginAt: p.lastLoginAt,
      },
    });
  }
}
