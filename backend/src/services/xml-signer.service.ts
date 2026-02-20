import { createHmac, createHash } from 'node:crypto';

/**
 * Simplified XML signing for the take-home challenge.
 *
 * In production, this would use xml-crypto or xml-dsig to create a proper
 * XMLDsig enveloped signature using the X.509 certificate from the .pfx file.
 * The signature would follow the W3C XML Signature standard (xmldsig-core)
 * with canonicalization (C14N), SHA-256 digest, and RSA-SHA256 signature.
 *
 * For this challenge, we simulate signing by:
 * 1. Computing a SHA-256 digest of the XML content
 * 2. Creating an HMAC-SHA256 using the PFX data as key material
 * 3. Injecting a <Signature> element into the XML
 *
 * This demonstrates the concept while keeping dependencies minimal.
 */
export function signXml(xml: string, pfxData: Buffer, _pfxPassword: string): string {
  // Compute digest of the XML content
  const digest = createHash('sha256').update(xml, 'utf8').digest('base64');

  // Create signature using PFX data as key material (simplified)
  const keyMaterial = createHash('sha256').update(pfxData).digest();
  const signatureValue = createHmac('sha256', keyMaterial)
    .update(xml, 'utf8')
    .digest('base64');

  // Inject signature element before closing tag
  const signatureXml = `
  <Signature xmlns="http://www.w3.org/2000/09/xmldsig#">
    <SignedInfo>
      <CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>
      <SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#hmac-sha256"/>
      <Reference URI="">
        <Transforms>
          <Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>
        </Transforms>
        <DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
        <DigestValue>${digest}</DigestValue>
      </Reference>
    </SignedInfo>
    <SignatureValue>${signatureValue}</SignatureValue>
  </Signature>`;

  // Insert signature before the last closing tag
  const lastClosingTag = xml.lastIndexOf('</');
  if (lastClosingTag === -1) return xml + signatureXml;

  return xml.slice(0, lastClosingTag) + signatureXml + '\n' + xml.slice(lastClosingTag);
}
