const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
function csv(rows) {
  return (
    'Description,GBP\r\n' +
    rows
      .map(
        ([label, n]) =>
          '"' + label.replaceAll('"', '""') + '",' + (n === undefined ? '' : (n / 100).toFixed(2)),
      )
      .join('\r\n') +
    '\r\n'
  );
}
async function pdf(rows) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.14, 0.22),
    teal = rgb(0.02, 0.37, 0.34);
  let page,
    y = 0;
  for (const [label, n] of rows) {
    const heading = n === undefined;
    if (
      y <
      (label.startsWith('Income Tax and Class 4')
        ? 340
        : label.startsWith('Vehicle comparison')
          ? 240
          : heading
            ? 88
            : 60)
    ) {
      page = doc.addPage([595, 842]);
      page.drawRectangle({ x: 0, y: 774, width: 595, height: 68, color: ink });
      page.drawText(rows[0][0], { x: 44, y: 799, font: bold, size: 18, color: rgb(1, 1, 1) });
      page.drawText(
        'SELF ASSESSMENT     /     ESTIMATE ONLY                                      PAGE ' +
          doc.getPageCount(),
        { x: 44, y: 28, font: bold, size: 9, color: teal },
      );
      y = 750;
    }
    if (label === rows[0][0]) continue;
    const font = heading ? bold : regular;
    const size = Math.min(11, (heading ? 505 : 375) / font.widthOfTextAtSize(label, 1));
    page.drawText(label, { x: 44, y, font, size, color: heading ? teal : ink });
    if (!heading) {
      const amount = money.format(n / 100);
      page.drawText(amount, {
        x: 550 - bold.widthOfTextAtSize(amount, 11),
        y,
        font: bold,
        size: 11,
        color: ink,
      });
    }
    y -= heading ? 22 : 18;
  }
  return Buffer.from(await doc.save());
}
module.exports = { csv, pdf };
