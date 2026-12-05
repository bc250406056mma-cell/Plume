import { useState, useEffect } from 'react'
import * as XLSX from 'xlsx'
// Privacy: serve the pdf worker from the local package instead of a CDN.
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

interface DocViewerProps {
  file: File
  onExtract?: (text: string) => void
}

export default function DocViewer({ file, onExtract }: DocViewerProps) {
  const [content, setContent] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadFile()
  }, [file])

  const loadFile = async () => {
    setLoading(true)
    setError(null)
    try {
      const ext = file.name.split('.').pop()?.toLowerCase()
      
      if (ext === 'csv' || ext === 'xlsx' || ext === 'xls') {
        await loadSpreadsheet()
      } else if (ext === 'json') {
        await loadJSON()
      } else if (ext === 'txt' || ext === 'md' || ext === 'log') {
        await loadText()
      } else if (ext === 'xml' || ext === 'html') {
        await loadXML()
      } else if (ext === 'pdf') {
        await loadPDF()
      } else if (ext === 'docx') {
        await loadWord()
      } else {
        await loadAsText()
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load file')
    } finally {
      setLoading(false)
    }
  }

  const loadSpreadsheet = async () => {
    const data = await file.arrayBuffer()
    const workbook = XLSX.read(data, { type: 'array' })
    const sheets = workbook.SheetNames.map(name => ({
      name,
      data: XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1 }) as any[][]
    }))
    setContent({ type: 'spreadsheet', sheets })
    if (onExtract) {
      const text = sheets.map(s => `[${s.name}]\n${s.data.map(r => r.join('\t')).join('\n')}`).join('\n\n')
      onExtract(text)
    }
  }

  const loadJSON = async () => {
    const text = await file.text()
    const data = JSON.parse(text)
    setContent({ type: 'json', data })
    if (onExtract) onExtract(JSON.stringify(data, null, 2))
  }

  const loadText = async () => {
    const text = await file.text()
    setContent({ type: 'text', data: text })
    if (onExtract) onExtract(text)
  }

  const loadXML = async () => {
    const text = await file.text()
    setContent({ type: 'text', data: text })
    if (onExtract) onExtract(text)
  }

  const loadPDF = async () => {
    try {
      const pdfjsLib = await import('pdfjs-dist')
      pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      
      const arrayBuffer = await file.arrayBuffer()
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
      const pages: string[] = []
      
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const textContent = await page.getTextContent()
        const pageText = textContent.items.map((item: any) => item.str).join(' ')
        pages.push(`--- Page ${i} ---\n${pageText}`)
      }
      
      const fullText = pages.join('\n\n')
      setContent({ type: 'text', data: fullText })
      if (onExtract) onExtract(fullText)
    } catch (err) {
      setContent({ type: 'text', data: `[PDF file: ${file.name}]\nFile size: ${(file.size / 1024).toFixed(1)} KB\n\nPDF preview requires pdfjs-dist library.` })
    }
  }

  const loadWord = async () => {
    try {
      const mammoth = await import('mammoth')
      const arrayBuffer = await file.arrayBuffer()
      const result = await mammoth.extractRawText({ arrayBuffer })
      const text = result.value || '[Empty document]'
      setContent({ type: 'text', data: text })
      if (onExtract) onExtract(text)
    } catch (err) {
      setContent({ type: 'text', data: `[Word document: ${file.name}]\nFile size: ${(file.size / 1024).toFixed(1)} KB\n\nDOCX preview requires mammoth library.` })
    }
  }

  const loadAsText = async () => {
    const text = await file.text()
    setContent({ type: 'text', data: text.slice(0, 5000) + (file.size > 5000 ? '\n\n... (truncated)' : '') })
    if (onExtract) onExtract(text.slice(0, 10000))
  }

  if (loading) return <div className="doc-loading">Loading {file.name}...</div>
  if (error) return <div className="doc-error">Error: {error}</div>
  if (!content) return null

  return (
    <div className="doc-viewer">
      <div className="doc-header">
        <span className="doc-name">{file.name}</span>
        <span className="doc-size">{(file.size / 1024).toFixed(1)} KB</span>
      </div>
      
      {content.type === 'spreadsheet' && (
        <div className="doc-spreadsheet">
          {content.sheets.map((sheet: any, i: number) => (
            <div key={i} className="sheet-container">
              {content.sheets.length > 1 && <div className="sheet-name">{sheet.name}</div>}
              <div className="table-wrapper">
                <table className="doc-table">
                  <tbody>
                    {sheet.data.map((row: any[], ri: number) => (
                      <tr key={ri}>
                        {row.map((cell: any, ci: number) => (
                          <td key={ci}>{cell ?? ''}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {content.type === 'json' && (
        <div className="doc-json">
          <pre>{JSON.stringify(content.data, null, 2)}</pre>
        </div>
      )}

      {content.type === 'text' && (
        <div className="doc-text">
          <pre>{content.data}</pre>
        </div>
      )}
    </div>
  )
}
