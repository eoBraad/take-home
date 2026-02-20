import { XMLBuilder } from 'fast-xml-parser';

interface NfseXmlInput {
  saleId: string;
  serviceCode: string;
  description: string;
  amount: number;
  aliquotaIss: number;
  valorIss: number;
  tomadorDocument: string;
  tomadorName: string;
  tomadorEmail?: string | null;
  prestadorDocument?: string;
  prestadorName?: string;
}

const builder = new XMLBuilder({
  ignoreAttributes: false,
  format: true,
  indentBy: '  ',
  suppressEmptyNode: true,
});

export function buildNfseXml(input: NfseXmlInput): string {
  const xml = {
    '?xml': { '@_version': '1.0', '@_encoding': 'UTF-8' },
    EnviarLoteRpsEnvio: {
      '@_xmlns': 'http://www.abrasf.org.br/nfse.xsd',
      LoteRps: {
        '@_Id': `lote_${input.saleId}`,
        NumeroLote: '1',
        Cnpj: input.prestadorDocument || '00000000000000',
        InscricaoMunicipal: '00000',
        QuantidadeRps: '1',
        ListaRps: {
          Rps: {
            InfDeclaracaoPrestacaoServico: {
              '@_Id': `rps_${input.saleId}`,
              Rps: {
                IdentificacaoRps: {
                  Numero: input.saleId.substring(0, 15),
                  Serie: '1',
                  Tipo: '1',
                },
                DataEmissao: new Date().toISOString().split('T')[0],
                Status: '1',
              },
              Servico: {
                Valores: {
                  ValorServicos: input.amount.toFixed(2),
                  Aliquota: input.aliquotaIss.toFixed(4),
                  ValorIss: input.valorIss.toFixed(2),
                },
                ItemListaServico: input.serviceCode,
                Discriminacao: input.description,
                CodigoMunicipio: '3550308', // São Paulo
              },
              Prestador: {
                CpfCnpj: {
                  Cnpj: input.prestadorDocument || '00000000000000',
                },
              },
              Tomador: {
                IdentificacaoTomador: {
                  CpfCnpj: input.tomadorDocument.length === 11
                    ? { Cpf: input.tomadorDocument }
                    : { Cnpj: input.tomadorDocument },
                },
                RazaoSocial: input.tomadorName,
                ...(input.tomadorEmail && {
                  Contato: { Email: input.tomadorEmail },
                }),
              },
            },
          },
        },
      },
    },
  };

  return builder.build(xml);
}
