import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getVariantAnnotation,
  getVariantClinicalSignificance,
  getVariantPathogenicityScores,
  InputError,
  normalizeAssembly,
  normalizeHgvsId,
  searchGenePathogenicVariants,
  searchVariants,
} from '../dist/core.js';
import { createServer, TOOL_INFO } from '../dist/tools.js';

const MOCK = {
  'https://myvariant.info/v1/query?q=rs121913529&assembly=hg19&fields=dbsnp.rsid%2Cclinvar.rcv%2Cclinvar.gene.symbol%2Ccadd.phred%2Cdbnsfp.genename%2Cvcf&size=5': JSON.stringify({
    total: 1,
    hits: [
      {
        _id: 'chr7:g.140453136A>T',
        dbsnp: { rsid: 'rs121913529' },
        clinvar: { gene: { symbol: 'BRAF' }, rcv: [{ accession: 'RCV000014988', clinical_significance: 'Pathogenic', conditions: { name: 'Melanoma' } }] },
        cadd: { phred: 32.0 },
        vcf: { ref: 'A', alt: 'T', position: '140453136' },
      },
    ],
  }),
  'https://myvariant.info/v1/variant/chr7%3Ag.140453136A%3ET?assembly=hg19&fields=clinvar,dbsnp.rsid,dbsnp.gene,cadd.phred,cadd.consequence,dbnsfp.genename,dbnsfp.aa,gnomad_exome.af,gnomad_genome.af,vcf': JSON.stringify({
    _id: 'chr7:g.140453136A>T',
    dbsnp: { rsid: 'rs121913529' },
    clinvar: { variant_id: 13961, gene: { symbol: 'BRAF' }, rcv: [{ accession: 'RCV000014988', clinical_significance: 'Pathogenic' }] },
    cadd: { phred: 32.0, consequence: 'NON_SYNONYMOUS' },
    gnomad_exome: { af: { af: 0.000004 } },
  }),
  'https://myvariant.info/v1/query?q=rs121913529&assembly=hg19&fields=clinvar%2Cdbsnp.rsid%2Cdbnsfp.genename%2Cvcf&size=5': JSON.stringify({
    total: 1,
    hits: [
      {
        _id: 'chr7:g.140453136A>T',
        dbsnp: { rsid: 'rs121913529' },
        clinvar: { variant_id: 13961, allele_id: 29000, gene: { symbol: 'BRAF' }, rcv: [{ accession: 'RCV000014988', clinical_significance: 'Pathogenic', review_status: 'reviewed by expert panel' }] },
      },
    ],
  }),
  'https://myvariant.info/v1/query?q=rs121913529&assembly=hg19&fields=cadd%2Cdbnsfp.genename%2Cdbnsfp.sift%2Cdbnsfp.polyphen2%2Cdbnsfp.revel%2Cgnomad_exome.af%2Cgnomad_genome.af%2Cdbsnp.rsid&size=5': JSON.stringify({
    total: 1,
    hits: [
      {
        _id: 'chr7:g.140453136A>T',
        dbsnp: { rsid: 'rs121913529' },
        cadd: { phred: 32.0, rawscore: 4.5 },
        dbnsfp: { genename: 'BRAF', sift: { pred: 'D', score: 0.0 }, revel: { score: 0.94 } },
        gnomad_exome: { af: { af: 0.000004 } },
      },
    ],
  }),
  'https://myvariant.info/v1/query?q=clinvar.gene.symbol%3ABRAF+AND+clinvar.rcv.clinical_significance%3APathogenic&assembly=hg19&fields=dbsnp.rsid%2Cclinvar.rcv%2Ccadd.phred%2Cvcf&size=5': JSON.stringify({
    total: 147,
    hits: [
      {
        _id: 'chr7:g.140453136A>T',
        dbsnp: { rsid: 'rs121913529' },
        cadd: { phred: 32.0 },
        clinvar: { rcv: [{ accession: 'RCV000014988', clinical_significance: 'Pathogenic', conditions: { name: 'Melanoma' } }] },
      },
    ],
  }),
};

const mockFetch = async (url) => {
  if (MOCK[url]) return MOCK[url];
  throw new Error(`Unexpected mock URL: ${url}`);
};

test('validators check assembly and HGVS format', () => {
  assert.equal(normalizeAssembly('hg38'), 'hg38');
  assert.throws(() => normalizeAssembly('mm10'), InputError);
  assert.equal(normalizeHgvsId('chr7:g.140453136A>T'), 'chr7:g.140453136A>T');
  assert.throws(() => normalizeHgvsId('bad-hgvs'), InputError);
});

test('searchVariants returns parsed variant hits', async () => {
  const res = await searchVariants(mockFetch, { query: 'rs121913529', limit: 5 });
  assert.equal(res.variants[0].gene, 'BRAF');
  assert.equal(res.variants[0].cadd_phred, 32.0);
});

test('getVariantAnnotation parses ClinVar and CADD', async () => {
  const res = await getVariantAnnotation(mockFetch, { hgvs_id: 'chr7:g.140453136A>T' });
  assert.equal(res.clinvar_variant_id, 13961);
  assert.equal(res.gnomad_exome_af, 0.000004);
});

test('getVariantClinicalSignificance returns RCV list', async () => {
  const res = await getVariantClinicalSignificance(mockFetch, { variant_query: 'rs121913529' });
  assert.equal(res.records[0].rcv_records[0].clinical_significance, 'Pathogenic');
});

test('getVariantPathogenicityScores extracts REVEL and CADD', async () => {
  const res = await getVariantPathogenicityScores(mockFetch, { variant_query: 'rs121913529' });
  assert.equal(res.scores[0].revel_score, 0.94);
});

test('searchGenePathogenicVariants queries gene pathogenic records', async () => {
  const res = await searchGenePathogenicVariants(mockFetch, { gene_symbol: 'braf', limit: 5 });
  assert.equal(res.total_pathogenic, 147);
  assert.equal(res.variants[0].rsid, 'rs121913529');
});

test('createServer registers 5 tools', () => {
  const server = createServer(mockFetch);
  assert.ok(server);
  assert.equal(TOOL_INFO.length, 5);
});
