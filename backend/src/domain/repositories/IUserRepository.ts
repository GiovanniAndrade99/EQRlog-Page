import { User } from "@domain/entities/User";
import { Email } from "@domain/value-objects/Email";

/**
 * Porta (interface) do repositorio de usuarios. O dominio/aplicacao dependem
 * SOMENTE desta interface — a implementacao concreta (Prisma, in-memory para
 * testes, etc.) fica na camada de infraestrutura. Isso e o que torna as
 * regras de negocio testaveis sem banco de dados real.
 */
export interface IUserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: Email): Promise<User | null>;
  save(user: User): Promise<void>;
  update(user: User): Promise<void>;
}
