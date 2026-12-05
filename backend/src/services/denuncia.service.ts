import { randomBytes } from 'crypto';
import { DenunciaRepository, FiltrosDenuncia } from '../repositories/denuncia.repository';
import { redisGet, redisSet, redisDel, redisKeys } from '../lib/redis';
import { encrypt, decrypt } from '../lib/crypto';
import { validarTransicao, situacaoCanonica, DenunciaNaoEncontradaError } from './situacao';
import { validarNovaDenuncia } from './denuncia.validacao';
import { NotificacaoService } from './notificacao.service';

export interface Solicitante {
  id: number;
  role: string;
}

export interface OpcoesListagem {
  filtros?: FiltrosDenuncia;
  semImagens?: boolean;
}

// Fora do padrão "denuncias:*" para não ser apagada junto com as listas.
const CHAVE_GERACAO = 'geracao:denuncias';

export class DenunciaService {
  private denunciaRepository = new DenunciaRepository();
  private notificacaoService = new NotificacaoService();

  // Deserializa o campo imagens de string JSON para array
  private parseImagens(d: any) {
    if (!d) return d;
    let parsed;
    try {
      parsed = { ...d, imagens: d.imagens ? JSON.parse(d.imagens) : null };
    } catch {
      parsed = { ...d, imagens: null };
    }

    if (typeof parsed.nomeDenunciante === 'string') {
      try {
        parsed.nomeDenunciante = decrypt(parsed.nomeDenunciante);
      } catch {
        parsed.nomeDenunciante = d.nomeDenunciante;
      }
    }

    if (typeof parsed.descricaoOcorrencia === 'string') {
      try {
        parsed.descricaoOcorrencia = decrypt(parsed.descricaoOcorrencia);
      } catch {
        parsed.descricaoOcorrencia = d.descricaoOcorrencia;
      }
    }

    return parsed;
  }

  // Denúncia anônima só revela o vínculo com a conta para o próprio autor.
  private apresentar(d: any, solicitanteId?: number) {
    const denuncia = this.parseImagens(d);
    if (denuncia && denuncia.identificacao === false) {
      if (solicitanteId === undefined || denuncia.userId !== solicitanteId) denuncia.userId = null;
    }
    return denuncia;
  }

  async getDenuncias(page: number, limit: number, userId?: number, opcoes: OpcoesListagem = {}) {
    const filtros = opcoes.filtros && Object.values(opcoes.filtros).some(Boolean) ? opcoes.filtros : undefined;
    const sufixo = (filtros ? `:${JSON.stringify(filtros)}` : '') + (opcoes.semImagens ? ':sem-imagens' : '');
    const cacheKey = `denuncias:${userId ?? 'all'}:${page}:${limit}${sufixo}`;

    // O cache guarda os registros como estão no banco: nome e descrição continuam cifrados.
    let bruto: { data: any[]; meta: { total: number; page: number; limit: number }; geracao?: string } | null = null;
    const cached = await redisGet(cacheKey);
    if (cached) {
      try {
        bruto = JSON.parse(cached);
      } catch (err) {
        console.error('[DenunciaService] Error parsing cache JSON:', err);
      }
    }
    // Lida antes de consultar o banco: uma leitura que cruza com uma gravação fica marcada
    // com a geração antiga e é descartada na próxima consulta.
    const geracao = (await redisGet(CHAVE_GERACAO)) ?? '0';
    if (bruto && (bruto.geracao ?? '0') !== geracao) bruto = null;

    if (!bruto) {
      const skip = (page - 1) * limit;
      const extra: [FiltrosDenuncia?] = filtros ? [filtros] : [];
      const [denuncias, total] = await Promise.all([
        this.denunciaRepository.findAll(skip, limit, userId, ...extra),
        this.denunciaRepository.count(userId, ...extra),
      ]);
      const linhas = (denuncias || []).map((d: any) => (opcoes.semImagens ? { ...d, imagens: null } : d));
      bruto = { data: linhas, meta: { total: total || 0, page, limit }, geracao };
      await redisSet(cacheKey, JSON.stringify(bruto), 60);
    }

    // Em "minhas denúncias" o userId do filtro é o próprio solicitante.
    return { data: bruto.data.map((d) => this.apresentar(d, userId)), meta: bruto.meta };
  }

  /** Devolve null também quando o solicitante não pode ver a denúncia, para não confirmar que ela existe. */
  async getDenunciaById(id: number, solicitante?: Solicitante) {
    const d = await this.denunciaRepository.findById(id);
    if (!d) return null;
    if (solicitante && solicitante.role !== 'GESTOR' && d.userId !== solicitante.id) return null;
    return this.apresentar(d, solicitante?.id);
  }

  async createDenuncia(data: any) {
    // Protocolo, situação, datas de registro e nome são definidos aqui, nunca pelo cliente.
    const campos = validarNovaDenuncia(data);
    const protocolo = `SOS-${new Date().getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`;

    const denuncia = await this.denunciaRepository.create({
      tipoDenuncia: campos.tipoDenuncia,
      identificacao: campos.identificacao,
      nomeDenunciante: encrypt(campos.identificacao ? data.userName || data.userEmail : 'Anônimo'),
      user: data.userId ? { connect: { id: data.userId } } : undefined,
      bairroOcorrencia: campos.bairroOcorrencia,
      descricaoOcorrencia: encrypt(campos.descricaoOcorrencia),
      dataOcorrencia: campos.dataOcorrencia,
      protocolo,
      situacao: 'Em Andamento',
      imagens: campos.imagens ? JSON.stringify(campos.imagens) : null,
    });

    await this.clearCache();
    return this.apresentar(denuncia, data.userId);
  }

  async updateDenuncia(id: number, data: any) {
    const updateData = { ...data };
    // Mudança de situação passa pela máquina de estados antes de gravar.
    // Guarda snapshot imutável antes do update para preservar situacao anterior.
    let denunciaAnterior: any = null;
    if (data.situacao !== undefined) {
      const encontrada = await this.denunciaRepository.findById(id);
      if (!encontrada) throw new DenunciaNaoEncontradaError();
      validarTransicao(encontrada.situacao, data.situacao);
      updateData.situacao = situacaoCanonica(data.situacao);
      denunciaAnterior = { ...encontrada };
    }

    if (updateData.imagens && Array.isArray(updateData.imagens)) {
      updateData.imagens = JSON.stringify(updateData.imagens);
    }
    const denuncia = await this.denunciaRepository.update(id, updateData);

    // Dispara notificação apenas quando a situação muda em denúncia identificada.
    if (denunciaAnterior) {
      await this.notificacaoService.registrarMudancaStatus(denunciaAnterior, updateData.situacao);
    }

    await this.clearCache();
    return this.apresentar(denuncia);
  }

  async deleteDenuncia(id: number) {
    try {
      await this.denunciaRepository.delete(id);
    } catch (error: any) {
      if (error?.code === 'P2025') throw new DenunciaNaoEncontradaError();
      throw error;
    }
    await this.clearCache();
  }

  private async clearCache() {
    // Dura bem mais que as listas (60 s), então nenhuma sobrevive à própria geração.
    await redisSet(CHAVE_GERACAO, randomBytes(8).toString('hex'), 24 * 60 * 60);
    const keys = [...(await redisKeys('denuncias:*')), ...(await redisKeys('clima:correlacao:*'))];
    await redisDel(...keys);
  }
}
