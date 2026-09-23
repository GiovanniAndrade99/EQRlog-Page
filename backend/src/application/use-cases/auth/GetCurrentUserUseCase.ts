import { IUserRepository } from "@domain/repositories/IUserRepository";
import { User } from "@domain/entities/User";
import { UserNotFoundError } from "@domain/errors/DomainErrors";

/**
 * Busca o perfil completo e atualizado do usuario autenticado. O access
 * token (JWT) carrega so o essencial (sub/role/email) para permanecer
 * pequeno — nome, status da conta etc. sempre vem "fresco" do banco aqui,
 * em vez de arriscar dados desatualizados embutidos no token.
 */
export class GetCurrentUserUseCase {
  constructor(private readonly userRepository: IUserRepository) {}

  async execute(userId: string): Promise<ReturnType<User["toPublic"]>> {
    const user = await this.userRepository.findById(userId);
    if (!user) throw new UserNotFoundError();
    return user.toPublic();
  }
}
