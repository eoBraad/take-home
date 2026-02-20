import { describe, it, expect } from 'vitest';
import { signXml } from '../services/xml-signer.service.js';

describe('xml-signer.service', () => {
  const sampleXml = '<EnviarLoteRpsEnvio><LoteRps>test</LoteRps></EnviarLoteRpsEnvio>';
  const pfxData = Buffer.from('fake-pfx-certificate-data');
  const pfxPassword = 'cert-password';

  it('injects Signature element into XML', () => {
    const signed = signXml(sampleXml, pfxData, pfxPassword);
    expect(signed).toContain('<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">');
    expect(signed).toContain('<DigestValue>');
    expect(signed).toContain('<SignatureValue>');
  });

  it('preserves original XML content', () => {
    const signed = signXml(sampleXml, pfxData, pfxPassword);
    expect(signed).toContain('<LoteRps>test</LoteRps>');
  });

  it('produces different signatures for different XML content', () => {
    const signed1 = signXml('<Root>content-a</Root>', pfxData, pfxPassword);
    const signed2 = signXml('<Root>content-b</Root>', pfxData, pfxPassword);

    const extractSig = (xml: string) => {
      const match = xml.match(/<SignatureValue>(.*?)<\/SignatureValue>/);
      return match?.[1];
    };

    expect(extractSig(signed1)).not.toBe(extractSig(signed2));
  });

  it('produces different signatures for different certificates', () => {
    const signed1 = signXml(sampleXml, Buffer.from('cert-a'), pfxPassword);
    const signed2 = signXml(sampleXml, Buffer.from('cert-b'), pfxPassword);

    const extractSig = (xml: string) => {
      const match = xml.match(/<SignatureValue>(.*?)<\/SignatureValue>/);
      return match?.[1];
    };

    expect(extractSig(signed1)).not.toBe(extractSig(signed2));
  });

  it('includes correct algorithm references', () => {
    const signed = signXml(sampleXml, pfxData, pfxPassword);
    expect(signed).toContain('Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"');
    expect(signed).toContain('Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"');
  });

  it('signature is deterministic for same inputs', () => {
    const signed1 = signXml(sampleXml, pfxData, pfxPassword);
    const signed2 = signXml(sampleXml, pfxData, pfxPassword);
    expect(signed1).toBe(signed2);
  });
});
