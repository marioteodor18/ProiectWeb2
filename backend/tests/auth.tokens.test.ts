import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { requireRole, signAuthToken, AuthUser } from '../src/middleware/auth.js';
import { Role } from '@prisma/client';

describe('Auth Middleware & JWT Token Rules', () => {
  const dummyUser: AuthUser = {
    id: 'user-uuid-1234',
    email: 'mario@poianaavrigului.ro',
    name: 'Mario Roman',
    role: Role.OWNER,
    locationId: 'loc-poiana-001',
  };

  it('signAuthToken generează un token JWT valid ce conține sub, role și locationId', () => {
    const token = signAuthToken(dummyUser);
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);

    const decoded = jwt.decode(token) as { sub: string; role: string; locationId: string };
    expect(decoded.sub).toBe(dummyUser.id);
    expect(decoded.role).toBe(Role.OWNER);
    expect(decoded.locationId).toBe(dummyUser.locationId);
  });

  it('requireRole permite accesul dacă utilizatorul are rolul specificat', () => {
    const middleware = requireRole(Role.OWNER, Role.MANAGER);
    let nextCalled = false;
    let nextError: unknown = null;

    const mockReq = { user: dummyUser } as any;
    const mockRes = {} as any;
    const mockNext = (err?: any) => {
      nextCalled = true;
      nextError = err;
    };

    middleware(mockReq, mockRes, mockNext);

    expect(nextCalled).toBe(true);
    expect(nextError).toBeUndefined();
  });

  it('requireRole blochează cu 403 Forbidden dacă rolul este insuficient', () => {
    const middleware = requireRole(Role.MANAGER);
    const guestUser: AuthUser = {
      ...dummyUser,
      role: Role.GUEST,
    };

    let nextError: any = null;
    const mockReq = { user: guestUser } as any;
    const mockRes = {} as any;
    const mockNext = (err?: any) => {
      nextError = err;
    };

    middleware(mockReq, mockRes, mockNext);

    expect(nextError).toBeDefined();
    expect(nextError.statusCode).toBe(403);
    expect(nextError.message).toContain('Nu ai permisiunea necesară');
  });

  it('requireRole blochează cu 401 Unauthorized dacă request-ul nu are user atașat', () => {
    const middleware = requireRole(Role.STAFF);
    let nextError: any = null;
    const mockReq = {} as any;
    const mockRes = {} as any;
    const mockNext = (err?: any) => {
      nextError = err;
    };

    middleware(mockReq, mockRes, mockNext);

    expect(nextError).toBeDefined();
    expect(nextError.statusCode).toBe(401);
    expect(nextError.message).toContain('Autentificare necesară');
  });
});
