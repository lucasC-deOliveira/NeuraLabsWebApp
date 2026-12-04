import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PrismaService } from '../../../../prisma/prisma.service';
import { PrismaConnectedConceptsQuery } from '../../../curriculum/infrastructure/persistence/prisma-connected-concepts.query';
import { PrismaProvaRepository } from './prisma-prova.repository';

const prisma = new PrismaService();
const repository = new PrismaProvaRepository(prisma, new PrismaConnectedConceptsQuery(prisma));
const email = `exam-deletion-${randomUUID()}@test.example`;

beforeAll(async () => prisma.$connect());
afterAll(async () => {
  await prisma.usuario.deleteMany({ where: { email } });
  await prisma.$disconnect();
});

async function createQuestion(userId: string, prompt: string): Promise<string> {
  const question = await prisma.questao.create({
    data: { usuarioId: userId, tipo: 'VERDADEIRO_FALSO', enunciado: prompt, gabarito: 'V' },
    select: { id: true },
  });
  return question.id;
}

async function createDeletionFixture(): Promise<{
  examId: string;
  exclusive: string;
  shared: string;
  standalone: string;
}> {
  const user = await prisma.usuario.create({
    data: { nome: 'Deletion test', email, senhaHash: 'test' },
  });
  const [exclusive, shared, standalone] = await Promise.all(
    ['Exclusive', 'Shared', 'Standalone'].map((prompt) => createQuestion(user.id, prompt)),
  );
  const examId = await repository.create(user.id, {
    titulo: 'Exam A',
    questaoIds: [exclusive, shared],
  });
  await repository.create(user.id, { titulo: 'Exam B', questaoIds: [shared] });
  await prisma.nodeConhecimento.createMany({
    data: [exclusive, shared].map((referenciaId) => ({
      referenciaId,
      usuarioId: user.id,
      tipoNode: 'QUESTION',
    })),
  });
  return { examId, exclusive, shared, standalone };
}

it('deletes exclusive questions and their graph nodes while preserving shared and standalone questions', async () => {
  const { examId, exclusive, shared, standalone } = await createDeletionFixture();
  await repository.delete(examId);

  expect(await prisma.prova.findUnique({ where: { id: examId } })).toBeNull();
  expect(await prisma.questao.findUnique({ where: { id: exclusive } })).toBeNull();
  expect(await prisma.questao.count({ where: { id: { in: [shared, standalone] } } })).toBe(2);
  expect(
    await prisma.nodeConhecimento.findMany({
      where: { referenciaId: { in: [exclusive, shared] } },
      select: { referenciaId: true },
    }),
  ).toEqual([{ referenciaId: shared }]);
});
