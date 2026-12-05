const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const fs = require('fs');

async function createPDF() {
  const pdfDoc = await PDFDocument.create();
  const timesRomanFont = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const timesBoldFont = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBoldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([612, 792]);
  const { width, height } = page.getSize();
  const margin = 50;
  let y = height - margin;

  // Title
  page.drawText('Difference Between Compiler and Interpreter', {
    x: margin,
    y,
    size: 22,
    font: helveticaBoldFont,
    color: rgb(0.1, 0.2, 0.4),
  });
  y -= 35;

  // Subtitle
  page.drawText('A Comprehensive Comparison', {
    x: margin,
    y,
    size: 14,
    font: helveticaFont,
    color: rgb(0.3, 0.3, 0.3),
  });
  y -= 30;

  // Draw line
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: rgb(0.5, 0.5, 0.5),
  });
  y -= 25;

  // Introduction
  const introText = [
    'A compiler and an interpreter are both language translators that convert',
    'high-level source code into machine-readable code. However, they differ',
    'significantly in their approach, execution model, and use cases.',
  ];
  introText.forEach(line => {
    page.drawText(line, { x: margin, y, size: 11, font: helveticaFont, color: rgb(0.2, 0.2, 0.2) });
    y -= 16;
  });
  y -= 10;

  // Section: How They Work
  page.drawText('How They Work', { x: margin, y, size: 16, font: helveticaBoldFont, color: rgb(0.1, 0.2, 0.4) });
  y -= 22;

  const workText = [
    'COMPILER:',
    '  • Translates the ENTIRE source code into machine code (executable) BEFORE execution',
    '  • Produces a standalone executable file (.exe, .out) that can run independently',
    '  • Compilation happens once; the executable can be run multiple times without recompilation',
    '  • Examples: C, C++, Rust, Go, Java (to bytecode)',
    '',
    'INTERPRETER:',
    '  • Translates and executes code LINE BY LINE (or statement by statement) at runtime',
    '  • No separate executable file is created; source code is required at runtime',
    '  • Translation happens every time the program runs',
    '  • Examples: Python, JavaScript, Ruby, PHP, Perl',
  ];
  workText.forEach(line => {
    const isHeader = line.endsWith(':');
    const font = isHeader ? helveticaBoldFont : helveticaFont;
    const size = isHeader ? 12 : 10;
    const color = isHeader ? rgb(0.1, 0.2, 0.4) : rgb(0.2, 0.2, 0.2);
    const indent = line.startsWith('  ') ? 20 : 0;
    page.drawText(line.trim(), { x: margin + indent, y, size, font, color });
    y -= isHeader ? 18 : 14;
  });
  y -= 10;

  // New page for comparison table
  if (y < 200) {
    page = pdfDoc.addPage([612, 792]);
    y = height - margin;
  }

  // Comparison Table
  page.drawText('Key Differences Comparison', { x: margin, y, size: 16, font: helveticaBoldFont, color: rgb(0.1, 0.2, 0.4) });
  y -= 25;

  const tableData = [
    ['Aspect', 'Compiler', 'Interpreter'],
    ['Translation', 'Entire program at once', 'Line by line at runtime'],
    ['Output', 'Executable file (.exe, .out)', 'No executable; direct execution'],
    ['Execution Speed', 'Faster (pre-compiled)', 'Slower (runtime translation)'],
    ['Memory Usage', 'Lower at runtime', 'Higher (interpreter in memory)'],
    ['Error Detection', 'All errors found before run', 'Errors found during execution'],
    ['Debugging', 'Harder (needs debug symbols)', 'Easier (line-by-line execution)'],
    ['Portability', 'Platform-specific executable', 'Source code is portable'],
    ['Development Cycle', 'Edit → Compile → Run', 'Edit → Run (faster iteration)'],
    ['Optimization', 'Advanced optimizations possible', 'Limited runtime optimization'],
    ['Languages', 'C, C++, Rust, Go, Java', 'Python, JS, Ruby, PHP, Perl'],
  ];

  const colWidths = [140, 210, 210];
  const rowHeight = 22;
  const startX = margin;

  tableData.forEach((row, rowIndex) => {
    const isHeader = rowIndex === 0;
    let x = startX;
    
    // Draw row background
    if (isHeader) {
      page.drawRectangle({
        x: startX,
        y: y - rowHeight + 4,
        width: colWidths.reduce((a, b) => a + b, 0),
        height: rowHeight,
        color: rgb(0.1, 0.2, 0.4),
      });
    } else if (rowIndex % 2 === 0) {
      page.drawRectangle({
        x: startX,
        y: y - rowHeight + 4,
        width: colWidths.reduce((a, b) => a + b, 0),
        height: rowHeight,
        color: rgb(0.95, 0.95, 0.98),
      });
    }

    row.forEach((cell, colIndex) => {
      const font = isHeader ? helveticaBoldFont : helveticaFont;
      const color = isHeader ? rgb(1, 1, 1) : rgb(0.15, 0.15, 0.15);
      const size = isHeader ? 10 : 9;
      
      page.drawText(cell, {
        x: x + 5,
        y: y - rowHeight + 8,
        size,
        font,
        color,
      });
      x += colWidths[colIndex];
    });

    // Draw vertical lines
    let lineX = startX;
    for (let i = 0; i <= colWidths.length; i++) {
      page.drawLine({
        start: { x: lineX, y: y },
        end: { x: lineX, y: y - rowHeight },
        thickness: 0.5,
        color: rgb(0.7, 0.7, 0.7),
      });
      lineX += colWidths[i] || 0;
    }
    
    // Draw horizontal line
    page.drawLine({
      start: { x: startX, y: y - rowHeight },
      end: { x: startX + colWidths.reduce((a, b) => a + b, 0), y: y - rowHeight },
      thickness: 0.5,
      color: rgb(0.7, 0.7, 0.7),
    });

    y -= rowHeight;
  });
  y -= 20;

  // Pros and Cons
  if (y < 250) {
    page = pdfDoc.addPage([612, 792]);
    y = height - margin;
  }

  page.drawText('Pros and Cons', { x: margin, y, size: 16, font: helveticaBoldFont, color: rgb(0.1, 0.2, 0.4) });
  y -= 22;

  // Compiler Pros
  page.drawText('COMPILER', { x: margin, y, size: 13, font: helveticaBoldFont, color: rgb(0.1, 0.4, 0.1) });
  y -= 18;
  const compilerPros = [
    '✓ Faster execution speed',
    '✓ Better optimization opportunities',
    '✓ No source code needed at runtime (IP protection)',
    '✓ Lower memory footprint during execution',
    '✓ Catches syntax/type errors before running',
  ];
  compilerPros.forEach(p => {
    page.drawText(p, { x: margin + 15, y, size: 10, font: helveticaFont, color: rgb(0.2, 0.2, 0.2) });
    y -= 14;
  });
  y -= 5;

  const compilerCons = [
    '✗ Longer development cycle (compile step)',
    '✗ Platform-specific executables',
    '✗ Harder debugging',
    '✗ Must recompile after every change',
  ];
  compilerCons.forEach(p => {
    page.drawText(p, { x: margin + 15, y, size: 10, font: helveticaFont, color: rgb(0.6, 0.1, 0.1) });
    y -= 14;
  });
  y -= 15;

  // Interpreter Pros
  page.drawText('INTERPRETER', { x: margin, y, size: 13, font: helveticaBoldFont, color: rgb(0.1, 0.4, 0.1) });
  y -= 18;
  const interpreterPros = [
    '✓ Faster development iteration (no compile step)',
    '✓ Easier debugging (line-by-line)',
    '✓ Platform-independent source code',
    '✓ Dynamic features (eval, dynamic typing)',
    '✓ Better for scripting and prototyping',
  ];
  interpreterPros.forEach(p => {
    page.drawText(p, { x: margin + 15, y, size: 10, font: helveticaFont, color: rgb(0.2, 0.2, 0.2) });
    y -= 14;
  });
  y -= 5;

  const interpreterCons = [
    '✗ Slower execution speed',
    '✗ Higher memory usage',
    '✗ Source code required at runtime',
    '✗ Errors only caught at runtime',
    '✗ Limited optimization',
  ];
  interpreterCons.forEach(p => {
    page.drawText(p, { x: margin + 15, y, size: 10, font: helveticaFont, color: rgb(0.6, 0.1, 0.1) });
    y -= 14;
  });
  y -= 20;

  // Hybrid Approaches
  if (y < 180) {
    page = pdfDoc.addPage([612, 792]);
    y = height - margin;
  }

  page.drawText('Modern Hybrid Approaches', { x: margin, y, size: 16, font: helveticaBoldFont, color: rgb(0.1, 0.2, 0.4) });
  y -= 22;

  const hybridText = [
    'Many modern languages use a combination of both:',
    '',
    '• JIT (Just-In-Time) Compilation: Code is interpreted first, then',
    '  frequently executed parts are compiled to machine code at runtime.',
    '  Examples: V8 (Node.js/Chrome), JVM, PyPy, .NET CLR',
    '',
    '• AOT (Ahead-Of-Time) Compilation: Compile to native code before',
    '  execution, but with runtime optimizations. Examples: Angular, Flutter',
    '',
    '• Bytecode Compilation: Compile to intermediate bytecode, then interpret',
    '  or JIT-compile. Examples: Java, Python (.pyc), C#',
    '',
    '• Transpilation: Convert source code to another high-level language.',
    '  Examples: TypeScript → JavaScript, Babel',
  ];
  hybridText.forEach(line => {
    const isHeader = line.endsWith(':') && !line.startsWith(' ');
    const font = isHeader ? helveticaBoldFont : helveticaFont;
    const size = isHeader ? 11 : 10;
    const color = isHeader ? rgb(0.1, 0.2, 0.4) : rgb(0.2, 0.2, 0.2);
    const indent = line.startsWith('  ') || line.startsWith('•') ? 20 : 0;
    page.drawText(line.trim(), { x: margin + indent, y, size, font, color });
    y -= isHeader ? 16 : 13;
  });
  y -= 15;

  // When to Use Which
  page.drawText('When to Use Which?', { x: margin, y, size: 16, font: helveticaBoldFont, color: rgb(0.1, 0.2, 0.4) });
  y -= 22;

  const useCases = [
    'Choose COMPILER when:',
    '  • Performance is critical (games, systems, embedded)',
    '  • Building distributable applications',
    '  • Need IP protection (hide source code)',
    '  • Large-scale systems requiring optimization',
    '',
    'Choose INTERPRETER when:',
    '  • Rapid prototyping and development',
    '  • Scripting and automation tasks',
    '  • Cross-platform compatibility needed',
    '  • Dynamic language features required',
    '  • Learning programming concepts',
  ];
  useCases.forEach(line => {
    const isHeader = line.endsWith(':');
    const font = isHeader ? helveticaBoldFont : helveticaFont;
    const size = isHeader ? 11 : 10;
    const color = isHeader ? rgb(0.1, 0.2, 0.4) : rgb(0.2, 0.2, 0.2);
    const indent = line.startsWith('  ') ? 20 : 0;
    page.drawText(line.trim(), { x: margin + indent, y, size, font, color });
    y -= isHeader ? 16 : 13;
  });
  y -= 25;

  // Summary
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: rgb(0.5, 0.5, 0.5),
  });
  y -= 20;

  const summary = [
    'Summary: Compilers translate the entire program ahead of time, producing',
    'fast, optimized executables. Interpreters translate line-by-line at runtime,',
    'offering faster development cycles and easier debugging. Modern languages',
    'often combine both approaches (JIT, bytecode) to get the best of both worlds.',
  ];
  summary.forEach(line => {
    page.drawText(line, { x: margin, y, size: 11, font: helveticaFont, color: rgb(0.3, 0.3, 0.3) });
    y -= 15;
  });

  // Footer
  y -= 10;
  page.drawText('Generated by Plume AI Assistant', {
    x: margin,
    y,
    size: 9,
    font: helveticaFont,
    color: rgb(0.6, 0.6, 0.6),
  });

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync('D:/Plume Code/compiler-vs-interpreter.pdf', pdfBytes);
  console.log('PDF created successfully!');
}

createPDF().catch(console.error);
"