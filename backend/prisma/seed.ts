import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { senhaDeSeed } from '../src/config/senha-seed';

const prisma = new PrismaClient();

const gestores = [
  {
    name: 'Gestor Teste 1',
    email: 'gestor1.teste@soscidade.com'
  },
  {
    name: 'Gestor Teste 2',
    email: 'gestor2.teste@soscidade.com'
  }
];

async function main() {
  const password = await bcrypt.hash(senhaDeSeed('SEED_GESTOR_SENHA', 'Teste@123'), 10);

  for (const gestor of gestores) {

    await prisma.user.upsert({
      where: { email: gestor.email },
      update: {
        name: gestor.name,
        password,
        role: 'GESTOR'
      },
      create: {
        name: gestor.name,
        email: gestor.email,
        password,
        role: 'GESTOR'
      }
    });
  }
}

main()
  .catch((error) => {
    console.error('Erro ao criar usuários gestores de teste:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });