const fs = require('fs');

// Create PDF
const doc = new PDFKit();
const stream = fs.createWriteStream('D:\Plume Code\output.pdf');
doc.pipe(stream);

doc.fontSize(25).text('PDF Compiler & Interpreter', 100, 100);
doc.fontSize(12).text('Created by Plume AI', 100, 130);
doc.end();

stream.on('finish', () => {
    console.log('PDF created successfully!');
});" ```