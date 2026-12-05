/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pedirConfirmacao, type Ambiente, type BotaoDeAlerta } from '../src/lib/confirmacao.ts';

const pedido = { titulo: 'Remover Gestor', mensagem: 'Remover Ana?', acao: 'Remover' };

function ambiente(plataforma: string, respostaDoNavegador = false) {
  const chamadas = { navegador: [] as string[], botoes: [] as BotaoDeAlerta[] };
  const env: Ambiente = {
    plataforma,
    confirmarNoNavegador: (texto) => {
      chamadas.navegador.push(texto);
      return respostaDoNavegador;
    },
    alertar: (_titulo, _mensagem, botoes) => {
      chamadas.botoes.push(...botoes);
    },
  };
  return { env, chamadas };
}

test('no navegador pergunta com a caixa nativa e executa ao confirmar', () => {
  const { env, chamadas } = ambiente('web', true);
  let executou = 0;
  pedirConfirmacao({ ...pedido, aoConfirmar: () => executou++ }, env);
  assert.deepEqual(chamadas.navegador, ['Remover Gestor\n\nRemover Ana?']);
  assert.equal(executou, 1);
  assert.equal(chamadas.botoes.length, 0);
});

test('no navegador não executa quando a pessoa cancela', () => {
  const { env } = ambiente('web', false);
  let executou = 0;
  pedirConfirmacao({ ...pedido, aoConfirmar: () => executou++ }, env);
  assert.equal(executou, 0);
});

test('no aparelho usa o alerta com cancelar e a ação destrutiva', () => {
  const { env, chamadas } = ambiente('android');
  let executou = 0;
  pedirConfirmacao({ ...pedido, aoConfirmar: () => executou++ }, env);
  assert.deepEqual(chamadas.botoes.map((b) => [b.text, b.style]), [['Cancelar', 'cancel'], ['Remover', 'destructive']]);
  assert.equal(executou, 0);
  chamadas.botoes[1].onPress?.();
  assert.equal(executou, 1);
  assert.equal(chamadas.navegador.length, 0);
});
