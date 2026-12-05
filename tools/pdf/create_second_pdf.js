const fs = require('fs');

const doc = new PDFKit();
const stream = fs.createWriteStream('D:/Plume Code/sample2.pdf');
doc.pipe(stream);

doc.fontSize(18).text('Plume PDF Compiler', 100, 100);
doc.fontSize(14).text('Interpretation & Processing Tool', 100, 130);
doc.fontSize(12).text('Created with Plume AI Assistant', 100, 160);
doc.end();

stream.on('finish', () => {
    console.log('Second PDF created!');
});" ```