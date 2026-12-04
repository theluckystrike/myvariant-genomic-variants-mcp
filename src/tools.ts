import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getVariantAnnotation,
  getVariantClinicalSignificance,
  getVariantPathogenicityScores,
  InputError,
  REPO,
  searchGenePathogenicVariants,
  searchVariants,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.1';

export const META = {
  alias: 'myvariant-genomic-variants',
  metaDescription:
    'Zero-key MyVariant.info v1 MCP server for HGVS and rsID variant annotations, ClinVar clinical significance, dbSNP, CADD and dbNSFP scores, and gnomAD frequencies.',
  intro:
    'Live MyVariant.info v1 API queries for HGVS/rsID variant annotations, ClinVar clinical significance, CADD/SIFT/PolyPhen-2/REVEL pathogenicity scores, and gnomAD frequencies.',
};

export const TOOL_INFO = [
  {
    name: 'search_variants',
    blurb: 'Search MyVariant.info by rsID, gene symbol, ClinVar condition, or HGVS query across hg19 or hg38.',
  },
  {
    name: 'get_variant_annotation',
    blurb: 'Fetch full variant annotation by HGVS ID including ClinVar, dbSNP, CADD, dbNSFP, and gnomAD frequencies.',
  },
  {
    name: 'get_variant_clinical_significance',
    blurb: 'Extract ClinVar clinical significance, review status, RCV accessions, and conditions for a variant.',
  },
  {
    name: 'get_variant_pathogenicity_scores',
    blurb: 'Retrieve CADD Phred, SIFT, PolyPhen-2, REVEL pathogenicity scores and gnomAD allele frequencies.',
  },
  {
    name: 'search_gene_pathogenic_variants',
    blurb: 'Find ClinVar pathogenic variants in a specific gene symbol such as BRAF, BRCA1, or TP53.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream MyVariant.info error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'search_variants',
    {
      title: 'Search genomic variants on MyVariant.info',
      description:
        'Search MyVariant.info v1 by rsID (e.g. rs121913529), gene symbol, ClinVar condition, or HGVS expression on hg19 or hg38.',
      inputSchema: {
        query: z.string().min(2).describe('Variant search query (e.g. "rs121913529", "BRAF").'),
        assembly: z.string().optional().describe('Genome assembly: "hg19" (default) or "hg38".'),
        limit: z.number().int().min(1).max(30).optional().describe('Maximum variants to return (default 10, max 30).'),
      },
      annotations: { title: 'Search genomic variants on MyVariant.info', ...RO },
    },
    wrap((a: any) => searchVariants(fetchText, a))
  );

  server.registerTool(
    'get_variant_annotation',
    {
      title: 'Get full variant annotation by HGVS ID',
      description:
        'Fetch full MyVariant.info annotation for an HGVS genomic ID (e.g. chr7:g.140453136A>T for BRAF V600E on hg19), including ClinVar, dbSNP, CADD, and gnomAD.',
      inputSchema: {
        hgvs_id: z.string().min(8).describe('HGVS genomic variant ID (e.g. "chr7:g.140453136A>T").'),
        assembly: z.string().optional().describe('Genome assembly: "hg19" (default) or "hg38".'),
      },
      annotations: { title: 'Get full variant annotation by HGVS ID', ...RO },
    },
    wrap((a: any) => getVariantAnnotation(fetchText, a))
  );

  server.registerTool(
    'get_variant_clinical_significance',
    {
      title: 'Get ClinVar clinical significance for a variant',
      description:
        'Retrieve ClinVar clinical significance, review status, RCV accessions, and associated disease conditions for an rsID or HGVS variant.',
      inputSchema: {
        variant_query: z.string().min(3).describe('rsID (e.g. "rs121913529") or HGVS variant ID.'),
        assembly: z.string().optional().describe('Genome assembly: "hg19" (default) or "hg38".'),
      },
      annotations: { title: 'Get ClinVar clinical significance for a variant', ...RO },
    },
    wrap((a: any) => getVariantClinicalSignificance(fetchText, a))
  );

  server.registerTool(
    'get_variant_pathogenicity_scores',
    {
      title: 'Get in-silico pathogenicity scores and gnomAD AF',
      description:
        'Retrieve CADD Phred, SIFT, PolyPhen-2, REVEL pathogenicity predictions and gnomAD exome/genome allele frequencies for a variant.',
      inputSchema: {
        variant_query: z.string().min(3).describe('rsID (e.g. "rs121913529") or HGVS variant ID.'),
        assembly: z.string().optional().describe('Genome assembly: "hg19" (default) or "hg38".'),
      },
      annotations: { title: 'Get in-silico pathogenicity scores and gnomAD AF', ...RO },
    },
    wrap((a: any) => getVariantPathogenicityScores(fetchText, a))
  );

  server.registerTool(
    'search_gene_pathogenic_variants',
    {
      title: 'Search ClinVar pathogenic variants in a gene',
      description:
        'Query ClinVar pathogenic variants mapped to a specific gene symbol (e.g. BRAF, BRCA1, TP53) with CADD scores and disease conditions.',
      inputSchema: {
        gene_symbol: z.string().min(1).describe('HGNC gene symbol (e.g. "BRAF", "BRCA1", "TP53").'),
        assembly: z.string().optional().describe('Genome assembly: "hg19" (default) or "hg38".'),
        limit: z.number().int().min(1).max(30).optional().describe('Maximum variants to return (default 10, max 30).'),
      },
      annotations: { title: 'Search ClinVar pathogenic variants in a gene', ...RO },
    },
    wrap((a: any) => searchGenePathogenicVariants(fetchText, a))
  );

  return server;
}
