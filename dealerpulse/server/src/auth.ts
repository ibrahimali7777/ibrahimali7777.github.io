import bcrypt from 'bcryptjs';
import { jwtVerify, SignJWT } from 'jose';
import type { FastifyReply, FastifyRequest } from 'fastify';

export interface AuthUser { userId: string; dealershipId: string; role: 'admin' | 'staff' }

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export function tokens(secret: string) {
  const key = new TextEncoder().encode(secret);
  return {
    async sign(u: AuthUser): Promise<string> {
      return new SignJWT({ d: u.dealershipId, r: u.role }).setProtectedHeader({ alg: 'HS256' }).setSubject(u.userId).setIssuedAt().setExpirationTime('7d').sign(key);
    },
    async verify(token: string): Promise<AuthUser | null> {
      try {
        const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
        if (!payload.sub || typeof payload.d !== 'string') return null;
        return { userId: payload.sub, dealershipId: payload.d, role: payload.r === 'staff' ? 'staff' : 'admin' };
      } catch {
        return null;
      }
    }
  };
}

declare module 'fastify' {
  interface FastifyRequest { user?: AuthUser }
}

export function requireAuth(verify: (t: string) => Promise<AuthUser | null>) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const h = req.headers.authorization;
    const user = h?.startsWith('Bearer ') ? await verify(h.slice(7)) : null;
    if (!user) return reply.code(401).send({ error: 'Not signed in' });
    req.user = user;
  };
}
