import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TrackedUser {
  id: number;
  username?: string;
  firstName: string;
  lastName?: string;
  lastSeenAt: Date;
  quizCount: number;
}

/** In-memory starter implementation; replace with a persistent repository for production. */
@Injectable()
export class UsageService {
  private readonly counts = new Map<string, number>();
  private readonly users = new Map<number, TrackedUser>();
  private readonly freeLimit: number;

  constructor(config: ConfigService) {
    this.freeLimit = Math.max(0, Number(config.get('FREE_QUIZZES_PER_USER') ?? 1));
  }

  canCreate(identity: string): boolean {
    return (this.counts.get(identity) ?? 0) < this.freeLimit;
  }

  remaining(identity: string): number {
    return Math.max(0, this.freeLimit - (this.counts.get(identity) ?? 0));
  }

  trackUser(user: { id: number; username?: string; first_name: string; last_name?: string }): void {
    const previous = this.users.get(user.id);
    this.users.set(user.id, {
      id: user.id,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
      lastSeenAt: new Date(),
      quizCount: previous?.quizCount ?? 0,
    });
  }

  recordCreated(identity: string): void {
    this.counts.set(identity, (this.counts.get(identity) ?? 0) + 1);
    const userId = identity.startsWith('user:') ? Number(identity.slice(5)) : NaN;
    const user = this.users.get(userId);
    if (user) user.quizCount += 1;
  }

  listUsers(): TrackedUser[] {
    return [...this.users.values()].sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime());
  }
}
