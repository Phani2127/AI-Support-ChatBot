import { prismaAuthRepository, type AuthRepository } from "./auth.repository.js";
import { createAuthService, type AuthService } from "./auth.service.js";
import { smtpMailer, type Mailer } from "./mailer.js";

// Single wiring point for the auth module. Tests swap the repository/mailer through
// configureAuth(); everything else reads from here at request time.
let repository: AuthRepository = prismaAuthRepository;
let service: AuthService = createAuthService({
  repo: repository,
  mailer: smtpMailer,
});

export function configureAuth(deps: { repo: AuthRepository; mailer?: Mailer }) {
  repository = deps.repo;
  service = createAuthService({
    repo: deps.repo,
    mailer: deps.mailer ?? smtpMailer,
  });
}

export const getAuthRepository = () => repository;
export const getAuthService = () => service;
