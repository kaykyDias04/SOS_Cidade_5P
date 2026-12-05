import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CARACTERES_IMAGEM, dimensoesReduzidas, erroImagem, tipoImagemAceito } from '../src/lib/imagens.mjs';

test('UN-WEBIMG-01: aceita só os formatos do contrato', () => {
  for (const t of ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/heic', 'image/heif']) {
    assert.equal(tipoImagemAceito(t), true);
  }
  for (const t of ['image/svg+xml', 'image/bmp', 'text/html', '']) assert.equal(tipoImagemAceito(t), false);
});

test('UN-WEBIMG-02: valida data URL e o limite de 7.000.000 caracteres', () => {
  const prefixo = 'data:image/jpeg;base64,';
  assert.equal(erroImagem(prefixo + 'AAAA'), null);
  assert.equal(erroImagem(prefixo + 'A'.repeat(MAX_CARACTERES_IMAGEM - prefixo.length)), null);
  assert.match(erroImagem(prefixo + 'A'.repeat(MAX_CARACTERES_IMAGEM)), /grande/);
  assert.match(erroImagem('data:image/svg+xml;base64,AAAA'), /formato/i);
  assert.match(erroImagem('https://exemplo/x.png'), /formato/i);
});

test('UN-WEBIMG-03: redimensiona mantendo a proporção e nunca amplia', () => {
  assert.deepEqual(dimensoesReduzidas(4000, 3000, 1600), { largura: 1600, altura: 1200 });
  assert.deepEqual(dimensoesReduzidas(800, 600, 1600), { largura: 800, altura: 600 });
});
