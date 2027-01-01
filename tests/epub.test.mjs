import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanText,
  decodeXmlBytes,
  guessMime,
  hasContentDrm,
  isDangerousUrl,
  resolvePath,
  sanitizeInlineStyle,
} from '../docs/lib/epub.js';
import { I18N, translate } from '../docs/lib/i18n.js';

test('resolvePath resolves sibling, nested, parent, absolute, and percent-encoded paths', () => {
  assert.equal(resolvePath('OEBPS/content.opf', 'text/ch1.xhtml'), 'OEBPS/text/ch1.xhtml');
  assert.equal(resolvePath('OEBPS/text/ch1.xhtml', '../images/fig1.png'), 'OEBPS/images/fig1.png');
  assert.equal(resolvePath('OEBPS/text/ch1.xhtml', 'ch2.xhtml#sec-2?v=1'), 'OEBPS/text/ch2.xhtml');
  assert.equal(resolvePath('OEBPS/text/ch1.xhtml', '/images/cover.jpg'), 'images/cover.jpg');
  assert.equal(resolvePath('OEBPS/content.opf', 'ch%201.xhtml'), 'OEBPS/ch 1.xhtml');
});

test('guessMime identifies common EPUB image formats', () => {
  assert.equal(guessMime('cover.jpg'), 'image/jpeg');
  assert.equal(guessMime('fig.PNG'), 'image/png');
  assert.equal(guessMime('diagram.svg'), 'image/svg+xml');
  assert.equal(guessMime('photo.webp'), 'image/webp');
  assert.equal(guessMime('blob.bin'), 'application/octet-stream');
});

test('isDangerousUrl blocks script/vbscript/html/svg-data URLs and allows safe links & raster data URIs', () => {
  assert.equal(isDangerousUrl('javascript:alert(1)'), true);
  assert.equal(isDangerousUrl('  JaVa\tScRiPt:alert(1)'), true);
  assert.equal(isDangerousUrl('vbscript:msgbox(1)'), true);
  assert.equal(isDangerousUrl('data:text/html,<script>alert(1)</script>'), true);
  assert.equal(isDangerousUrl('data:image/svg+xml;base64,PHN2Zz4='), true);

  assert.equal(isDangerousUrl('https://example.com/book'), false);
  assert.equal(isDangerousUrl('#chapter-2'), false);
  assert.equal(isDangerousUrl('ch2.xhtml'), false);
  assert.equal(isDangerousUrl('data:image/png;base64,iVBORw0KGgo='), false);
});

test('sanitizeInlineStyle preserves safe typography and strips hostile colors, fixed widths, and CSS expressions', () => {
  assert.equal(
    sanitizeInlineStyle(
      'color: #000; background-color: #fff; width: 900px; position: fixed; text-align: center; font-weight: 600; font-style: italic;',
    ),
    'text-align: center; font-weight: 600; font-style: italic',
  );
  assert.equal(
    sanitizeInlineStyle('text-align: expression(alert(1)); margin-top: url(javascript:1)'),
    '',
  );
});

test('cleanText collapses whitespace and truncates cleanly', () => {
  assert.equal(cleanText('  hello \n\t  world  '), 'hello world');
  assert.equal(cleanText('abcdefghij', 5), 'abcde…');
});

test('decodeXmlBytes handles UTF-8 BOM, UTF-16LE BOM, and legacy GBK Chinese bytes', () => {
  const utf8Bom = new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from('<p>你好</p>', 'utf8')]);
  assert.equal(decodeXmlBytes(utf8Bom), '<p>你好</p>');

  const utf16le = new Uint8Array([0xff, 0xfe, ...Buffer.from('<p>OK</p>', 'utf16le')]);
  assert.equal(decodeXmlBytes(utf16le), '<p>OK</p>');

  // Legacy GBK bytes for "<p>中文</p>" (中=D6 D0, 文=CE C4)
  const gbk = new Uint8Array([0x3c, 0x70, 0x3e, 0xd6, 0xd0, 0xce, 0xc4, 0x3c, 0x2f, 0x70, 0x3e]);
  assert.equal(decodeXmlBytes(gbk), '<p>中文</p>');
});

test('hasContentDrm flags encrypted XHTML chapters while ignoring standard font obfuscation', () => {
  const fontOnly = `
    <encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"
      xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
      <enc:EncryptedData>
        <enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/>
        <enc:CipherData><enc:CipherReference URI="OEBPS/fonts/serif.otf"/></enc:CipherData>
      </enc:EncryptedData>
    </encryption>
  `;
  assert.equal(hasContentDrm(fontOnly), false);

  const drmChapter = `
    <encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"
      xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
      <enc:EncryptedData>
        <enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/>
        <enc:CipherData><enc:CipherReference URI="OEBPS/text/ch1.xhtml"/></enc:CipherData>
      </enc:EncryptedData>
    </encryption>
  `;
  assert.equal(hasContentDrm(drmChapter), true);
});

test('I18N zh and en dictionaries have identical key sets and interpolate placeholders', () => {
  const zhKeys = Object.keys(I18N.zh).sort();
  const enKeys = Object.keys(I18N.en).sort();
  assert.deepEqual(zhKeys, enKeys);
  assert.equal(translate('en', 'countBooks', { count: 4 }), '4 books');
  assert.equal(translate('zh', 'countBooks', { count: 4 }), '4 本书');
});
