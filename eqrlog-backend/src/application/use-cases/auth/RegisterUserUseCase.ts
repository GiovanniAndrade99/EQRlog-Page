import { randomUUID } from "node:crypto";
import { User, Role } from "@domain/entities/User";
import { Email } from "@domain/value-objects/Email";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { IHasher } from "@application/interfaces/IHasher";
import { UserAlreadyExistsError } from "@domain/errors/DomainErrors";
import { logger } from "@shared/logging/logger";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
  /** Papel solicitado. Cadastro publico so pode resultar em USER — a rota valida isso. */
  role: Role;
}

export class RegisterUserUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly hasher: IHasher,
  ) {}

  async execute(input: RegisterUserInput): Promise<ReturnType<User["toPublic"]>> {
    const email = Email.create(input.email);

    const existing = await this.userRepository.findByEmail(email);
    if (existing) {
      // Nao revela que o e-mail ja existe alem do necessario (mitiga enumeracao),
      // mas ainda registramos no log de auditoria interno.
      logger.audit("register.duplicate_email_attempt", { email: email.toString() });
      throw new UserAlreadyExistsError();
    }

    const passwordHash = await this.hasher.hash(input.password);
    const now = new Date();

    const user = User.create({
      id: randomUUID(),
      name: input.name.trim(),
      email,
      passwordHash,
      role: input.role,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await this.userRepository.save(user);
    logger.audit("register.success", { userId: user.id, role: user.role });

    return user.toPublic();
  }
}
