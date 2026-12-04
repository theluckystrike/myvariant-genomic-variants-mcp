# myvariant-genomic-variants-mcp

Zero-key MyVariant.info v1 genomic variants server over Model Context Protocol (MCP). Clinical geneticists, oncology bioinformatics teams, and variant interpretation pipelines can query `myvariant.info/v1` for HGVS and rsID variant annotations, ClinVar clinical significance, dbSNP identifiers, CADD and dbNSFP pathogenicity scores, and gnomAD allele frequencies without an API key or account. It works over Streamable HTTP right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free Cloudflare Worker endpoint.

```text
https://myvariant-genomic-variants-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `search_variants` | Search MyVariant.info by rsID, gene symbol, ClinVar condition, or HGVS query on hg19 or hg38 |
| `get_variant_annotation` | Fetch full variant annotation by HGVS ID with ClinVar, dbSNP, CADD, dbNSFP, and gnomAD frequencies |
| `get_variant_clinical_significance` | Extract ClinVar clinical significance, review status, RCV accessions, and disease conditions |
| `get_variant_pathogenicity_scores` | Retrieve CADD Phred, SIFT, PolyPhen-2, and REVEL scores alongside gnomAD population frequencies |
| `search_gene_pathogenic_variants` | Find ClinVar pathogenic variants in a specific gene such as `BRAF`, `BRCA1`, or `TP53` |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "myvariant-genomic-variants": {
      "url": "https://myvariant-genomic-variants-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `https://myvariant.info/v1/` with `Accept: application/json`, a clear `User-Agent` header (`mcpstamp-myvariant/1.0`), and automatic retry on transient network or 5xx faults. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream errors don't stay cached. All five tools declare read-only, non-destructive, idempotent, open-world annotations.

## More MCP servers and readiness check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.myvariant-genomic-variants-mcp) with hosted commercial servers and priority endpoints.
