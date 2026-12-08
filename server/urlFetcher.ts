import dns from 'dns/promises';
import net from 'net';

export interface FetchedArticleResult {
  title: string;
  description: string;
  excerpt: string;
  combinedText: string;
  sourceHost: string;
  finalUrl: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'ip6-localhost',
  'ip6-loopback',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIpv4(clean);
  }
  if (net.isIPv6(clean)) {
    if (clean === '::1' || clean === '::') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    }
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(clean)) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/i.test(clean)) return true; // link-local fe80::/10
    if (/^ff[0-9a-f]{2}:/i.test(clean)) return true; // multicast
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Private or internal network addresses cannot be fetched.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses cannot be fetched.');
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`Could not resolve hostname "${host}".`);
  }

  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error('Target domain resolves to a restricted network address.');
  }

  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;|&mdash;/gi, '-')
    .replace(/&hellip;/gi, '...')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reA = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
      'i',
    );
    const reB = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
      'i',
    );
    const match = html.match(reA) || html.match(reB);
    if (match?.[1]) {
      const cleaned = stripTags(match[1]);
      if (cleaned) return cleaned;
    }
  }
  return '';
}

function collectJsonLdNodes(value: unknown, out: Array<Record<string, unknown>>): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) collectJsonLdNodes(item, out);
    return;
  }
  const obj = value as Record<string, unknown>;
  out.push(obj);
  if (obj['@graph']) {
    collectJsonLdNodes(obj['@graph'], out);
  }
}

function extractJsonLdArticle(html: string): { title: string; description: string; body: string } {
  let title = '';
  let description = '';
  let body = '';

  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = m[1]?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const nodes: Array<Record<string, unknown>> = [];
      collectJsonLdNodes(parsed, nodes);
      for (const node of nodes) {
        const rawType = node['@type'];
        const types = Array.isArray(rawType) ? rawType.map(String) : rawType ? [String(rawType)] : [];
        const isArticle = types.some((t) =>
          /Article|NewsArticle|ReportageNewsArticle|LiveBlogPosting|BlogPosting/i.test(t),
        );
        if (!isArticle && typeof node.articleBody !== 'string') continue;

        if (!title && typeof node.headline === 'string') {
          title = stripTags(node.headline);
        }
        if (!description && typeof node.description === 'string') {
          description = stripTags(node.description);
        }
        if (typeof node.articleBody === 'string') {
          const cleanedBody = stripTags(node.articleBody);
          if (cleanedBody.length > body.length) {
            body = cleanedBody;
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return { title, description, body };
}

function extractReadableArticle(html: string): { title: string; description: string; excerpt: string } {
  const jsonLd = extractJsonLdArticle(html);
  const ogTitle = extractMetaContent(html, ['og:title', 'twitter:title']);
  const rawTitleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = ogTitle || jsonLd.title || (rawTitleMatch ? stripTags(rawTitleMatch[1]) : '');
  const description =
    extractMetaContent(html, ['og:description', 'description', 'twitter:description']) ||
    jsonLd.description;

  const cleanedHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ');

  const articleMatch =
    cleanedHtml.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    cleanedHtml.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  const scopeHtml = articleMatch ? articleMatch[1] : cleanedHtml;

  const paragraphs: string[] = [];
  for (const pm of scopeHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = stripTags(pm[1]);
    if (text.length >= 40) {
      paragraphs.push(text);
    }
    if (paragraphs.join(' ').length >= 2600) break;
  }

  const domExcerpt = (paragraphs.length ? paragraphs.join('\n\n') : stripTags(scopeHtml)).slice(0, 2600);
  const excerpt =
    jsonLd.body.length >= 120 && jsonLd.body.length >= domExcerpt.length * 0.6
      ? jsonLd.body.slice(0, 2600)
      : domExcerpt;
  return { title, description, excerpt };
}

async function readLimitedText(res: Response, maxBytes = 1_500_000): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

async function fetchWithRedirects(startUrl: URL, userAgent: string): Promise<{ response: Response; finalUrl: URL }> {
  let currentUrl = startUrl;
  let response: Response | null = null;

  for (let hop = 0; hop <= 3; hop++) {
    response = await fetch(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
        'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('The article URL returned an empty redirect.');
      }
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = await assertSafePublicUrl(nextRaw);
      continue;
    }
    break;
  }

  if (!response) {
    throw new Error('Could not reach the article page.');
  }

  return { response, finalUrl: currentUrl };
}

export async function fetchNewsArticleFromUrl(rawUrl: string): Promise<FetchedArticleResult> {
  const initialUrl = await assertSafePublicUrl(rawUrl);
  let { response, finalUrl: currentUrl } = await fetchWithRedirects(
    initialUrl,
    'AIMFNA/2.0 (Article Verification Fetcher)',
  );

  // Some news publishers return 403/406 to custom bot User-Agents; retry once with standard browser headers
  if (response.status === 403 || response.status === 406) {
    ({ response, finalUrl: currentUrl } = await fetchWithRedirects(
      initialUrl,
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    ));
  }

  if (!response.ok) {
    throw new Error(`Could not fetch the article page (HTTP ${response.status || 'error'}). Some publishers block automated readers—paste the headline or excerpt directly.`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (
    contentType &&
    !contentType.includes('text/html') &&
    !contentType.includes('application/xhtml+xml') &&
    !contentType.includes('text/plain')
  ) {
    throw new Error('That link does not point to a readable web article.');
  }

  const rawBody = await readLimitedText(response);
  const isPlain = contentType.includes('text/plain');
  const { title, description, excerpt } = isPlain
    ? { title: '', description: '', excerpt: rawBody.trim().slice(0, 2600) }
    : extractReadableArticle(rawBody);

  const combinedParts = [
    title,
    description && description !== title ? description : '',
    excerpt && excerpt !== description ? excerpt : '',
  ].filter(Boolean);

  const combinedText = combinedParts.join('\n\n').slice(0, 3600).trim();
  if (combinedText.length < 20) {
    throw new Error('Could not extract enough readable article text from that link. Please paste the headline or text directly.');
  }

  return {
    title: title || currentUrl.hostname,
    description,
    excerpt,
    combinedText,
    sourceHost: currentUrl.hostname.replace(/^www\./, ''),
    finalUrl: currentUrl.toString(),
  };
}
