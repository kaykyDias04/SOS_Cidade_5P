jest.mock('../../src/lib/prisma', () => ({ prisma: {} }));
jest.mock('../../src/lib/redis', () => ({
  redisGet: jest.fn(async () => null),
  redisSet: jest.fn(async () => undefined),
  redisDel: jest.fn(async () => undefined),
  redisKeys: jest.fn(async () => []),
}));

import { encrypt } from '../../src/lib/crypto';
import { redisDel, redisGet, redisKeys, redisSet } from '../../src/lib/redis';
import { DenunciaRepository } from '../../src/repositories/denuncia.repository';
import { DenunciaService } from '../../src/services/denuncia.service';
import { DenunciaNaoEncontradaError, TransicaoInvalidaError } from '../../src/services/situacao';

const listar = jest.spyOn(DenunciaRepository.prototype, 'findAll');
const contar = jest.spyOn(DenunciaRepository.prototype, 'count');
const buscar = jest.spyOn(DenunciaRepository.prototype, 'findById');
const criar = jest.spyOn(DenunciaRepository.prototype, 'create');
const atualizar = jest.spyOn(DenunciaRepository.prototype, 'update');

const base = {
  tipoDenuncia: 'Iluminação Pública',
  bairroOcorrencia: 'Casa Amarela',
  descricaoOcorrencia: 'Poste apagado há uma semana',
  dataOcorrencia: '2026-10-20',
  identificacao: true,
  userId: 1,
  userEmail: 'u@sos.com',
};

describe('DenunciaService: cache, protocolo e imagens', () => {
  beforeEach(() => {
    criar.mockImplementation(async (dados: any) => ({ id: 1, ...dados }) as any);
    listar.mockResolvedValue([]);
    contar.mockResolvedValue(0);
    (redisGet as jest.Mock).mockResolvedValue(null);
    (redisKeys as jest.Mock).mockResolvedValue([]);
  });

  it('UN-CACHE-01: resposta em cache é devolvida sem consultar o banco', async () => {
    (redisGet as jest.Mock).mockResolvedValue(JSON.stringify({ data: [{ id: 1 }], meta: { total: 1 } }));

    const resultado = await new DenunciaService().getDenuncias(1, 50);

    expect(resultado.meta.total).toBe(1);
    expect(listar).not.toHaveBeenCalled();
  });

  it('UN-CACHE-02: cache corrompido é ignorado e a lista vem do banco', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (redisGet as jest.Mock).mockResolvedValue('{não é json');

    await new DenunciaService().getDenuncias(1, 50);

    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('UN-CACHE-03: a listagem calcula o deslocamento da página e guarda o resultado por 60 segundos', async () => {
    await new DenunciaService().getDenuncias(3, 10);

    expect(listar).toHaveBeenCalledWith(20, 10, undefined);
    expect(redisSet).toHaveBeenCalledWith('denuncias:all:3:10', expect.any(String), 60);
  });

  it('UN-CACHE-04: criar uma denúncia apaga as listas em cache', async () => {
    (redisKeys as jest.Mock).mockResolvedValue(['denuncias:all:1:50', 'denuncias:1:1:50']);

    await new DenunciaService().createDenuncia(base);

    expect(redisKeys).toHaveBeenCalledWith('denuncias:*');
    expect(redisDel).toHaveBeenCalledWith('denuncias:all:1:50', 'denuncias:1:1:50');
  });

  it('UN-CACHE-05: sem protocolo informado, gera um no formato SOS-ANO-CÓDIGO', async () => {
    await new DenunciaService().createDenuncia(base);

    const gravado = criar.mock.calls[0][0] as any;
    expect(gravado.protocolo).toMatch(new RegExp(`^SOS-${new Date().getFullYear()}-[A-Z0-9]+$`));
    expect(gravado.situacao).toBe('Em Andamento');
  });

  it('UN-CACHE-06: imagens são gravadas como JSON e voltam como lista', async () => {
    const criada = await new DenunciaService().createDenuncia({ ...base, imagens: ['a.jpg', 'b.jpg'] });

    expect((criar.mock.calls[0][0] as any).imagens).toBe('["a.jpg","b.jpg"]');
    expect(criada.imagens).toEqual(['a.jpg', 'b.jpg']);
  });

  it('UN-CACHE-07: imagens com JSON inválido viram null, sem derrubar a leitura', async () => {
    buscar.mockResolvedValue({ id: 1, imagens: '{quebrado', nomeDenunciante: encrypt('Ana'), descricaoOcorrencia: encrypt('x') } as any);

    const d = await new DenunciaService().getDenunciaById(1);

    expect(d.imagens).toBeNull();
    expect(d.nomeDenunciante).toBe('Ana');
  });

  it('UN-CACHE-08: registro antigo, gravado sem cifra, é devolvido como está', async () => {
    buscar.mockResolvedValue({ id: 1, imagens: null, nomeDenunciante: 'Maria', descricaoOcorrencia: 'texto antigo' } as any);

    const d = await new DenunciaService().getDenunciaById(1);

    expect(d.nomeDenunciante).toBe('Maria');
    expect(d.descricaoOcorrencia).toBe('texto antigo');
  });
});

describe('DenunciaService.updateDenuncia e deleteDenuncia', () => {
  beforeEach(() => {
    atualizar.mockImplementation(async (_id: number, dados: any) => ({ id: 1, ...dados }) as any);
    (redisKeys as jest.Mock).mockResolvedValue([]);
  });

  it('UN-CACHE-09: situação em denúncia inexistente lança DenunciaNaoEncontradaError e não grava', async () => {
    buscar.mockResolvedValue(null);

    await expect(new DenunciaService().updateDenuncia(1, { situacao: 'Finalizada' })).rejects.toBeInstanceOf(
      DenunciaNaoEncontradaError,
    );
    expect(atualizar).not.toHaveBeenCalled();
  });

  it('UN-CACHE-10: retroceder de Finalizada para Em Andamento lança TransicaoInvalidaError e não grava', async () => {
    buscar.mockResolvedValue({ id: 1, situacao: 'Finalizada' } as any);

    await expect(new DenunciaService().updateDenuncia(1, { situacao: 'Em Andamento' })).rejects.toBeInstanceOf(
      TransicaoInvalidaError,
    );
    expect(atualizar).not.toHaveBeenCalled();
  });

  it('UN-CACHE-11: Em Andamento para Finalizada grava e apaga o cache', async () => {
    buscar.mockResolvedValue({ id: 1, situacao: 'Em Andamento' } as any);
    (redisKeys as jest.Mock).mockResolvedValue(['denuncias:all:1:50']);

    await new DenunciaService().updateDenuncia(1, { situacao: 'Finalizada' });

    expect(atualizar).toHaveBeenCalledWith(1, { situacao: 'Finalizada' });
    expect(redisDel).toHaveBeenCalledWith('denuncias:all:1:50');
  });

  it('UN-CACHE-12: atualização sem situação não consulta a máquina de estados', async () => {
    await new DenunciaService().updateDenuncia(1, { bairroOcorrencia: 'Madalena' });

    expect(buscar).not.toHaveBeenCalled();
    expect(atualizar).toHaveBeenCalledWith(1, { bairroOcorrencia: 'Madalena' });
  });
});
