class PDFCCompilerInterpreter:
    def __init__(self):
        self.pages = []
    def compile_pdf(self, output_path, content_items):
        """Compile PDF from content items"""
        try:
            buffer = io.BytesIO()
            c = canvas.Canvas(buffer, pagesize=letter)
            width, height = letter
            y = height - 50
            for item in content_items:
                if y < 50:
                    c.showPage()
                    y = height - 50
                c.drawString(50, y, item)
                y -= 20
            c.save()
            buffer.seek(0)
            with open(output_path, 'wb') as f:
                f.write(buffer.read())
            print(f"✓ PDF compiled: {output_path}")
            return True
        except Exception as e:
            print(f"✗ Error compiling PDF: {e}")
            return False
    def interpret_pdf(self, pdf_path):
        """Interpret/read PDF content"""
        try:
            reader = PdfReader(pdf_path)
            text = ""
            for page in reader.pages:
                text += page.extract_text() + "\
"
            print(f"✓ PDF interpreted successfully")
            print(f"\
--- Extracted Text ---\
{text[:500]}...")
            return text
        except Exception as e:
            print(f"✗ Error interpreting PDF: {e}")
            return None
    def merge_pdfs(self, pdf_paths, output_path):
        """Merge multiple PDFs into one"""
        try:
            writer = PdfWriter()
            for path in pdf_paths:
                reader = PdfReader(path)
                for page in reader.pages:
                    writer.add_page(page)
            with open(output_path, 'wb') as f:
                writer.write(f)
            print(f"✓ PDFs merged: {output_path}")
            return True
        except Exception as e:
            print(f"✗ Error merging PDFs: {e}")
            return False
if __name__ == "__main__":
    compiler = PDFCCompilerInterpreter()
    print("PDF Compiler & Interpreter")
    print("1. Create PDF")
    print("2. Read PDF")
    print("3. Merge PDFs")
    choice = input("Choose option (1-3): ")
    if choice == '1':
        content = input("Enter content (separate with |): ").split('|')
        compiler.compile_pdf('compiled.pdf', content)
    elif choice == '2':
        path = input("Enter PDF path: ")
        compiler.interpret_pdf(path)
    elif choice == '3':
        paths = input("Enter PDF paths (comma separated): ").split(',')
        output = input("Output path: ")
        compiler.merge_pdfs(paths, output)
    else:
        print("Invalid option")