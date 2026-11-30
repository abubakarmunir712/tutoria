import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { CreditsService } from '../billing/credits.service';
import { PrismaService } from '../prisma/prisma.service';
import { SignupDto } from './dto/signup.dto';
import { DeleteAccountDto, LoginDto } from './dto/login.dto';
import { PhotoStorage } from '../students/photo-storage.service';
import { normalizePhone } from './phone';

/** Bump when the Privacy Policy or Terms change in a way people must accept again. */
export const CONSENT_VERSION = '2026-11';

const SALT_ROUNDS = 12;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly credits: CreditsService,
    private readonly photos: PhotoStorage,
  ) {}

  async signup(dto: SignupDto) {
    // The DTO already validated the number; store it in international form.
    const phone = normalizePhone(dto.phone) as string;
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
    });
    if (existing) {
      throw new ConflictException('Email or phone already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName,
        email,
        phone,
        passwordHash,
        role: dto.role,
        consentAt: new Date(),
        consentVersion: CONSENT_VERSION,
        // A student is their own learner; a parent adds children afterwards.
        ...(dto.role === UserRole.STUDENT && {
          students: { create: { name: dto.fullName } },
        }),
      },
    });

    // Welcome credits. A failure here must not stop someone signing up.
    await this.credits.signupBonus(user.id).catch((e) => {
      this.logger.warn(`Could not grant welcome credits: ${String(e)}`);
    });

    return this.issueTokens(user.id);
  }

  /** Finds the account for an email or phone and checks the password, or throws. */
  private async verified(identifierRaw: string, password: string) {
    const identifier = identifierRaw.trim();
    const phone = identifier.includes('@') ? null : normalizePhone(identifier);
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier.toLowerCase() },
          ...(phone ? [{ phone }] : []),
          // numbers stored before normalisation
          { phone: identifier },
        ],
      },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return user;
  }

  async login(dto: LoginDto) {
    const user = await this.verified(dto.identifier, dto.password);
    return this.issueTokens(user.id);
  }

  /**
   * Deletes an account and everything under it: the learners, their chats, quiz answers and progress,
   * credits and sign-ins, and the profile pictures. Asks for the password so a borrowed phone cannot
   * do it. What stays: payment records (kept for the accounts, no longer linked to anyone) and usage
   * figures with no name on them.
   */
  async deleteAccount(dto: DeleteAccountDto) {
    const user = await this.verified(dto.identifier, dto.password);
    if (user.isAdmin) {
      throw new ForbiddenException(
        'Admin accounts are removed by another administrator.',
      );
    }
    const students = await this.prisma.student.findMany({
      where: { userId: user.id },
      select: { id: true },
    });
    await this.prisma.user.delete({ where: { id: user.id } });
    for (const s of students) await this.photos.remove(s.id);
    this.logger.log(`Account deleted: ${user.id}`);
    return { deleted: true };
  }

  async refresh(rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(stored.userId);
  }

  private async issueTokens(userId: string) {
    const accessToken = this.jwt.sign({ sub: userId });

    const refreshToken = crypto.randomBytes(48).toString('hex');
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });

    return { accessToken, refreshToken };
  }

  private hashToken(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
