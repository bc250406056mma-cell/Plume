const fs = require('fs');

const doc = new PDFKit();
const stream = fs.createWriteStream('output.pdf');
doc.pipe(stream);

doc.fontSize(25).text('PDF Compiler & Interpreter', 100, 100);
doc.fontSize(12).text('Created by Plume AI', 100, 130);
doc.end();

stream.on('finish', () => {
    console.log('PDF created successfully!');
});"