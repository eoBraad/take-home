import { describe, it, expect } from 'vitest';
import { buildNfseXml } from '../services/xml-builder.service.js';

describe('xml-builder.service', () => {
  const baseInput = {
    saleId: '550e8400-e29b-41d4-a716-446655440000',
    serviceCode: '0107',
    description: 'Desenvolvimento de software',
    amount: 15000.0,
    aliquotaIss: 0.05,
    valorIss: 750.0,
    tomadorDocument: '12345678000199',
    tomadorName: 'Empresa Tomadora Ltda',
    tomadorEmail: 'financeiro@empresa.com',
  };

  it('generates valid XML with all fields', () => {
    const xml = buildNfseXml(baseInput);
    expect(xml).toContain('<?xml');
    expect(xml).toContain('EnviarLoteRpsEnvio');
    expect(xml).toContain('InfDeclaracaoPrestacaoServico');
  });

  it('includes service values', () => {
    const xml = buildNfseXml(baseInput);
    expect(xml).toContain('15000.00');
    expect(xml).toContain('0.0500');
    expect(xml).toContain('750.00');
  });

  it('includes tomador data with CNPJ', () => {
    const xml = buildNfseXml(baseInput);
    expect(xml).toContain('12345678000199');
    expect(xml).toContain('Empresa Tomadora Ltda');
    expect(xml).toContain('financeiro@empresa.com');
    expect(xml).toContain('<Cnpj>12345678000199</Cnpj>');
  });

  it('uses CPF tag for 11-digit documents', () => {
    const xml = buildNfseXml({
      ...baseInput,
      tomadorDocument: '12345678901',
    });
    expect(xml).toContain('<Cpf>12345678901</Cpf>');
    expect(xml).not.toContain('<Cnpj>12345678901</Cnpj>');
  });

  it('includes service code and description', () => {
    const xml = buildNfseXml(baseInput);
    expect(xml).toContain('<ItemListaServico>0107</ItemListaServico>');
    expect(xml).toContain('Desenvolvimento de software');
  });

  it('omits email contact when not provided', () => {
    const xml = buildNfseXml({ ...baseInput, tomadorEmail: null });
    expect(xml).not.toContain('Contato');
    expect(xml).not.toContain('financeiro@empresa.com');
  });

  it('includes ABRASF namespace', () => {
    const xml = buildNfseXml(baseInput);
    expect(xml).toContain('xmlns="http://www.abrasf.org.br/nfse.xsd"');
  });
});
