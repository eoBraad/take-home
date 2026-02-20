import bcrypt from 'bcryptjs';
import { prisma } from '../../lib/prisma.js';
import { LoginInput } from './auth.schemas.js';

export async function authenticateUser(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    return null;
  }

  const isValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isValid) {
    return null;
  }

  return { id: user.id, email: user.email };
}
