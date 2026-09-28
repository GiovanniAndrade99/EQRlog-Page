import { PrismaClient, User as PrismaUser } from "@prisma/client";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { User } from "@domain/entities/User";
import { Email } from "@domain/value-objects/Email";

function toDomain(record: PrismaUser): User {
  return User.reconstitute({
    id: record.id,
    name: record.name,
    email: Email.create(record.email),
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

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<User | null> {
    const record = await this.prisma.user.findUnique({ where: { id } });
    return record ? toDomain(record) : null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    const record = await this.prisma.user.findUnique({ where: { email: email.toString() } });
    return record ? toDomain(record) : null;
  }

  async save(user: User): Promise<void> {
    const p = user.toPersistence();
    await this.prisma.user.create({
      data: {
        id: p.id,
        name: p.name,
        email: p.email.toString(),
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
        name: p.name,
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
