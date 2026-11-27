import { Injectable } from '@nestjs/common';

@Injectable()
export class TokenRevocationService {
  private readonly revokedTokens = new Map<string, number>();

  revoke(jti: string, expiresAtMs?: number): void {
    this.cleanupExpired();
    const fallbackExpiry = Date.now() + 24 * 60 * 60 * 1000;
    this.revokedTokens.set(jti, expiresAtMs ?? fallbackExpiry);
  }

  isRevoked(jti?: string): boolean {
    if (!jti) {
      return false;
    }
    this.cleanupExpired();
    const expiry = this.revokedTokens.get(jti);
    return expiry !== undefined && expiry > Date.now();
  }

  private cleanupExpired(): void {
    const now = Date.now();
    for (const [key, exp] of this.revokedTokens.entries()) {
      if (exp <= now) {
        this.revokedTokens.delete(key);
      }
    }
  }
}
