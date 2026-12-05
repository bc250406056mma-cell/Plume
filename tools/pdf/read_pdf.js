const PDFParser = require('pdfkit');

try {
    const data = fs.readFileSync('D:/Plume Code/output.pdf');
    console.log('PDF file size:', data.length, 'bytes');
    console.log('PDF read successfully!');
} catch (err) {
    console.error('Error reading PDF:', err);
}" ```