
try {
    const data = fs.readFileSync('D:\Plume Code\output.pdf');
    console.log('PDF File Size:', data.length, 'bytes');
    console.log('PDF interpreted successfully!');
    console.log('First 100 bytes (hex):', data.slice(0, 100).toString('hex'));
} catch (err) {
    console.error('Error:', err.message);
}" ```