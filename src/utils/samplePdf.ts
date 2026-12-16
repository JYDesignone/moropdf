import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

/**
 * Genera un PDF de demostración de 3 páginas completamente en local
 * para probar el visor, lápiz, resaltador, borrador y puntero láser.
 */
export async function createSamplePdf(): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Página 1: Portada / Bienvenida
  const page1 = pdfDoc.addPage([612, 792]);
  const { width: w1, height: h1 } = page1.getSize();

  page1.drawRectangle({
    x: 0,
    y: h1 - 160,
    width: w1,
    height: 160,
    color: rgb(0.118, 0.106, 0.294),
  });

  page1.drawText('MoroPDF', {
    x: 56,
    y: h1 - 82,
    size: 36,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page1.drawText('Documento de Demostración — Fase 1 (Visor y Anotación en Vivo)', {
    x: 56,
    y: h1 - 118,
    size: 14,
    font: fontRegular,
    color: rgb(0.78, 0.82, 0.98),
  });

  page1.drawText('Guía rápida para probar tus herramientas:', {
    x: 56,
    y: h1 - 215,
    size: 18,
    font: fontBold,
    color: rgb(0.09, 0.12, 0.2),
  });

  const tips = [
    '1. Lápiz (Tecla P): Dibuja con trazos vectoriales suaves. Cambia color y grosor abajo.',
    '2. Resaltador (Tecla M): Subraya texto sin taparlo usando tinta semitransparente.',
    '3. Borrador (Tecla E): Pasa sobre cualquier trazo para eliminarlo al instante.',
    '4. Puntero Láser (Tecla L): Señala en vivo al presentar; el rastro se desvanece solo.',
    '5. Mano / Mover (Tecla H o Espacio): Arrastra la página o haz zoom libremente.',
    '6. Guardar PDF: Exporta un nuevo archivo .pdf con todos tus trazos incrustados.',
  ];

  tips.forEach((line, idx) => {
    const y = h1 - 258 - idx * 34;
    page1.drawRectangle({
      x: 56,
      y: y - 10,
      width: w1 - 112,
      height: 26,
      color: rgb(0.95, 0.96, 0.99),
    });
    page1.drawText(line, {
      x: 68,
      y: y - 2,
      size: 11.5,
      font: fontRegular,
      color: rgb(0.18, 0.22, 0.32),
    });
  });

  page1.drawRectangle({
    x: 56,
    y: 120,
    width: w1 - 112,
    height: 180,
    borderColor: rgb(0.78, 0.82, 0.9),
    borderWidth: 1.5,
    color: rgb(0.98, 0.99, 1),
  });

  page1.drawText('Área libre para probar trazos con el lápiz o Apple Pencil:', {
    x: 72,
    y: 274,
    size: 12,
    font: fontBold,
    color: rgb(0.38, 0.44, 0.56),
  });

  // Página 2: Contenido estilo presentación para probar resaltador
  const page2 = pdfDoc.addPage([612, 792]);
  const { width: w2, height: h2 } = page2.getSize();

  page2.drawText('Resumen Ejecutivo de Proyecto', {
    x: 56,
    y: h2 - 72,
    size: 24,
    font: fontBold,
    color: rgb(0.09, 0.12, 0.2),
  });

  page2.drawLine({
    start: { x: 56, y: h2 - 88 },
    end: { x: w2 - 56, y: h2 - 88 },
    thickness: 2,
    color: rgb(0.38, 0.4, 0.94),
  });

  const paragraphs = [
    'Objetivo principal: Entregar una experiencia fluida para exponer documentos PDF en laptop,',
    'tablet o teléfono sin depender de editores pesados ni subir archivos a servidores externos.',
    '',
    'Puntos clave para resaltar durante la presentación:',
    '  - Procesamiento 100% local en el navegador con máxima privacidad.',
    '  - Trazos vectoriales de alta definición que no se pixelan al hacer zoom.',
    '  - Modo Solo Pencil opcional para desplazar con el dedo en iPadOS.',
    '  - Atajos de teclado rápidos para cambiar de herramienta frente al público.',
  ];

  paragraphs.forEach((p, idx) => {
    page2.drawText(p, {
      x: 56,
      y: h2 - 132 - idx * 24,
      size: 12.5,
      font: idx === 3 ? fontBold : fontRegular,
      color: rgb(0.18, 0.22, 0.3),
    });
  });

  // Bloque visual tipo tabla/diagrama con líneas balanceadas
  const boxes = [
    {
      title: 'Fase 1 (Actual)',
      lines: ['Visor, Lápiz, Resaltador,', 'Láser y Exportación'],
    },
    {
      title: 'Fase 2 (Próxima)',
      lines: ['Fusionar PDFs, Eliminar', 'y Agregar Hojas, Notas'],
    },
    {
      title: 'Fase 3 (Futura)',
      lines: ['Empaquetado nativo de', 'escritorio y más'],
    },
  ];

  boxes.forEach((box, idx) => {
    const bx = 56 + idx * 170;
    const by = h2 - 470;
    page2.drawRectangle({
      x: bx,
      y: by,
      width: 158,
      height: 110,
      borderColor: rgb(0.38, 0.4, 0.94),
      borderWidth: 1.2,
      color: rgb(0.96, 0.97, 1),
    });
    page2.drawText(box.title, {
      x: bx + 12,
      y: by + 80,
      size: 12,
      font: fontBold,
      color: rgb(0.24, 0.26, 0.72),
    });
    box.lines.forEach((line, lineIdx) => {
      page2.drawText(line, {
        x: bx + 12,
        y: by + 54 - lineIdx * 16,
        size: 9.5,
        font: fontRegular,
        color: rgb(0.25, 0.3, 0.4),
      });
    });
  });

  // Página 3: Pizarra cuadriculada sutil para notas
  const page3 = pdfDoc.addPage([612, 792]);
  const { width: w3, height: h3 } = page3.getSize();

  page3.drawText('Pizarra de Notas en Vivo', {
    x: 56,
    y: h3 - 64,
    size: 20,
    font: fontBold,
    color: rgb(0.09, 0.12, 0.2),
  });

  const step = 28;
  for (let gx = 56; gx <= w3 - 56; gx += step) {
    page3.drawLine({
      start: { x: gx, y: 64 },
      end: { x: gx, y: h3 - 92 },
      thickness: 0.5,
      color: rgb(0.88, 0.9, 0.95),
    });
  }
  for (let gy = 64; gy <= h3 - 92; gy += step) {
    page3.drawLine({
      start: { x: 56, y: gy },
      end: { x: w3 - 56, y: gy },
      thickness: 0.5,
      color: rgb(0.88, 0.9, 0.95),
    });
  }

  return await pdfDoc.save();
}
