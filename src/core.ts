import type { FetchText } from './types.js';

export const REPO = 'myvariant-genomic-variants-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

const API_BASE = 'https://myvariant.info/v1';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

export function normalizeAssembly(raw?: string): 'hg19' | 'hg38' {
  const a = (raw ?? 'hg19').trim().toLowerCase();
  if (a !== 'hg19' && a !== 'hg38') {
    throw new InputError(`Invalid genome assembly "${raw}". Use "hg19" or "hg38".`);
  }
  return a;
}

export function normalizeHgvsId(raw: string): string {
  const id = String(raw ?? '').trim();
  if (!/^chr(?:[1-9]|1\d|2[0-2]|X|Y|MT):g\.\d+/i.test(id)) {
    throw new InputError(`Invalid HGVS variant ID "${raw}". Expected format like "chr7:g.140453136A>T".`);
  }
  return id;
}

function clampLimit(n: number | undefined, def = 10, max = 30): number {
  if (n === undefined || Number.isNaN(n)) return def;
  return Math.max(1, Math.min(max, Math.floor(n)));
}

function normArray<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

function summarizeRcv(clinvar: any) {
  const rcvs = normArray(clinvar?.rcv);
  return rcvs.slice(0, 8).map((r: any) => ({
    accession: r.accession ?? null,
    clinical_significance: r.clinical_significance ?? null,
    review_status: r.review_status ?? null,
    conditions: normArray(r.conditions).map((c: any) => c?.name ?? c).filter(Boolean).slice(0, 4),
    last_evaluated: r.last_evaluated ?? null,
  }));
}

export async function searchVariants(
  fetchText: FetchText,
  args: { query: string; assembly?: string; limit?: number }
) {
  const q = String(args.query ?? '').trim();
  if (q.length < 2) throw new InputError('Search query must be at least 2 characters.');
  const assembly = normalizeAssembly(args.assembly);
  const size = clampLimit(args.limit, 10, 30);
  const params = new URLSearchParams({
    q,
    assembly,
    fields: 'dbsnp.rsid,clinvar.rcv,clinvar.gene.symbol,cadd.phred,dbnsfp.genename,vcf',
    size: String(size),
  });
  const url = `${API_BASE}/query?${params.toString()}`;
  const raw = JSON.parse(await fetchText(url));
  const hits = Array.isArray(raw.hits) ? raw.hits : [];
  const variants = hits.map((h: any) => {
    const rcvs = summarizeRcv(h.clinvar);
    return {
      hgvs_id: h._id ?? null,
      rsid: h.dbsnp?.rsid ?? null,
      gene: h.clinvar?.gene?.symbol ?? h.dbnsfp?.genename ?? null,
      cadd_phred: h.cadd?.phred ?? null,
      vcf: h.vcf ?? null,
      clinvar_significance: rcvs.map((r) => r.clinical_significance).filter(Boolean).slice(0, 3),
    };
  });
  return {
    query: q,
    assembly,
    total_count: raw.total ?? variants.length,
    returned_count: variants.length,
    variants,
    summary: `Found ${raw.total ?? variants.length} variants for "${q}" on ${assembly} (showing ${variants.length}).`,
  };
}

export async function getVariantAnnotation(
  fetchText: FetchText,
  args: { hgvs_id: string; assembly?: string }
) {
  const hgvs = normalizeHgvsId(args.hgvs_id);
  const assembly = normalizeAssembly(args.assembly);
  const fields = 'clinvar,dbsnp.rsid,dbsnp.gene,cadd.phred,cadd.consequence,dbnsfp.genename,dbnsfp.aa,gnomad_exome.af,gnomad_genome.af,vcf';
  const url = `${API_BASE}/variant/${encodeURIComponent(hgvs)}?assembly=${assembly}&fields=${fields}`;
  const raw = JSON.parse(await fetchText(url));
  const rcvs = summarizeRcv(raw.clinvar);
  const gene = raw.clinvar?.gene?.symbol ?? raw.dbnsfp?.genename ?? raw.dbsnp?.gene?.symbol ?? null;
  const sig = rcvs[0]?.clinical_significance ?? null;
  return {
    hgvs_id: raw._id ?? hgvs,
    assembly,
    rsid: raw.dbsnp?.rsid ?? null,
    gene,
    vcf: raw.vcf ?? null,
    cadd_phred: raw.cadd?.phred ?? null,
    consequence: raw.cadd?.consequence ?? null,
    amino_acid_change: raw.dbnsfp?.aa ?? null,
    gnomad_exome_af: raw.gnomad_exome?.af?.af ?? null,
    gnomad_genome_af: raw.gnomad_genome?.af?.af ?? null,
    clinvar_variant_id: raw.clinvar?.variant_id ?? null,
    clinvar_rcv: rcvs,
    summary: `${raw._id ?? hgvs} (${gene ?? 'unknown gene'}, ${raw.dbsnp?.rsid ?? 'no rsID'}): CADD=${raw.cadd?.phred ?? 'n/a'}, ClinVar=${sig ?? 'unclassified'}.`,
  };
}

export async function getVariantClinicalSignificance(
  fetchText: FetchText,
  args: { variant_query: string; assembly?: string }
) {
  const q = String(args.variant_query ?? '').trim();
  if (q.length < 3) throw new InputError('Provide an rsID (e.g. "rs121913529") or HGVS variant ID.');
  const assembly = normalizeAssembly(args.assembly);
  const params = new URLSearchParams({
    q,
    assembly,
    fields: 'clinvar,dbsnp.rsid,dbnsfp.genename,vcf',
    size: '5',
  });
  const url = `${API_BASE}/query?${params.toString()}`;
  const raw = JSON.parse(await fetchText(url));
  const hits = Array.isArray(raw.hits) ? raw.hits : [];
  const records = hits.map((h: any) => ({
    hgvs_id: h._id ?? null,
    rsid: h.dbsnp?.rsid ?? null,
    gene: h.clinvar?.gene?.symbol ?? h.dbnsfp?.genename ?? null,
    clinvar_variant_id: h.clinvar?.variant_id ?? null,
    allele_id: h.clinvar?.allele_id ?? null,
    rcv_records: summarizeRcv(h.clinvar),
  }));
  const top = records[0];
  const topSig = top?.rcv_records?.[0]?.clinical_significance ?? 'none';
  return {
    query: q,
    assembly,
    match_count: records.length,
    records,
    summary: top
      ? `ClinVar lookup for "${q}" matched ${top.hgvs_id} (${top.gene ?? 'unknown'}): ${top.rcv_records.length} RCV record(s), lead significance=${topSig}.`
      : `No ClinVar variant records matched "${q}" on ${assembly}.`,
  };
}

export async function getVariantPathogenicityScores(
  fetchText: FetchText,
  args: { variant_query: string; assembly?: string }
) {
  const q = String(args.variant_query ?? '').trim();
  if (q.length < 3) throw new InputError('Provide an rsID or HGVS variant ID.');
  const assembly = normalizeAssembly(args.assembly);
  const params = new URLSearchParams({
    q,
    assembly,
    fields: 'cadd,dbnsfp.genename,dbnsfp.sift,dbnsfp.polyphen2,dbnsfp.revel,gnomad_exome.af,gnomad_genome.af,dbsnp.rsid',
    size: '5',
  });
  const url = `${API_BASE}/query?${params.toString()}`;
  const raw = JSON.parse(await fetchText(url));
  const hits = Array.isArray(raw.hits) ? raw.hits : [];
  const scores = hits.map((h: any) => ({
    hgvs_id: h._id ?? null,
    rsid: h.dbsnp?.rsid ?? null,
    gene: h.dbnsfp?.genename ?? null,
    cadd_phred: h.cadd?.phred ?? null,
    cadd_rawscore: h.cadd?.rawscore ?? null,
    sift_pred: h.dbnsfp?.sift?.pred ?? null,
    sift_score: h.dbnsfp?.sift?.score ?? null,
    polyphen2_hdiv_pred: h.dbnsfp?.polyphen2?.hdiv?.pred ?? null,
    revel_score: h.dbnsfp?.revel?.score ?? null,
    gnomad_exome_af: h.gnomad_exome?.af?.af ?? null,
    gnomad_genome_af: h.gnomad_genome?.af?.af ?? null,
  }));
  const top = scores[0];
  return {
    query: q,
    assembly,
    match_count: scores.length,
    scores,
    summary: top
      ? `Pathogenicity scores for ${top.hgvs_id} (${top.gene ?? 'unknown'}): CADD Phred=${top.cadd_phred ?? 'n/a'}, gnomAD exome AF=${top.gnomad_exome_af ?? 'n/a'}.`
      : `No pathogenicity score records matched "${q}" on ${assembly}.`,
  };
}

export async function searchGenePathogenicVariants(
  fetchText: FetchText,
  args: { gene_symbol: string; assembly?: string; limit?: number }
) {
  const sym = String(args.gene_symbol ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]{0,29}$/.test(sym)) {
    throw new InputError(`Invalid gene symbol "${args.gene_symbol}". Expected format like "BRAF" or "BRCA1".`);
  }
  const assembly = normalizeAssembly(args.assembly);
  const size = clampLimit(args.limit, 10, 30);
  const params = new URLSearchParams({
    q: `clinvar.gene.symbol:${sym} AND clinvar.rcv.clinical_significance:Pathogenic`,
    assembly,
    fields: 'dbsnp.rsid,clinvar.rcv,cadd.phred,vcf',
    size: String(size),
  });
  const url = `${API_BASE}/query?${params.toString()}`;
  const raw = JSON.parse(await fetchText(url));
  const hits = Array.isArray(raw.hits) ? raw.hits : [];
  const variants = hits.map((h: any) => {
    const rcvs = summarizeRcv(h.clinvar);
    return {
      hgvs_id: h._id ?? null,
      rsid: h.dbsnp?.rsid ?? null,
      cadd_phred: h.cadd?.phred ?? null,
      vcf: h.vcf ?? null,
      conditions: rcvs.flatMap((r) => r.conditions).slice(0, 4),
      review_status: rcvs[0]?.review_status ?? null,
    };
  });
  return {
    gene_symbol: sym,
    assembly,
    total_pathogenic: raw.total ?? variants.length,
    returned_count: variants.length,
    variants,
    summary: `Found ${raw.total ?? variants.length} ClinVar pathogenic variants in ${sym} on ${assembly} (showing ${variants.length}).`,
  };
}
