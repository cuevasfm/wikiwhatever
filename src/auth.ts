import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { upsertUser, getUserByEmail, getUserPermissions, setUserRole } from '@/lib/db';

export const SUPER_ADMIN = (process.env.ADMIN_EMAIL ?? 'cuevasfm@gmail.com').toLowerCase();

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Contraseña', type: 'password' },
      },
      async authorize(credentials) {
        const email = (credentials?.email as string ?? '').toLowerCase().trim();
        const password = credentials?.password as string ?? '';

        if (email !== SUPER_ADMIN) return null;

        const hash = process.env.ADMIN_PASSWORD_HASH;
        if (!hash) return null;

        const valid = await bcrypt.compare(password, hash);
        if (!valid) return null;

        const record = upsertUser(email, 'Admin');
        if (record.role !== 'admin') setUserRole(email, 'admin');

        return { id: email, email, name: 'Admin' };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.email) token.email = user.email;
      if (token.email) {
        const dbUser = getUserByEmail(token.email as string);
        token.role = dbUser?.role ?? 'admin';
        token.permissions = getUserPermissions(token.email as string);
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.role = token.role ?? 'admin';
      session.user.permissions = token.permissions ?? [];
      return session;
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
});
