jest.mock('../../src/lib/prisma', () => ({ prisma: {} }));
jest.mock('../../src/lib/redis', () => ({
  redisGet: jest.fn(async () => null),
  redisSet: jest.fn(async () => undefined),
  redisDel: jest.fn(async () => undefined),
  redisKeys: jest.fn(async () => []),
}));

import { decrypt } from '../../src/lib/crypto';
import { redisDel, redisGet, redisKeys, redisSet } from '../../src/lib/redis';
import { DenunciaRepository } from '../../src/repositories/denuncia.repository';
import { DenunciaService } from '../../src/services/denuncia.service';

const criar = jest.spyOn(DenunciaRepository.prototype, 'create');
const listar = jest.spyOn(DenunciaRepository.prototype, 'findAll');
const contar = jest.spyOn(DenunciaRepository.prototype, 'count');

const base = {
  tipoDenuncia: 'Buraco na Via',
  bairroOcorrencia: 'Boa Viagem',
  descricaoOcorrencia: 'Buraco profundo na faixa direita da avenida',
  dataOcorrencia: '2026-10-14',
  userId: 1,
  userEmail: 'denunciante@sos.com',
};

const gravado = () => criar.mock.calls[0][0] as any;

describe('DenunciaService: privacidade da denúncia e histórico do cidadão', () => {
  beforeEach(() => {
    criar.mockImplementation(async (dados: any) => ({ id: 20, ...dados }) as any);
    listar.mockResolvedValue([]);
    contar.mockResolvedValue(0);
  });

  it('UN-DENUNCIA-01: denúncia anônima grava "Anônimo" cifrado, sem o e-mail do autor, e devolve "Anônimo"', async () => {
    const criada = await new DenunciaService().createDenuncia({ ...base, identificacao: false });

    expect(gravado().nomeDenunciante).not.toBe('Anônimo');
    expect(decrypt(gravado().nomeDenunciante)).toBe('Anônimo');
    expect(JSON.stringify(gravado())).not.toContain('denunciante@sos.com');
    expect(criada.nomeDenunciante).toBe('Anônimo');
  });

  it('UN-DENUNCIA-02: denúncia anônima ignora o nome enviado no corpo', async () => {
    await new DenunciaService().createDenuncia({
      ...base,
      identificacao: false,
      nomeDenunciante: 'Fulano de Tal',
    });

    expect(decrypt(gravado().nomeDenunciante)).toBe('Anônimo');
  });

  it('UN-DENUNCIA-03: denúncia identificada sem nome usa o e-mail do usuário logado', async () => {
    const criada = await new DenunciaService().createDenuncia({ ...base, identificacao: true });

    expect(decrypt(gravado().nomeDenunciante)).toBe('denunciante@sos.com');
    expect(criada.nomeDenunciante).toBe('denunciante@sos.com');
  });

  it('UN-DENUNCIA-04: a descrição é gravada cifrada e devolvida em texto puro', async () => {
    const criada = await new DenunciaService().createDenuncia({ ...base, identificacao: true });

    expect(gravado().descricaoOcorrencia).not.toBe(base.descricaoOcorrencia);
    expect(criada.descricaoOcorrencia).toBe(base.descricaoOcorrencia);
  });

  it('UN-DENUNCIA-05: "minhas denúncias" filtra pelo usuário e usa chave de cache própria', async () => {
    await new DenunciaService().getDenuncias(1, 50, 7);

    expect(listar).toHaveBeenCalledWith(0, 50, 7);
    expect(contar).toHaveBeenCalledWith(7);
    expect(redisGet).toHaveBeenCalledWith('denuncias:7:1:50');
  });

  it('UN-DENUNCIA-06: leitura que termina depois de uma gravação não deixa a lista antiga no cache', async () => {
    const cache = new Map<string, string>();
    jest.mocked(redisGet).mockImplementation(async (chave) => cache.get(chave) ?? null);
    jest.mocked(redisSet).mockImplementation(async (chave, valor) => void cache.set(chave, valor));
    jest.mocked(redisKeys).mockImplementation(async (padrao) =>
      [...cache.keys()].filter((chave) => chave.startsWith(padrao.replace('*', ''))),
    );
    jest.mocked(redisDel).mockImplementation(async (...chaves) => chaves.forEach((chave) => cache.delete(chave)));

    let concluirLeituraLenta!: () => void;
    let leituraLentaComecou!: () => void;
    const comecou = new Promise<void>((resolve) => (leituraLentaComecou = resolve));
    listar.mockImplementationOnce(() => {
      leituraLentaComecou();
      return new Promise((resolve) => (concluirLeituraLenta = () => resolve([])));
    });

    const service = new DenunciaService();
    const leituraLenta = service.getDenuncias(1, 50, 1);
    await comecou;
    const criada = await service.createDenuncia({ ...base, identificacao: true });
    concluirLeituraLenta();
    await leituraLenta;

    listar.mockResolvedValue([{ id: criada.id, identificacao: true, userId: 1 }] as any);
    contar.mockResolvedValue(1);
    const depois = await service.getDenuncias(1, 50, 1);

    expect(depois.data).toHaveLength(1);
  });
});
