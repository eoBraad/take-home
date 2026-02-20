import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const existingAdmin = await prisma.user.findUnique({
    where: { email: 'admin@admin.com' },
  });

  if (existingAdmin) {
    console.log('Seed: admin user already exists, skipping.');
    return;
  }

  const passwordHash = await bcrypt.hash('admin123', 12);

  await prisma.user.create({
    data: {
      email: 'admin@admin.com',
      passwordHash,
    },
  });

  console.log('Seed: admin user created (admin@admin.com / admin123)');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
