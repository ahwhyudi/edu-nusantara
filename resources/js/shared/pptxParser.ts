import JSZip from 'jszip';

export interface ParsedPptxSlide {
  pageNumber: number;
  title: string;
  bodyText: string;
  width: number;
  height: number;
  aspectRatio: number;
  bgColor: string;
  svg: string;
}

export interface ParsedPptxResult {
  slideWidth: number;
  slideHeight: number;
  slides: ParsedPptxSlide[];
}

interface TextRun {
  text: string;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  color: string;
  fontFamily: string;
}

interface TextParagraph {
  align: 'left' | 'center' | 'right';
  bullet: string;
  runs: TextRun[];
}

const DEFAULT_WIDTH_EMU = 12192000; // 16:9 standard PowerPoint (13.333 in * 914400)
const DEFAULT_HEIGHT_EMU = 6858000; // 7.5 in * 914400
const VIEWBOX_BASE_WIDTH = 1280;

const DEFAULT_THEME_COLORS: Record<string, string> = {
  dk1: '#0F172A',
  lt1: '#FFFFFF',
  dk2: '#1E293B',
  lt2: '#F8FAFC',
  tx1: '#0F172A',
  tx2: '#475569',
  bg1: '#FFFFFF',
  bg2: '#F1F5F9',
  accent1: '#4F46E5',
  accent2: '#0EA5E9',
  accent3: '#10B981',
  accent4: '#F59E0B',
  accent5: '#EC4899',
  accent6: '#8B5CF6',
};

export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&');
}

function getAttr(tagAttrs: string, attrName: string): string | undefined {
  const regex = new RegExp(`(?:^|\\s)${attrName}=["']([^"']*)["']`, 'i');
  const match = regex.exec(tagAttrs);
  return match ? decodeXmlEntities(match[1]) : undefined;
}

function parseThemeColors(themeXml: string | null): Record<string, string> {
  const colors = { ...DEFAULT_THEME_COLORS };
  if (!themeXml) return colors;

  const clrSchemeMatch = /<a:clrScheme[^>]*>([\s\S]*?)<\/a:clrScheme>/i.exec(themeXml);
  if (!clrSchemeMatch) return colors;

  const keys = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
  for (const key of keys) {
    const blockRegex = new RegExp(`<a:${key}[^>]*>([\\s\\S]*?)<\\/a:${key}>`, 'i');
    const block = blockRegex.exec(clrSchemeMatch[1]);
    if (!block) continue;
    const srgb = /<a:srgbClr[^>]*val=["']([0-9a-fA-F]{6})["']/i.exec(block[1]);
    const sys = /<a:sysClr[^>]*lastClr=["']([0-9a-fA-F]{6})["']/i.exec(block[1]);
    const hex = srgb?.[1] || sys?.[1];
    if (hex) {
      colors[key] = `#${hex.toUpperCase()}`;
    }
  }
  colors.tx1 = colors.dk1;
  colors.tx2 = colors.dk2;
  colors.bg1 = colors.lt1;
  colors.bg2 = colors.lt2;
  return colors;
}

function applyLumAdjustment(hex: string, blockXml: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  let r = parseInt(clean.slice(0, 2), 16);
  let g = parseInt(clean.slice(2, 4), 16);
  let b = parseInt(clean.slice(4, 6), 16);

  const lumModMatch = /<a:lumMod[^>]*val=["'](\d+)["']/i.exec(blockXml);
  const lumOffMatch = /<a:lumOff[^>]*val=["'](\d+)["']/i.exec(blockXml);
  const mod = lumModMatch ? parseInt(lumModMatch[1], 10) / 100000 : 1;
  const off = lumOffMatch ? parseInt(lumOffMatch[1], 10) / 100000 : 0;

  if (mod !== 1 || off !== 0) {
    r = Math.max(0, Math.min(255, Math.round(r * mod + 255 * off)));
    g = Math.max(0, Math.min(255, Math.round(g * mod + 255 * off)));
    b = Math.max(0, Math.min(255, Math.round(b * mod + 255 * off)));
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  }
  return hex;
}

function resolveColor(xmlFragment: string, theme: Record<string, string>): string | null {
  const srgb = /<a:srgbClr[^>]*val=["']([0-9a-fA-F]{6})["'][^>]*>([\s\S]*?)<\/a:srgbClr>|<a:srgbClr[^>]*val=["']([0-9a-fA-F]{6})["'][^>]*\/>/i.exec(
    xmlFragment
  );
  if (srgb) {
    const val = srgb[1] || srgb[3];
    return applyLumAdjustment(`#${val.toUpperCase()}`, srgb[2] || '');
  }

  const scheme = /<a:schemeClr[^>]*val=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a:schemeClr>|<a:schemeClr[^>]*val=["']([^"']+)["'][^>]*\/>/i.exec(
    xmlFragment
  );
  if (scheme) {
    const key = scheme[1] || scheme[3];
    const base = theme[key] || theme.dk1;
    return applyLumAdjustment(base, scheme[2] || '');
  }

  return null;
}

function extractBalancedBlocks(xml: string, tagName: string): string[] {
  const blocks: string[] = [];
  const openTag = `<${tagName}`;
  const closeTag = `</${tagName}>`;
  let cursor = 0;

  while (cursor < xml.length) {
    const start = xml.indexOf(openTag, cursor);
    if (start === -1) break;
    const afterOpen = xml[start + openTag.length];
    if (afterOpen !== '>' && afterOpen !== ' ' && afterOpen !== '\n' && afterOpen !== '\r' && afterOpen !== '\t' && afterOpen !== '/') {
      cursor = start + openTag.length;
      continue;
    }

    let depth = 1;
    let pos = start + openTag.length;
    while (pos < xml.length && depth > 0) {
      const nextOpen = xml.indexOf(openTag, pos);
      const nextClose = xml.indexOf(closeTag, pos);
      if (nextClose === -1) break;

      if (nextOpen !== -1 && nextOpen < nextClose) {
        const ch = xml[nextOpen + openTag.length];
        if (ch === '>' || ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t') {
          depth += 1;
        }
        pos = nextOpen + openTag.length;
      } else {
        depth -= 1;
        pos = nextClose + closeTag.length;
      }
    }

    if (depth === 0) {
      blocks.push(xml.slice(start, pos));
      cursor = pos;
    } else {
      break;
    }
  }

  return blocks;
}

function parseTransform(xml: string, scaleX: number, scaleY: number): { x: number; y: number; w: number; h: number } | null {
  const xfrmMatch = /<(?:a|p):xfrm[^>]*>([\s\S]*?)<\/(?:a|p):xfrm>/i.exec(xml);
  if (!xfrmMatch) return null;
  const offMatch = /<a:off([^>]*)\/?>/i.exec(xfrmMatch[1]);
  const extMatch = /<a:ext([^>]*)\/?>/i.exec(xfrmMatch[1]);
  if (!offMatch || !extMatch) return null;

  const x = Number(getAttr(offMatch[1], 'x') ?? 0) * scaleX;
  const y = Number(getAttr(offMatch[1], 'y') ?? 0) * scaleY;
  const w = Number(getAttr(extMatch[1], 'cx') ?? 0) * scaleX;
  const h = Number(getAttr(extMatch[1], 'cy') ?? 0) * scaleY;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}

function parseTextBody(spXml: string, theme: Record<string, string>, isDarkBg: boolean): TextParagraph[] {
  const txBodyMatch = /<p:txBody[^>]*>([\s\S]*?)<\/p:txBody>/i.exec(spXml);
  if (!txBodyMatch) return [];

  const phMatch = /<p:ph([^>]*)\/?>/i.exec(spXml);
  const phType = phMatch ? getAttr(phMatch[1], 'type') || '' : '';
  const defaultFontSizePt = phType === 'title' || phType === 'ctrTitle' ? 32 : phType === 'subTitle' ? 20 : 18;
  const defaultColor = isDarkBg ? '#F8FAFC' : theme.tx1 || '#0F172A';

  const paragraphs: TextParagraph[] = [];
  const pBlocks = extractBalancedBlocks(txBodyMatch[1], 'a:p');

  for (const pBlock of pBlocks) {
    const pPrMatch = /<a:pPr([^>]*)>([\s\S]*?)<\/a:pPr>|<a:pPr([^>]*)\/>/i.exec(pBlock);
    const pPrAttrs = pPrMatch ? pPrMatch[1] || pPrMatch[3] || '' : '';
    const pPrBody = pPrMatch?.[2] || '';
    const algn = getAttr(pPrAttrs, 'algn');
    const align: TextParagraph['align'] =
      algn === 'ctr' || phType === 'ctrTitle' ? 'center' : algn === 'r' ? 'right' : 'left';

    let bullet = '';
    const buCharMatch = /<a:buChar([^>]*)\/?>/i.exec(pPrBody);
    const hasBuNone = /<a:buNone\s*\/>/i.test(pPrBody);
    if (!hasBuNone && buCharMatch) {
      bullet = `${getAttr(buCharMatch[1], 'char') || '•'} `;
    } else if (!hasBuNone && /<a:buAutoNum/i.test(pPrBody)) {
      bullet = '• ';
    }

    const runs: TextRun[] = [];
    const runRegex = /<a:(?:r|fld)[^>]*>([\s\S]*?)<\/a:(?:r|fld)>/gi;
    let rMatch: RegExpExecArray | null;

    while ((rMatch = runRegex.exec(pBlock)) !== null) {
      const rInner = rMatch[1];
      const tMatch = /<a:t[^>]*>([\s\S]*?)<\/a:t>/i.exec(rInner);
      if (!tMatch) continue;
      const text = decodeXmlEntities(tMatch[1]);
      if (!text) continue;

      const rPrMatch = /<a:rPr([^>]*)>([\s\S]*?)<\/a:rPr>|<a:rPr([^>]*)\/>/i.exec(rInner);
      const rPrAttrs = rPrMatch ? rPrMatch[1] || rPrMatch[3] || '' : '';
      const rPrBody = rPrMatch?.[2] || '';

      const szAttr = getAttr(rPrAttrs, 'sz');
      const fontSizePt = szAttr ? Math.max(8, Math.min(96, Number(szAttr) / 100)) : defaultFontSizePt;
      const bold = getAttr(rPrAttrs, 'b') === '1' || phType === 'title' || phType === 'ctrTitle';
      const italic = getAttr(rPrAttrs, 'i') === '1';

      const solidFillMatch = /<a:solidFill[^>]*>([\s\S]*?)<\/a:solidFill>/i.exec(rPrBody);
      const color = (solidFillMatch ? resolveColor(solidFillMatch[1], theme) : null) || defaultColor;
      const latinMatch = /<a:latin([^>]*)\/?>/i.exec(rPrBody);
      const fontFamily = getAttr(latinMatch?.[1] || '', 'typeface') || 'Plus Jakarta Sans, Inter, Arial, sans-serif';

      runs.push({ text, fontSizePt, bold, italic, color, fontFamily });
    }

    if (runs.length > 0) {
      paragraphs.push({ align, bullet, runs });
    }
  }

  return paragraphs;
}

function wrapLines(text: string, maxCharsPerLine: number): string[] {
  const safeMax = Math.max(8, maxCharsPerLine);
  const result: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const words = rawLine.trim().split(/\s+/);
    if (words.length === 0 || (words.length === 1 && words[0] === '')) {
      result.push('');
      continue;
    }
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= safeMax) {
        current += ` ${w}`;
      } else {
        result.push(current);
        current = w;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

function guessImageMime(fileName: string): string | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return null;
}

function isHexDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

function parseRelationships(relsXml: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!relsXml) return map;
  const relRegex = /<Relationship([^>]*)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = relRegex.exec(relsXml)) !== null) {
    const attrs = match[1];
    const id = getAttr(attrs, 'Id');
    const target = getAttr(attrs, 'Target');
    if (id && target) {
      map.set(id, target);
    }
  }
  return map;
}

function resolveSlideZipTarget(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = `${baseDir}/${target}`.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

async function getOrderedSlidePaths(zip: JSZip): Promise<string[]> {
  const presFile = zip.file('ppt/presentation.xml');
  const presRelsFile = zip.file('ppt/_rels/presentation.xml.rels');

  if (presFile && presRelsFile) {
    const presXml = await presFile.async('string');
    const relsMap = parseRelationships(await presRelsFile.async('string'));
    const sldIdRegex = /<p:sldId([^>]*)\/?>/gi;
    const ordered: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = sldIdRegex.exec(presXml)) !== null) {
      const rId = getAttr(match[1], 'r:id');
      if (!rId) continue;
      const target = relsMap.get(rId);
      if (!target) continue;
      const fullPath = resolveSlideZipTarget('ppt', target);
      if (zip.file(fullPath)) {
        ordered.push(fullPath);
      }
    }
    if (ordered.length > 0) return ordered;
  }

  return Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(/\d+/.exec(a)?.[0] ?? '0', 10);
      const numB = parseInt(/\d+/.exec(b)?.[0] ?? '0', 10);
      return numA - numB;
    });
}

export async function parsePptxToSvgSlides(buffer: Buffer | Uint8Array): Promise<ParsedPptxResult> {
  const zip = await JSZip.loadAsync(buffer);
  const presXml = (await zip.file('ppt/presentation.xml')?.async('string')) ?? '';
  const themeXml = (await zip.file('ppt/theme/theme1.xml')?.async('string')) ?? null;
  const masterXml = (await zip.file('ppt/slideMasters/slideMaster1.xml')?.async('string')) ?? null;
  const theme = parseThemeColors(themeXml);

  const sldSzMatch = /<p:sldSz([^>]*)\/?>/i.exec(presXml);
  const widthEmu = Number(getAttr(sldSzMatch?.[1] || '', 'cx') ?? DEFAULT_WIDTH_EMU) || DEFAULT_WIDTH_EMU;
  const heightEmu = Number(getAttr(sldSzMatch?.[1] || '', 'cy') ?? DEFAULT_HEIGHT_EMU) || DEFAULT_HEIGHT_EMU;

  const slideWidth = VIEWBOX_BASE_WIDTH;
  const slideHeight = Math.max(400, Math.round((VIEWBOX_BASE_WIDTH * heightEmu) / widthEmu));
  const scaleX = slideWidth / widthEmu;
  const scaleY = slideHeight / heightEmu;
  // PowerPoint standard 13.333 in = 960 pt at 72dpi; our viewBox is 1280px wide -> factor ~1.333
  const ptToPx = slideWidth / (widthEmu / 12700);

  const masterBgMatch = masterXml ? /<p:bg[^>]*>([\s\S]*?)<\/p:bg>/i.exec(masterXml) : null;
  const masterBgColor = masterBgMatch ? resolveColor(masterBgMatch[1], theme) : null;

  const slidePaths = await getOrderedSlidePaths(zip);
  if (slidePaths.length === 0) {
    throw new Error('File PPTX tidak memiliki slide yang dapat dibaca.');
  }

  const slides: ParsedPptxSlide[] = [];

  for (let idx = 0; idx < slidePaths.length; idx += 1) {
    const slidePath = slidePaths[idx];
    const slideXml = await zip.file(slidePath)!.async('string');
    const fileBase = slidePath.split('/').pop()!;
    const relsPath = `ppt/slides/_rels/${fileBase}.rels`;
    const relsMap = parseRelationships((await zip.file(relsPath)?.async('string')) ?? null);

    // Resolve background color
    const slideBgMatch = /<p:bg[^>]*>([\s\S]*?)<\/p:bg>/i.exec(slideXml);
    const bgColor =
      (slideBgMatch ? resolveColor(slideBgMatch[1], theme) : null) ||
      masterBgColor ||
      '#FFFFFF';
    const darkBg = isHexDark(bgColor);

    const svgNodes: string[] = [];
    svgNodes.push(`<rect x="0" y="0" width="${slideWidth}" height="${slideHeight}" fill="${escapeXml(bgColor)}" />`);

    const spTreeMatch = /<p:spTree[^>]*>([\s\S]*?)<\/p:spTree>/i.exec(slideXml);
    const spTreeBody = spTreeMatch?.[1] || slideXml;

    // Extract images (<p:pic>) and shapes (<p:sp>) in document order
    const elementRegex = /<p:(pic|sp)(?:\s|>)/gi;
    const collectedTextLines: string[] = [];
    let slideTitle = '';

    // Parse shapes & pictures via balanced blocks
    const pics = extractBalancedBlocks(spTreeBody, 'p:pic');
    const shapes = extractBalancedBlocks(spTreeBody, 'p:sp');
    // Keep document order by index in spTreeBody
    const orderedItems: Array<{ pos: number; kind: 'pic' | 'sp'; xml: string }> = [];
    let searchFrom = 0;
    for (const pic of pics) {
      const pos = spTreeBody.indexOf(pic, searchFrom);
      orderedItems.push({ pos: pos === -1 ? 0 : pos, kind: 'pic', xml: pic });
    }
    searchFrom = 0;
    for (const sp of shapes) {
      const pos = spTreeBody.indexOf(sp, searchFrom);
      orderedItems.push({ pos: pos === -1 ? 0 : pos, kind: 'sp', xml: sp });
    }
    orderedItems.sort((a, b) => a.pos - b.pos);
    void elementRegex;

    for (const item of orderedItems) {
      if (item.kind === 'pic') {
        const box = parseTransform(item.xml, scaleX, scaleY);
        const blipMatch = /<a:blip([^>]*)\/?>/i.exec(item.xml);
        const rEmbed = getAttr(blipMatch?.[1] || '', 'r:embed');
        if (!box || !rEmbed) continue;
        const relTarget = relsMap.get(rEmbed);
        if (!relTarget) continue;
        const mediaPath = resolveSlideZipTarget('ppt/slides', relTarget);
        const mediaFile = zip.file(mediaPath);
        if (!mediaFile) continue;
        const mime = guessImageMime(mediaPath);
        if (!mime) continue;
        const base64 = await mediaFile.async('base64');
        svgNodes.push(
          `<image x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h.toFixed(1)}" preserveAspectRatio="xMidYMid meet" href="data:${mime};base64,${base64}" />`
        );
        continue;
      }

      // Shape / TextBox (<p:sp>)
      const box = parseTransform(item.xml, scaleX, scaleY);
      if (!box) continue;

      const spPrMatch = /<p:spPr[^>]*>([\s\S]*?)<\/p:spPr>/i.exec(item.xml);
      const spPrBody = spPrMatch?.[1] || '';
      const hasNoFill = /<a:noFill\s*\/>/i.test(spPrBody);
      const solidFillMatch = !hasNoFill ? /<a:solidFill[^>]*>([\s\S]*?)<\/a:solidFill>/i.exec(spPrBody) : null;
      const shapeFill = solidFillMatch ? resolveColor(solidFillMatch[1], theme) : null;

      const lnMatch = /<a:ln([^>]*)>([\s\S]*?)<\/a:ln>/i.exec(spPrBody);
      const lnHasNoFill = lnMatch ? /<a:noFill\s*\/>/i.test(lnMatch[2]) : true;
      const strokeColor = !lnHasNoFill && lnMatch ? resolveColor(lnMatch[2], theme) : null;
      const strokeWidthEmu = lnMatch ? Number(getAttr(lnMatch[1], 'w') ?? 12700) : 0;
      const strokeWidth = strokeColor ? Math.max(1, strokeWidthEmu * scaleX) : 0;

      const isEllipse = /prst=["']ellipse["']/i.test(spPrBody);
      const isRoundRect = /prst=["']roundRect["']/i.test(spPrBody);

      if (shapeFill || strokeColor) {
        if (isEllipse) {
          svgNodes.push(
            `<ellipse cx="${(box.x + box.w / 2).toFixed(1)}" cy="${(box.y + box.h / 2).toFixed(1)}" rx="${(box.w / 2).toFixed(1)}" ry="${(box.h / 2).toFixed(1)}" fill="${escapeXml(shapeFill || 'none')}" ${strokeColor ? `stroke="${escapeXml(strokeColor)}" stroke-width="${strokeWidth.toFixed(1)}"` : ''} />`
          );
        } else {
          const rxAttr = isRoundRect ? ` rx="${Math.min(18, Math.min(box.w, box.h) * 0.15).toFixed(1)}"` : '';
          svgNodes.push(
            `<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h.toFixed(1)}"${rxAttr} fill="${escapeXml(shapeFill || 'none')}" ${strokeColor ? `stroke="${escapeXml(strokeColor)}" stroke-width="${strokeWidth.toFixed(1)}"` : ''} />`
          );
        }
      }

      const shapeIsDark = shapeFill ? isHexDark(shapeFill) : darkBg;
      const paragraphs = parseTextBody(item.xml, theme, shapeIsDark);
      if (paragraphs.length === 0) continue;

      const phMatch = /<p:ph([^>]*)\/?>/i.exec(item.xml);
      const phType = phMatch ? getAttr(phMatch[1], 'type') || '' : '';

      const padX = Math.min(14, box.w * 0.04);
      const padY = Math.min(12, box.h * 0.06);
      let cursorY = box.y + padY;

      for (const p of paragraphs) {
        const fullParaText = `${p.bullet}${p.runs.map((r) => r.text).join('')}`.trim();
        if (!fullParaText) continue;

        collectedTextLines.push(fullParaText);
        if (!slideTitle && (phType === 'title' || phType === 'ctrTitle' || collectedTextLines.length === 1)) {
          slideTitle = fullParaText;
        }

        const leadRun = p.runs[0];
        const fontPx = Math.max(12, Math.min(92, Math.round(leadRun.fontSizePt * ptToPx)));
        const lineHeight = Math.round(fontPx * 1.28);
        const approxCharWidth = fontPx * 0.54;
        const usableWidth = Math.max(40, box.w - padX * 2);
        const maxChars = Math.floor(usableWidth / approxCharWidth);
        const lines = wrapLines(fullParaText, maxChars);

        const textAnchor = p.align === 'center' ? 'middle' : p.align === 'right' ? 'end' : 'start';
        const anchorX =
          p.align === 'center'
            ? box.x + box.w / 2
            : p.align === 'right'
            ? box.x + box.w - padX
            : box.x + padX;

        for (const line of lines) {
          if (cursorY + fontPx > box.y + box.h + 10) break;
          cursorY += lineHeight;
          if (!line) continue;
          svgNodes.push(
            `<text x="${anchorX.toFixed(1)}" y="${(cursorY - lineHeight * 0.22).toFixed(1)}" text-anchor="${textAnchor}" font-family="${escapeXml(leadRun.fontFamily)}" font-size="${fontPx}" font-weight="${leadRun.bold ? '700' : '400'}" font-style="${leadRun.italic ? 'italic' : 'normal'}" fill="${escapeXml(leadRun.color)}">${escapeXml(line)}</text>`
          );
        }
        cursorY += Math.round(fontPx * 0.28);
      }
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${slideWidth}" height="${slideHeight}" viewBox="0 0 ${slideWidth} ${slideHeight}">${svgNodes.join('')}</svg>`;
    const fallbackTitle = `Slide ${idx + 1}`;
    const cleanTitle = (slideTitle || fallbackTitle).slice(0, 150);
    const bodyLines = collectedTextLines.filter((l) => l !== cleanTitle);

    slides.push({
      pageNumber: idx + 1,
      title: cleanTitle,
      bodyText: bodyLines.join('\n').slice(0, 3800) || cleanTitle,
      width: slideWidth,
      height: slideHeight,
      aspectRatio: Number((slideWidth / slideHeight).toFixed(4)),
      bgColor,
      svg,
    });
  }

  return {
    slideWidth,
    slideHeight,
    slides,
  };
}
