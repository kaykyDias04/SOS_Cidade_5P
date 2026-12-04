'use client';

import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Database,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  climaAPI,
  formatCelulaResultado,
  type ClimaPerguntaResponse,
} from '@/src/services/clima';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';

export interface InteracaoAssistente {
  id: string;
  pergunta: string;
  criadoEm: string;
  resultado?: ClimaPerguntaResponse;
  erro?: string;
  indisponivel503?: boolean;
}

const PERGUNTAS_SUGERIDAS = [
  'Quais foram os 5 dias com mais chuva no Recife?',
  'Quantas denúncias ocorreram em dias de alerta de chuva?',
  'Quais bairros concentraram mais ocorrências em dias chuvosos?',
  'Qual a temperatura média e o total de chuva por mês?',
];

interface AssistenteClimaticoProps {
  historico: InteracaoAssistente[];
  onAdicionarInteracao: (item: InteracaoAssistente) => void;
  onLimparHistorico: () => void;
}

function SqlAccordion({ sql }: { sql: string }) {
  const [aberto, setAberto] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      // Clipboard API pode não estar disponível em contextos não-HTTPS
    }
  };

  return (
    <div className="rounded-lg border border-stone-200 bg-stone-50/70 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2">
        <button
          type="button"
          onClick={() => setAberto((prev) => !prev)}
          aria-expanded={aberto}
          className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-sky-700 transition-colors cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5 text-sky-700" />
          <span>SQL gerada (somente leitura)</span>
          {aberto ? (
            <ChevronUp className="w-3.5 h-3.5 text-stone-500" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-stone-500" />
          )}
        </button>

        {aberto && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-6 px-2 text-[11px] text-stone-600 hover:text-slate-900"
          >
            {copiado ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                Copiar SQL
              </>
            )}
          </Button>
        )}
      </div>

      {aberto && (
        <div className="border-t border-stone-200 bg-slate-950 text-slate-100 p-3 overflow-x-auto">
          <pre className="text-xs font-mono leading-relaxed whitespace-pre-wrap break-words">
            <code>{sql}</code>
          </pre>
        </div>
      )}
    </div>
  );
}

export function AssistenteClimatico({
  historico,
  onAdicionarInteracao,
  onLimparHistorico,
}: AssistenteClimaticoProps) {
  const [pergunta, setPergunta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [servicoSemChave, setServicoSemChave] = useState<string | null>(null);

  const enviarPergunta = async (texto: string) => {
    const limpa = texto.trim();
    if (!limpa || enviando) return;

    setEnviando(true);
    setPergunta('');

    const resposta = await climaAPI.perguntar(limpa);
    const agora = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Recife',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (resposta.success && resposta.data) {
      setServicoSemChave(null);
      onAdicionarInteracao({
        id,
        pergunta: limpa,
        criadoEm: agora,
        resultado: resposta.data,
      });
    } else if (resposta.status === 503) {
      const msg =
        resposta.error ||
        'Assistente indisponível: configure a variável GEMINI_API_KEY no servidor backend para habilitar consultas em linguagem natural.';
      setServicoSemChave(msg);
      onAdicionarInteracao({
        id,
        pergunta: limpa,
        criadoEm: agora,
        erro: msg,
        indisponivel503: true,
      });
    } else {
      onAdicionarInteracao({
        id,
        pergunta: limpa,
        criadoEm: agora,
        erro: resposta.error || 'Não foi possível processar sua pergunta no momento.',
      });
    }

    setEnviando(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void enviarPergunta(pergunta);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-sky-50 text-sky-700 border border-sky-100 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800">
                Perguntar aos Dados (Assistente IA)
              </h2>
              <p className="text-xs text-slate-500">
                Faça perguntas em português sobre clima do Recife e denúncias do S.O.S Cidade. O
                servidor gera SQL somente leitura no NeonDB e resume os resultados.
              </p>
            </div>
          </div>

          {historico.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onLimparHistorico}
              className="text-xs text-stone-600 self-start sm:self-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar histórico
            </Button>
          )}
        </div>

        {servicoSemChave && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/90 p-3.5 text-amber-950"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <p className="font-semibold">
                Assistente de IA aguardando configuração de GEMINI_API_KEY
              </p>
              <p className="text-amber-900/90 leading-relaxed">
                {servicoSemChave} Enquanto isso, o Painel Analítico com filtros, indicadores e
                gráficos climáticos continua funcionando normalmente.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <Input
            type="text"
            value={pergunta}
            onChange={(e) => setPergunta(e.target.value)}
            placeholder="Ex.: Quais foram os 5 dias com mais chuva no Recife?"
            disabled={enviando}
            aria-label="Pergunta sobre os dados climáticos e de denúncias"
            className="flex-1 bg-stone-50/70 border-stone-200 focus-visible:ring-sky-500/30"
          />
          <Button
            type="submit"
            disabled={enviando || !pergunta.trim()}
            className="bg-sky-700 hover:bg-sky-800 text-white cursor-pointer shrink-0"
          >
            {enviando ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Consultando...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Perguntar
              </>
            )}
          </Button>
        </form>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Sugestões rápidas
          </p>
          <div className="flex flex-wrap gap-2">
            {PERGUNTAS_SUGERIDAS.map((sugestao) => (
              <button
                key={sugestao}
                type="button"
                disabled={enviando}
                onClick={() => void enviarPergunta(sugestao)}
                className="text-left text-xs px-3 py-1.5 rounded-full border border-sky-200 bg-sky-50/60 text-sky-900 hover:bg-sky-100 hover:border-sky-300 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {sugestao}
              </button>
            ))}
          </div>
        </div>
      </div>

      {historico.length === 0 ? (
        <div className="bg-white border border-dashed border-stone-200 rounded-xl p-8 text-center space-y-2">
          <Database className="w-8 h-8 text-stone-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">
            Nenhuma consulta feita nesta sessão ainda
          </p>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Clique em uma das perguntas sugeridas acima ou digite sua própria pergunta para
            explorar os dados históricos do Recife diretamente no NeonDB.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {historico.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-100 pb-3">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-700">
                    Pergunta · {item.criadoEm}
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">{item.pergunta}</h3>
                </div>

                {item.resultado && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="secondary"
                      className="bg-sky-50 text-sky-800 border-sky-200 text-[11px]"
                    >
                      <Sparkles className="w-3 h-3" />
                      {item.resultado.modelo}
                    </Badge>
                    <Badge variant="outline" className="text-[11px] text-stone-600">
                      {item.resultado.totalLinhasRetornadas}{' '}
                      {item.resultado.totalLinhasRetornadas === 1 ? 'linha' : 'linhas'}
                    </Badge>
                  </div>
                )}
              </div>

              {item.erro ? (
                <div
                  className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                    item.indisponivel503
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {item.indisponivel503
                        ? 'Serviço de IA não configurado (HTTP 503)'
                        : 'Não foi possível concluir a consulta'}
                    </p>
                    <p>{item.erro}</p>
                  </div>
                </div>
              ) : item.resultado ? (
                <div className="space-y-3">
                  <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {item.resultado.resposta}
                  </div>

                  {item.resultado.sql && <SqlAccordion sql={item.resultado.sql} />}

                  {item.resultado.truncado && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Resultado truncado no limite máximo de linhas retornadas pelo servidor.
                        Especifique um intervalo de datas ou filtro para detalhar.
                      </span>
                    </div>
                  )}

                  {item.resultado.colunas.length > 0 && (
                    <div className="rounded-lg border border-stone-200 overflow-hidden">
                      <Table>
                        <TableHeader className="bg-stone-50">
                          <TableRow>
                            {item.resultado.colunas.map((col, idx) => (
                              <TableHead
                                key={`${col}-${idx}`}
                                className="text-xs font-semibold text-stone-600 px-3 py-2"
                              >
                                {col}
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {item.resultado.linhas.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={item.resultado.colunas.length}
                                className="text-center text-xs text-stone-500 py-4"
                              >
                                Consulta executada sem registros retornados.
                              </TableCell>
                            </TableRow>
                          ) : (
                            item.resultado.linhas.map((linha, rowIdx) => (
                              <TableRow key={rowIdx}>
                                {item.resultado!.colunas.map((col, colIdx) => {
                                  const valor = Array.isArray(linha)
                                    ? (linha as unknown[])[colIdx]
                                    : linha?.[col];
                                  return (
                                    <TableCell
                                      key={`${col}-${colIdx}`}
                                      className="text-xs text-slate-700 px-3 py-2 font-mono"
                                    >
                                      {formatCelulaResultado(valor)}
                                    </TableCell>
                                  );
                                })}
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
